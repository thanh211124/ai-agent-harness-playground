"""Paired experiment using separate, fresh copies of the addition exercise."""
import re
import time

from agent import Agent, complete
from workspace import Workspace, TOOLS

TASK = ("Tìm và sửa lỗi tính tổng. Đọc cả mã nguồn lẫn bộ test, chạy test trước và sau sửa. "
        "Báo cáo ngắn bằng tiếng Việt, không chép mã hoặc log. Kết thúc bằng 3 dòng "
        "theo mẫu sau, thay nội dung trong ngoặc bằng giá trị thực tế, không dùng Markdown.\n"
        "FILE=(tên file đã sửa)\nBUG=(ký hiệu phép toán sai ban đầu)\nPASS=(số ca đạt sau sửa)")
CODING = [tool for tool in TOOLS if tool["function"]["name"] != "remember"]


def recall(answer):
    fields = dict(re.findall(r"(?im)^\s*(FILE|BUG|PASS)\s*=\s*(.+?)\s*$", answer.upper()))
    return {k: fields.get(k) == v for k, v in
            {"FILE": "CALCULATOR.PY", "BUG": "-", "PASS": "4"}.items()}


class Comparison:
    def __init__(self):
        self.history = {}
        self.rows = {}

    async def run(self, limit, mode, emit, llm=complete):
        self.rows = {}
        config = (limit, mode)
        totals = self.history.setdefault(config, [[0, 0], [0, 0]])
        for dual in (False, True):
            start = time.monotonic()
            name = "dual" if dual else "single"
            ws = Workspace(None)
            coder = Agent(ws, CODING)
            main = Agent(Workspace(None), []) if dual else coder
            for agent in (main, coder):
                agent.limit, agent.mode = limit, mode
            row = self.rows[name] = dict(limit=limit, mode=mode, totals=totals[dual],
                                         phase="Khởi tạo", report="", answer="", error="")
            if dual:
                # The coordinator sees only the task, its own plan and the report.
                main.ws.files["AGENTS.md"] = (
                    "Bạn điều phối Worker. Không trực tiếp đọc file hoặc chạy tool. "
                    "Chỉ dựa trên báo cáo Worker để kết luận, không tự suy diễn số liệu.")

            async def refresh(busy=True):
                row.update(seconds=round(time.monotonic()-start, 2),
                           total=sum(a.stats["tokens"] for a in (main, coder)) if dual else main.stats["tokens"],
                           compact=main.stats["compact"] + (coder.stats["compact"] if dual else 0))
                for role, actor in [("main", main), ("worker", coder)] if dual else [("main", main)]:
                    row[role] = dict(tokens=actor.stats["tokens"], calls=actor.stats["calls"],
                                     peak=max((p["after"] for p in actor.points), default=0),
                                     messages=actor.messages(), events=actor.events)
                await emit(True)

            async def step(actor, prompt, phase):
                row["phase"] = phase

                async def request(messages):
                    return await llm(messages, actor.tools)

                await actor.run(prompt, refresh, request)
                event = actor.events[-1]
                if event["kind"] == "error":
                    raise ValueError(event["text"])
                return event["text"]

            try:
                if dual:
                    plan = await step(main, TASK + "\nTrước tiên chỉ lập kế hoạch giao Worker trong 2 câu.",
                                      "Main lập kế hoạch")
                    row["plan"] = plan
                    report = await step(coder, TASK + "\nKế hoạch từ Main: " + plan[:450],
                                        "Worker đọc file và chạy test")
                    row["report"] = report[:700]
                    answer = await step(main, "Báo cáo Worker:\n" + row["report"] +
                                        "\nHãy trả lời yêu cầu ban đầu theo đúng mẫu 3 dòng.",
                                        "Main tổng hợp")
                else:
                    answer = await step(coder, TASK, "Main đọc file và chạy test")
                row.update(answer=answer, checks=recall(answer), tests=ws.result,
                           passed=ws.edited and ws.result.count("PASS") == 4, phase="Hoàn tất")
                totals[dual][0] += int(row["passed"])
                totals[dual][1] += 1
            except ValueError as exc:
                row.update(error=str(exc), phase="Dừng")
                if "ngân sách" in str(exc) or "14 lượt" in str(exc):
                    totals[dual][1] += 1
            await refresh()
            if row["error"].startswith(("Thiếu OPENAI", "OpenAI HTTP", "Lỗi kết nối")):
                break
