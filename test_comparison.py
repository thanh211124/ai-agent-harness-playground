import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import app

from comparison import Comparison, recall
from test_agent import call


async def emit(busy):
    assert busy


class ComparisonTests(unittest.IsolatedAsyncioTestCase):
    @patch.dict("os.environ", OPENAI_API_KEY="test-only")
    def test_socket_comparison(self):
        async def respond(url, headers, json):
            if "tools" in json:
                self.assertEqual(len(json["tools"]), 4)
            else:
                self.assertNotIn("parallel_tool_calls", json)
            return httpx.Response(200, json={
                "choices": [{"finish_reason": "stop", "message": {"content": "Báo cáo"}}],
                "usage": {"total_tokens": 8}})

        with patch("agent.httpx.AsyncClient.post", side_effect=respond), TestClient(app) as client:
            with client.websocket_connect("ws://localhost/ws/"+"c"*32, headers={"origin":"http://localhost"}) as socket:
                before = socket.receive_json()
                socket.send_json(dict(action="compare", limit=4000, mode="compact"))
                data = socket.receive_json()
                while data["busy"]:
                    data = socket.receive_json()
                self.assertEqual(data["comparison"]["dual"]["total"], 24)
                self.assertEqual(data["comparison"]["single"]["total"], 8)
                self.assertEqual(data["messages"], before["messages"])
                socket.send_json(dict(action="reset"))
                self.assertEqual(socket.receive_json()["comparison"], {})

    async def test_pair(self):
        experiment = Comparison()
        report = "FILE=calculator.py\nBUG=-\nPASS=4"

        async def fake(messages, tools):
            if not tools:
                self.assertNotIn("expected", str(messages))
                self.assertFalse(any(m["role"] == "tool" for m in messages))
                if len(messages) == 2:
                    return {"content": "Đọc file, sửa và kiểm tra."}, 12
                self.assertIn(report, messages[-1]["content"])
                return {"content": report}, 15
            self.assertNotIn("remember", str([t["function"]["name"] for t in tools]))
            results = [m["content"] for m in messages if m["role"] == "tool"]
            if not results:
                return call("run_tests"), 5
            self.assertIn("FAIL", results[0])
            if len(results) == 1:
                return call("write_file", path="calculator.py", content="def add(a,b): return a+b"), 5
            if len(results) == 2:
                return call("run_tests"), 5
            return {"content": report}, 5

        for i in (1, 2):
            await experiment.run(4000, "compact", emit, fake)
            single, dual = experiment.rows.values()
            self.assertEqual(single["total"], 20)
            self.assertEqual(dual["total"], 47)
            self.assertEqual(dual["worker"]["tokens"], 20)
            self.assertTrue(all(dual["checks"].values()))
            self.assertEqual(dual["totals"], [i, i])
            self.assertGreater(single["main"]["peak"], dual["main"]["peak"])
        await experiment.run(4000, "off", emit, fake)
        self.assertEqual(experiment.rows["dual"]["totals"], [1, 1])

    async def test_failure_and_recall(self):
        experiment = Comparison()

        async def fake(messages, tools):
            return {"content": "FILE=calculator.py\nBUG=+\nPASS=4"}, 4

        await experiment.run(4000, "compact", emit, fake)
        for row in experiment.rows.values():
            self.assertEqual(row["totals"], [0, 1])
            self.assertEqual(row["checks"], {"FILE": True, "BUG": False, "PASS": True})
        self.assertFalse(any(recall("").values()))
