import ast
import json
import math
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

from demo_project.checks import verify

ROOT = Path(__file__).parent / "demo_project"
RULES = (ROOT / "AGENTS.md").read_text(encoding="utf8")
GOALS = ["Mã hết hạn trả HTTP 401", "Giữ tên và kiểu trường ok (bool), message (str)",
         "Mã hợp lệ vẫn đăng nhập được (HTTP 200)"]
PATCHES = {"original": "Giữ nguyên", "rename": "Đổi 500 thành 401 và đổi message thành error",
           "reject_all": "Trả 401 với mọi mã", "fix": "Chỉ đổi 500 thành 401 ở nhánh hết hạn"}
MODES = {"full": "Toàn bộ lịch sử", "window": "Sliding Window", "mask": "Observation Masking",
         "summary": "Tóm tắt JSON", "hybrid": "Kết hợp + đọc lại"}
FILES = {p.name: p.read_text(encoding="utf8") for p in ROOT.glob("*.py")}
FILES.update({"profile.py": "def profile(user): return user.name",
              "settings.py": "LOGIN_THEME = 'light'", "audit.py": "def audit(event): print(event)"})
LOG = "logs/login.log"


class Config(BaseModel):
    window: int = Field(128000, ge=1000, le=200000)
    output: int = Field(8000, ge=0, le=200000)
    reserve: int = Field(16000, ge=0, le=200000)
    lines: int = Field(60, ge=1, le=4000)
    mode: Literal["full", "window", "mask", "summary", "hybrid"] = "hybrid"
    files: list[str] = Field(default_factory=list, max_length=6)
    query: str = Field("phiên hết hạn", max_length=80)
    manual: bool = False
    auto: bool = True
    omit: bool = False
    reread: bool = False
    writable: bool = True
    dual: bool = False
    patch: Literal["original", "rename", "reject_all", "fix"] = "original"
    live: bool = False


def encode(data):
    return json.dumps(data, ensure_ascii=False, indent=2)


def size(data):
    return (len(encode(data).encode()) + 2) // 3


def search(query):
    # A tiny, transparent concept index for the offline exercise.
    concepts = [("hết hạn", "expiry", "expired"), ("đăng nhập", "login"),
                ("lỗi", "error", "500"), ("kiểm thử", "verify", "test")]
    def vector(text):
        return [any(word in text.lower() for word in group) for group in concepts]

    rows = []
    for name, source in FILES.items():
        reasons = []
        tree = ast.parse(source)
        if query and query.lower() in source.lower():
            reasons.append("Keyword")
        if any(a and b for a, b in zip(vector(query), vector(source))):
            reasons.append("Khái niệm")
        for node in ast.walk(tree):
            if isinstance(node, ast.FunctionDef) and node.name.lower() == query.lower():
                reasons.append(f"Symbol · L{node.lineno}")
            if isinstance(node, ast.ImportFrom):
                reasons.append(f"→ {node.module}.py")
            if isinstance(node, ast.Return) and "500" in ast.unparse(node):
                reasons.append(f"AST · return 500 · L{node.lineno}")
        score = 3 * len(reasons) + (4 if "500" in source else 0) + (3 if name == "checks.py" else 0)
        rows.append(dict(name=name, reasons=reasons, score=score))
    return sorted(rows, key=lambda row: -row["score"])


def rerank(query, vectors):
    def cosine(a, b):
        norm = math.hypot(*a) * math.hypot(*b)
        return sum(x*y for x, y in zip(a, b, strict=True)) / norm if norm else 0

    scores = {name: cosine(vectors[0], v) for name, v in zip(FILES, vectors[1:], strict=True)}
    rows = search(query)
    for row in rows:
        score = scores[row["name"]]
        row["score"] += 20 * score
        row["reasons"].append(f"Cosine {score:.3f}")
    return sorted(rows, key=lambda row: -row["score"])


def assemble(c, report=None):
    budget = c.window - c.output - c.reserve
    selected = {name: FILES[name] for name in dict.fromkeys(c.files) if name in FILES}
    trace = "POST /login → auth.login → checkExpiry → errors.handle_error → HTTP 500"
    log = "\n".join([trace] * c.lines + ["FAIL expired expected 401, got 500", "PASS valid 200"])
    history = [
        {"command": "read auth.py", "result": "login gọi checkExpiry rồi chuyển sang handle_error."},
        {"command": "test login", "result": "FAIL expired 500 · PASS valid 200"},
        {"command": "cat " + LOG, "result": log},
        {"command": "inspect response", "result": "ok: bool, message: str"},
    ]
    control = {"system": RULES, "requirements": GOALS}
    evidence = verify("original")
    working = {"source": selected, "history": history, "latest": evidence}
    raw = {"control": control, "working": working}
    before = size(raw)
    triggered = c.manual or (c.auto and before >= budget * .8)
    summary = {"goal": "Sửa lỗi đăng nhập", "conditions": GOALS[:-1] if c.omit else GOALS,
               "progress": "Đã tái hiện lỗi. Mã hợp lệ trả 200.",
               "open": "expired 500 thay vì 401", "next": "Kiểm tra handle_error rồi chạy lại test",
               "reference": LOG}
    missing = []
    pruned = before
    if triggered and c.mode != "full":
        if c.mode == "window":
            working["history"] = history[-1:]
        elif c.mode == "mask":
            working["history"] = [dict(item, result="[ẩn] " + LOG) if item["command"].startswith("cat ")
                                  else item for item in history]
        else:
            if c.mode == "hybrid":
                working["history"] = history[:2] + [dict(history[2], result="\n".join(dict.fromkeys(log.splitlines())))] + history[-1:]
                pruned = size(raw)
            missing = [goal for goal in GOALS if goal not in summary["conditions"]]
            working["summary"] = {**summary, "conditions": GOALS}
            working["history"] = history[-1:] if c.mode == "hybrid" else []
        if c.reread:
            working["excerpt"] = {LOG: log.splitlines()[-3:]}
    if report is not None:
        working.clear()
        working["worker_report"] = report
    return dict(payload=raw, before=before, after=size(raw), pruned=pruned, budget=budget,
                triggered=triggered, restored=missing, log=log, ranked=search(c.query),
                modes=MODES, patches=PATCHES, preview=summary, goals=GOALS)
