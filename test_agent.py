import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import app
from agent import Agent
from workspace import Workspace


def call(name, **args):
    return {"tool_calls": [{"id": "id-" + name, "type": "function",
                            "function": {"name": name, "arguments": json.dumps(args)}}]}


class Tests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.db = Path(tmp.name) / "test.db"
        self.ws = Workspace("demo", self.db)

    def test_permissions(self):
        for path in ["../.env", "test_calculator.py", "AGENTS.md"]:
            with self.assertRaises(ValueError):
                self.ws.execute("write_file", dict(path=path, content="def add(a,b): return a+b"))
        with self.assertRaises(ValueError):
            self.ws.execute("write_file", dict(path="calculator.py", content="import os"))
        with self.assertRaises(ValueError):
            self.ws.execute("read_file", dict(path="../.env"))

    def test_memory(self):
        self.ws.execute("remember", {"note": "snake_case"})
        self.assertIn("snake_case", Agent(Workspace("demo", self.db)).messages()[0]["content"])
        self.assertFalse(Workspace("other", self.db).notes)

    async def test_loop(self):
        agent = Agent(self.ws)
        agent.limit = 1000
        read = call("read_file", path="test_calculator.py")
        replies = iter([call("list_files"), read, call("run_tests"),
                        call("read_file", path="calculator.py"), read,
                        call("write_file", path="calculator.py", content="def add(a,b): return a+b"),
                        call("run_tests"), {"content": "Done"}])

        async def fake(messages):
            for i, msg in enumerate(messages):
                if msg["role"] == "tool":
                    self.assertEqual(messages[i-1]["tool_calls"][0]["id"], msg["tool_call_id"])
            return next(replies), 10

        async def emit(busy):
            self.assertTrue(busy)

        await agent.run("Sửa phép cộng", emit, fake)
        self.assertEqual(agent.stats["tokens"], 80, agent.events)
        self.assertTrue(any("FAIL" in e["text"] for e in agent.events))
        self.assertEqual(self.ws.result.count("PASS"), 4)
        self.assertGreater(agent.stats["compact"], 0)
        self.assertIn("Sửa phép cộng", str(agent.messages()))
        self.assertTrue(any(p["pruned"] < p["before"] for p in agent.points))

    def test_modes(self):
        for mode in ["off", "prune", "compact"]:
            agent = Agent(self.ws)
            agent.limit, agent.mode = 1000, mode
            agent.groups = [[{"role": "tool", "content": "x"*1800}], [{"role": "user", "content": "hi"}]]
            agent.assemble()
            p = agent.points[-1]
            self.assertEqual(p["pruned"] == p["before"], mode == "off")

    @patch.dict("os.environ", OPENAI_API_KEY="")
    def test_socket(self):
        with TestClient(app, base_url="http://localhost") as client:
            with client.websocket_connect("ws://localhost/ws/"+"a"*32, headers={"origin":"http://localhost"}) as socket:
                self.assertFalse(socket.receive_json()["ready"])
                socket.send_json(dict(prompt="test", limit=4000, mode="compact"))
                self.assertTrue(socket.receive_json()["busy"])
                self.assertEqual(socket.receive_json()["events"][-1]["kind"], "error")
                socket.send_json({"action":"reset"})
                self.assertFalse(socket.receive_json()["events"])
