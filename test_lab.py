import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from app import app, execute
from lab import Config, GOALS, MODES, FILES, assemble, verify, rerank


class LabTests(unittest.IsolatedAsyncioTestCase):
    def test_budget(self):
        self.assertEqual(assemble(Config())["budget"], 104000)
        self.assertFalse(assemble(Config())["triggered"])
        self.assertTrue(assemble(Config(lines=4000))["triggered"])

    def test_contract(self):
        self.assertEqual(verify("original")["checks"], [False, True, True])
        self.assertEqual(verify("rename")["checks"], [True, False, True])
        self.assertEqual(verify("reject_all")["checks"], [True, True, False])
        self.assertTrue(all(verify("fix")["checks"]))

    def test_modes(self):
        for mode in MODES:
            lab = assemble(Config(mode=mode, omit=True, lines=4000))
            self.assertEqual(lab["after"] > lab["budget"], mode == "full")
            self.assertEqual(lab["payload"]["control"]["requirements"], GOALS)
            if mode in ("summary", "hybrid"):
                self.assertEqual(lab["restored"], GOALS[-1:])
                self.assertEqual(lab["payload"]["working"]["summary"]["conditions"], GOALS)
        lab = assemble(Config(manual=True, reread=True))
        self.assertIn("excerpt", lab["payload"]["working"])
        self.assertLess(lab["pruned"], lab["before"])

    def test_selection(self):
        d = assemble(Config(query="checkExpiry", files=["auth.py", "../.env"]))
        self.assertEqual(list(d["payload"]["working"]["source"]), ["auth.py"])
        self.assertIn("Symbol", str(d["ranked"]))
        self.assertIn("AST", str(d["ranked"]))

    def test_semantic(self):
        vectors = [[1, 0]] + [[1, 0] if f == "profile.py" else [0, 1] for f in FILES]
        rows = rerank("người dùng", vectors)
        self.assertEqual(rows[0]["name"], "profile.py")
        self.assertIn("Cosine 1.000", rows[0]["reasons"])

    async def test_limits(self):
        for config in [Config(writable=False, manual=True), Config(lines=4000, mode="full"),
                       Config(lines=4000, dual=True)]:
            result = await execute(config.model_copy(update={"patch": "fix"}))
            self.assertFalse(result["success"])
            self.assertTrue(result["error"])

    @patch.dict("os.environ", OPENAI_API_KEY="test")
    async def test_separation(self):
        async def request(messages, limit, usage, role):
            usage[role] = 10
            if role == "worker":
                self.assertIn("POST /login", str(messages))
                return {"location": "handle_error", "actual": 500, "expected": 401}
            self.assertNotIn("POST /login", str(messages))
            self.assertIn("handle_error", str(messages))
            return {"patch": "fix"}
        result = await execute(Config(dual=True, live=True), request)
        self.assertTrue(result["success"])
        self.assertEqual(result["usage"]["worker"] + result["usage"]["main"], 20)

    def test_http(self):
        with TestClient(app) as client:
            self.assertEqual(client.post("/api/run", json={"patch": "unknown"}).status_code, 422)
            self.assertEqual(client.post("/api/run", json={}, headers={"origin": "http://other"}).status_code, 403)
            response = client.post("/api/run", json={"patch": "fix"})
            self.assertTrue(response.json()["success"])
