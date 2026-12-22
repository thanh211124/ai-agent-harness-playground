import ast
import operator
import sqlite3
from contextlib import closing
from pathlib import Path

from demo_project.test_calculator import check

ROOT = Path(__file__).resolve().parent
DEMO = ROOT / "demo_project"
FILES = ("AGENTS.md", "calculator.py", "test_calculator.py")


def parse_add(source):
    # Compare exact syntax trees. Model output is never imported or executed.
    if len(source) <= 500:
        tree = ast.dump(ast.parse(source))
        for symbol, operation in [("+", operator.add), ("-", operator.sub)]:
            template = f"def add(a, b): return a {symbol} b"
            if tree == ast.dump(ast.parse(template)):
                return operation
    raise ValueError("Chỉ chấp nhận def add(a, b) với return a + b hoặc a - b.")


def tool(name, description, **fields):
    schema = {k: {"type": "string", "description": v} for k, v in fields.items()}
    return {"type": "function", "function": {
        "name": name, "description": description,
        "parameters": {"type": "object", "properties": schema,
                       "required": list(schema), "additionalProperties": False}}}


TOOLS = [
    tool("list_files", "List demo files"),
    tool("read_file", "Read a demo file", path="File name"),
    tool("write_file", "Replace calculator.py", path="calculator.py", content="Full Python source"),
    tool("run_tests", "Run the fixed addition test suite"),
    tool("remember", "Save only when user explicitly requests memory", note="Project preference"),
]


class Workspace:
    def __init__(self, key, db=ROOT / "data" / "memory.db"):
        self.key = key
        self.db = db
        self.notes = ""
        if key is not None:
            db.parent.mkdir(exist_ok=True, parents=True)
            with closing(sqlite3.connect(db)) as con, con:
                con.execute("CREATE TABLE IF NOT EXISTS memory (id TEXT PRIMARY KEY, notes TEXT)")
                row = con.execute("SELECT notes FROM memory WHERE id=?", (key,)).fetchone()
            self.notes = row[0] if row else ""
        self.files = {p: (DEMO / p).read_text(encoding="utf8") for p in FILES}
        self.result = ""
        self.edited = False

    def save(self, notes):
        with closing(sqlite3.connect(self.db)) as con, con:
            con.execute("INSERT OR REPLACE INTO memory VALUES (?, ?)", (self.key, notes))
        self.notes = notes

    def execute(self, name, args):
        path = args.get("path")
        if name == "list_files":
            return ", ".join(FILES)
        if name == "read_file" and path in FILES:
            return self.files[path]
        if name == "write_file" and path == "calculator.py":
            parse_add(args["content"])
            self.files[path] = args["content"]
            self.edited = True
            self.result = ""
            return "Updated calculator.py"
        if name == "run_tests":
            self.result = check(parse_add(self.files["calculator.py"]))
            return self.result
        if name == "remember" and args["note"].strip():
            self.save((self.notes + "\n" + args["note"].strip()[:300]).strip()[-900:])
            return "Đã lưu vào SQLite."
        raise ValueError("Tool hoặc đường dẫn không hợp lệ.")
