// 실제 초기 전송량 측정 (압축 응답·실제 로딩 이미지 포함, 확대 이미지 제외). T13
// 사용법: node scripts/measure.mjs http://localhost:3400 / /articles/sample-contest-open
import { chromium, devices } from '@playwright/test'

const [base, ...paths] = process.argv.slice(2)
const browser = await chromium.launch()
for (const [label, device] of [['모바일', devices['Pixel 7']], ['PC', devices['Desktop Chrome']]]) {
  for (const p of paths) {
    const ctx = await browser.newContext({ ...device })
    const page = await ctx.newPage()
    const reqs = []
    page.on('requestfinished', (r) => reqs.push(r))
    await page.goto(base + p, { waitUntil: 'networkidle' })
    let total = 0
    const byType = {}
    for (const r of reqs) {
      const s = await r.sizes().catch(() => null)
      if (!s) continue
      const bytes = s.responseBodySize + s.responseHeadersSize
      total += bytes
      const t = r.resourceType()
      byType[t] = (byType[t] ?? 0) + bytes
    }
    const kb = (n) => `${(n / 1024).toFixed(0)}KB`
    console.log(`${label} ${p}: 요청 ${reqs.length}회, 전송 ${kb(total)} (${Object.entries(byType).map(([k, v]) => `${k} ${kb(v)}`).join(', ')})`)
    await ctx.close()
  }
}
await browser.close()
