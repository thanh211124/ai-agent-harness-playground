import json
import os
import time

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from lab import Config, PATCHES, FILES, assemble, encode, size, verify, rerank

load_dotenv()
MODEL = os.getenv("MODEL", "gpt-4.1-mini")
app = FastAPI()
app.mount("/assets", StaticFiles(directory="dist", check_dir=False))


@app.middleware("http")
async def local_api(request: Request, call_next):
    if request.method == "POST":
        host = request.url.hostname
        origin = request.headers.get("origin")
        if (host not in ("localhost", "127.0.0.1", "testserver") or
                (origin and origin != "http://" + request.headers["host"]) or
                request.headers.get("content-type", "").split(";")[0] != "application/json"):
            return JSONResponse({"error": "Invalid request"}, status_code=403)
    return await call_next(request)


@app.get("/")
def index():
    return FileResponse("ui/index.html", headers={"Cache-Control": "no-store"})


@app.post("/api/context")
def preview(c: Config):
    return {**assemble(c), "ready": bool(os.getenv("OPENAI_API_KEY")), "model": MODEL}


@app.post("/api/semantic")
async def semantic(c: Config):
    if not c.live or not c.query.strip() or not os.getenv("OPENAI_API_KEY"):
        raise HTTPException(400)
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post("https://api.openai.com/v1/embeddings",
                headers={"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]},
                json={"model": "text-embedding-3-small", "input": [c.query, *FILES.values()]})
            response.raise_for_status()
            data = response.json()
            vectors = [v["embedding"] for v in sorted(data["data"], key=lambda v: v["index"])]
            return {"ranked": rerank(c.query, vectors), "tokens": data["usage"]["total_tokens"]}
    except (httpx.HTTPError, KeyError, ValueError, IndexError, TypeError):
        raise HTTPException(502, detail="Không tải được embedding.")


async def ask(messages, limit, usage, role):
    if size(messages) > limit:
        raise ValueError("Vượt ngân sách đầu vào. Hãy nén hoặc giảm nhật ký.")
    async with httpx.AsyncClient(timeout=60) as client:
        result = await client.post("https://api.openai.com/v1/chat/completions",
            headers={"Authorization": "Bearer " + os.environ["OPENAI_API_KEY"]},
            json={"model": MODEL, "messages": messages, "response_format": {"type": "json_object"},
                  "max_completion_tokens": min(600, usage["max"])})
    if result.is_error:
        raise ValueError(f"OpenAI HTTP {result.status_code}. Kiểm tra model, hạn mức và API key.")
    data = result.json()
    counts = data["usage"]
    usage[role] = counts["total_tokens"]
    usage["input"] += counts["prompt_tokens"]
    usage["output"] += counts["completion_tokens"]
    content = json.loads(data["choices"][0]["message"]["content"])
    if not isinstance(content, dict):
        raise ValueError("Phản hồi không đúng cấu trúc JSON.")
    return content


async def execute(c, provider=ask):
    start = time.perf_counter()
    usage = dict(main=0, worker=0, input=0, output=0, max=c.output)
    lab = assemble(c)
    report = None
    error = ""
    patch = "original"
    reason = ""
    worker = None
    main = None
    try:
        if not c.writable:
            raise ValueError("Chế độ chỉ đọc. Quyền sửa bị từ chối ngoài context.")
        if c.live and not os.getenv("OPENAI_API_KEY"):
            raise ValueError("Thiếu OPENAI_API_KEY.")
        if c.live and c.output < 128:
            raise ValueError("Hãy dành ít nhất 128 token cho đầu ra.")
        if c.dual:
            worker = [{"role": "system", "content": "Đọc log, trả JSON với location, actual, expected. Không gửi log thô."},
                      {"role": "user", "content": lab["log"]}]
            if size(worker) > lab["budget"]:
                raise ValueError("Log vượt ngân sách Worker. Hãy giảm số dòng.")
            if c.live:
                response = await provider(worker, lab["budget"], usage, "worker")
                report = {k: str(response[k])[:100] for k in ("location", "actual", "expected")}
            else:
                report = dict(location=lab["log"].splitlines()[0].split(" → ")[3], actual=500, expected=401)
            lab = assemble(c, report)
        main = [{"role": "system", "content": "Chọn bản sửa thỏa yêu cầu. Trả JSON với patch (mã lựa chọn) và reason (tiếng Việt)."},
                {"role": "user", "content": encode(lab["payload"])}]
        if c.live:
            main[1]["content"] += "\n" + encode(PATCHES)
        if (size(main) if c.live else lab["after"]) > lab["budget"]:
            raise ValueError("Vượt ngân sách đầu vào. Hãy nén hoặc giảm nhật ký.")
        if c.live:
            response = await provider(main, lab["budget"], usage, "main")
            if response.get("patch") not in PATCHES:
                raise ValueError("Model không chọn một bản sửa được cấp phép.")
            patch = response["patch"]
            reason = str(response.get("reason", ""))[:600]
        else:
            patch = c.patch
    except (httpx.HTTPError, KeyError, TypeError, IndexError, json.JSONDecodeError):
        error = "Lỗi kết nối hoặc phản hồi từ API không hợp lệ."
    except ValueError as exc:
        error = str(exc)
    tests = verify(patch)
    return dict(**tests, patch=patch, reason=reason, error=error, report=report,
                workerSize=size(worker) if worker else 0, mainSize=size(main) if c.live else lab["after"],
                context=lab["payload"], usage=usage, ms=round((time.perf_counter()-start)*1000, 2),
                success=not error and all(tests["checks"]))


@app.post("/api/run")
async def run(c: Config):
    return await execute(c)
