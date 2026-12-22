const {chromium} = require('playwright-core')
const {spawn} = require('node:child_process')
const {setTimeout: delay} = require('node:timers/promises')
async function main(){
  const server=spawn('.venv\\Scripts\\python.exe',['-m','uvicorn','app:app','--port','8765'],{
    env:{...process.env,OPENAI_API_KEY:''},stdio:'inherit',windowsHide:true
  })
  let browser
  try {
    browser=await chromium.launch({channel:'msedge',headless:true})
    const page=await browser.newPage({viewport:{width:1366,height:820}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e))
    await delay(1200)
    await page.goto('http://127.0.0.1:8765')
    page.setDefaultTimeout(5000)
    await page.getByText('Tìm và sửa lỗi').click()
    await page.getByLabel('Gửi').click()
    await page.locator('.error').waitFor()
    await page.getByText('Phiên mới').click()
    await page.locator('.hero').waitFor()
    await page.getByText('test_calculator.py',{exact:true}).first().click()
    await page.getByText('Thử nén context').click()
    await page.getByText('Dual Context',{exact:true}).click()
    await page.getByText('Chạy so sánh').waitFor()
    if(!await page.getByText('Chạy so sánh').isDisabled()) throw Error('API key guard')
    await page.getByText('Xem nhiệm vụ chung').click()
    await page.setViewportSize({width:390,height:844})
    if(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth)) throw Error('overflow')
    await page.getByText('Về hội thoại').click()
    if(!await page.locator('textarea').inputValue()) throw Error('Draft lost')
    if(errors.length) throw errors[0]
    console.log('Edge smoke OK')
  } finally {
    await browser?.close()
    server.kill()
  }
}
main().catch(e=>{console.error(e); process.exitCode=1})
