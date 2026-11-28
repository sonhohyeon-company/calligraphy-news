// 화면 검수용 스크린샷: node scripts/screenshots.mjs <기준URL> <저장폴더> <경로...>
import { chromium } from '@playwright/test'
const [base, out, ...paths] = process.argv.slice(2)
const browser = await chromium.launch()
for (const w of [390, 1440]) {
  const page = await browser.newPage({ viewport: { width: w, height: w < 500 ? 844 : 900 }, deviceScaleFactor: 1 })
  for (const p of paths) {
    await page.goto(base + p, { waitUntil: 'networkidle' })
    // 아래쪽 지연 로딩 사진까지 불러오도록 끝까지 천천히 내렸다가 올라온다
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 120)) } window.scrollTo(0, 0) })
    await page.waitForTimeout(800)
    const name = `${out}/${w}${p.replace(/[\/?=&]/g, '_') || '_home'}.png`
    await page.screenshot({ path: name, fullPage: true, animations: 'disabled' })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    console.log(name, 'overflow', overflow)
  }
  await page.close()
}
await browser.close()
