import re
from pathlib import Path

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from agent import Agent
from comparison import Comparison, TASK
from workspace import Workspace

app = FastAPI()
app.mount("/assets", StaticFiles(directory="dist", check_dir=False))


@app.get("/")
def index():
    return FileResponse(Path("ui/index.html"))


@app.websocket("/ws/{key}")
async def session(socket: WebSocket, key: str):
    host = socket.headers.get("host", "")
    if (not re.fullmatch(r"(localhost|127\.0\.0\.1)(:\d+)?", host)
            or socket.headers.get("origin") != "http://" + host
            or not re.fullmatch("[a-f0-9]{32}", key)):
        await socket.close()
        return
    await socket.accept()
    agent = Agent(Workspace(key))
    comparison = Comparison()

    async def emit(busy=False):
        await socket.send_json({**agent.snapshot(), "busy": busy,
                                "comparison": comparison.rows, "task": TASK})

    try:
        while True:
            await emit()
            request = await socket.receive_json()
            if request.get("action") == "reset":
                agent = Agent(Workspace(key))
                comparison = Comparison()
            elif request.get("action") == "compare":
                await comparison.run(max(1000, min(int(request["limit"]), 16000)),
                                     request["mode"], emit)
            elif request.get("action") == "forget":
                agent.ws.save("")
            elif request.get("prompt", "").strip():
                agent.limit = max(1000, min(int(request["limit"]), 16000))
                agent.mode = request["mode"]
                await agent.run(request["prompt"].strip()[:1600], emit)
    except WebSocketDisconnect:
        pass
