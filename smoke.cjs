const { chromium } = require("playwright-core");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
async function main() {
  const server = spawn(
    ".venv\\Scripts\\python.exe",
    ["-m", "uvicorn", "app:app", "--port", "8765", "--log-level", "warning"],
    {
      env: { ...process.env, OPENAI_API_KEY: "" },
      stdio: "inherit",
      windowsHide: true,
    },
  );
  let browser;
  try {
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const page = await browser.newPage({
      viewport: { width: 1366, height: 850 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e));
    await delay(1200);
    await page.goto("http://127.0.0.1:8765");
    page.setDefaultTimeout(4500);
    const click = (text) =>
      page.getByText(text, { exact: true }).first().click();
    const next = () => page.locator("footer button").last().click();
    await page
      .getByText("104.000 token đầu vào")
      .first()
      .waitFor()
      .catch(() => page.locator(".big").waitFor());
    await next();
    await page.getByRole("button", { name: /^auth\.py/ }).click();
    await page
      .locator("details summary")
      .filter({ hasText: "auth.py" })
      .waitFor();
    await next();
    await click("Nạp 4.000 dòng log");
    await click("Thử bỏ sót điều kiện mã hợp lệ khi tóm tắt");
    await page.getByText(/Đã đối chiếu/).waitFor();
    await next();
    await click("Đổi 500 thành 401 và đổi message thành error");
    await click("Chạy kiểm thử");
    await page.getByText(/2\/3 đạt/).waitFor();
    await click("Chỉ đổi 500 thành 401 ở nhánh hết hạn");
    await click("Chạy kiểm thử");
    await page.getByText(/3\/3 đạt/).waitFor();
    await next();
    await click("So sánh cục bộ");
    await page.locator("details").nth(4).waitFor();
    if ((await page.getByText("1/1", { exact: true }).count()) !== 4)
      throw Error("comparison");
    await page.setViewportSize({ width: 390, height: 844 });
    for (let i = 4; i >= 0; i--) {
      await page.locator("nav button").nth(i).click();
      if (
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        )
      )
        throw Error("overflow " + i);
    }
    if (errors.length) throw errors[0];
    console.log("Edge smoke OK");
  } finally {
    await browser?.close();
    server.kill();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
