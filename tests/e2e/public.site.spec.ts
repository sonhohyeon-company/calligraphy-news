import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// 샘플 콘텐츠 정적 빌드(next start) 대상. T01·T02·T03·T12·T22·T23·T26

const PAGES = ['/', '/articles', '/articles/sample-contest-open', '/articles/sample-interview-artist', '/category/contests', '/contests', '/search?q=공모전', '/about', '/authors/sample-reporter']
const WIDTHS = [320, 360, 390, 768, 1024, 1440]

test.describe('반응형 (T01)', () => {
  for (const width of WIDTHS) {
    test(`${width}px 가로 넘침 없음`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      for (const p of PAGES) {
        await page.goto(p)
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
        expect(overflow, `${p} @${width}`).toBeLessThanOrEqual(0)
      }
    })
  }
})

test.describe('접근성 (T02)', () => {
  for (const p of PAGES) {
    test(`axe 자동 검사 ${p}`, async ({ page }) => {
      await page.goto(p)
      await page.waitForLoadState('networkidle')
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([])
    })
  }

  test('키보드: 본문 바로가기 → 포커스 보임', async ({ page }) => {
    await page.goto('/')
    await page.keyboard.press('Tab')
    const skip = page.getByRole('link', { name: '본문 바로가기' })
    await expect(skip).toBeFocused()
    await expect(skip).toBeInViewport()
    const outline = await skip.evaluate((el) => getComputedStyle(el).outlineStyle)
    expect(outline).not.toBe('none')
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/#main$/)
  })

  // WCAG 2.2 AA 최소 24px. 손가락으로 누르기 편하도록 40px 이상으로 검사한다
  test('주요 버튼·메뉴 터치 영역 40px 이상', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('header button, header nav a, .btn, footer nav a')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && (r.height < 40 || r.width < 40)).length,
    )
    expect(small).toBe(0)
  })

  test('브라우저 200% 확대(= 640px 폭)에서 넘침 없음', async ({ page }) => {
    await page.setViewportSize({ width: 640, height: 900 })
    for (const p of ['/', '/articles/sample-contest-open', '/contests']) {
      await page.goto(p)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, p).toBeLessThanOrEqual(0)
    }
  })
})

test('글자만 크게(브라우저 글꼴 크기 150%·200%): 본문 비례 확대·넘침 없음 (T03, 글자 크기 버튼 대신)', async ({ page }) => {
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/articles/sample-contest-open')
    const bodySize = () => page.locator('.prose-ko p').first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize))
    // 기사 본문: 기준 15px × 1.125rem(휴대전화)·1.1875rem(태블릿·PC). 브라우저 글꼴 설정을 키우면 같은 비율로 커진다
    const base = await bodySize()
    expect(base).toBeCloseTo(width < 768 ? 16.875 : 17.8125, 2)
    const rootPct = await page.evaluate(() => (parseFloat(getComputedStyle(document.documentElement).fontSize) / 16) * 100)
    for (const scale of [1.5, 2]) {
      await page.evaluate((z) => (document.documentElement.style.fontSize = `${z}%`), rootPct * scale)
      expect(await bodySize()).toBeCloseTo(base * scale, 2)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      expect(overflow, `${width}px, 글자 ${scale * 100}%`).toBeLessThanOrEqual(0)
    }
  }
})

test.describe('JavaScript 없이 읽기 (T12·T22)', () => {
  test.use({ javaScriptEnabled: false })
  test('기사 원문·작성자·날짜·출처·이미지 alt·관련 기사 링크가 HTML 에 있다', async ({ page }) => {
    await page.goto('/articles/sample-contest-open')
    await expect(page.locator('h1')).toHaveCount(1)
    await expect(page.locator('h1')).toContainText('가상 손글씨 공모전')
    await expect(page.locator('time[datetime$="+09:00"]').first()).toBeVisible()
    await expect(page.getByRole('link', { name: '샘플 기자', exact: true })).toHaveAttribute('href', '/authors/sample-reporter') // 바이라인 (기사 끝 기자 소개에도 링크가 하나 더 있다)
    await expect(page.getByRole('heading', { name: '출처' })).toBeVisible()
    await expect(page.getByRole('heading', { name: '관련 기사' })).toBeVisible()
    await expect(page.getByText('접수 중').or(page.getByText('접수 종료')).or(page.getByText('접수 예정')).first()).toBeVisible()
    const alts = await page.locator('article figure img').evaluateAll((imgs) => imgs.map((i) => i.getAttribute('alt')))
    expect(alts.every((a) => a && a.length > 3)).toBe(true)
    // 공모전 정보는 포스터가 아니라 텍스트로
    await expect(page.getByText('제1회 가상 손글씨 공모전 (샘플)').first()).toBeVisible()
  })
})

test('메타데이터·canonical·JSON-LD (T12·T24)', async ({ request }) => {
  const html = await (await request.get('/articles/sample-contest-open')).text()
  expect(html).toMatch(/<link rel="canonical" href="[^"]+\/articles\/sample-contest-open"/)
  expect(html).toContain('property="og:type" content="article"')
  expect(html).toContain('property="og:locale" content="ko_KR"')
  expect(html).toMatch(/property="article:published_time" content="[^"]+\+09:00"/)
  expect(html).toContain('name="twitter:card"')
  expect(html).toContain('<html lang="ko"')
  const ld = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]!))
  const article = ld.flatMap((x) => x['@graph'] ?? [x]).find((n: { '@type': string }) => n['@type'] === 'NewsArticle')
  expect(article.headline).toContain('가상 손글씨 공모전')
  expect(article.author[0].url).toContain('/authors/sample-reporter')
  expect(article.image[0]).toMatch(/^https?:\/\/.+\/media\//)
  // 샘플 빌드는 색인 금지
  expect(html).toContain('<meta name="robots" content="noindex, nofollow"/>')
})

test('XML 유효성·RSS autodiscovery (T23)', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute('href', /\/rss\.xml$/)
  for (const path of ['/rss.xml', '/sitemap.xml', '/news-sitemap.xml']) {
    const res = await request.get(path)
    expect(res.status()).toBe(200)
    expect(res.headers()['content-type']).toMatch(/xml/)
    const text = await res.text()
    const ok = await page.evaluate((t) => !new DOMParser().parseFromString(t, 'application/xml').querySelector('parsererror'), text)
    expect(ok, path).toBe(true)
  }
  const sitemap = await (await request.get('/sitemap.xml')).text()
  expect(sitemap).not.toContain('/search')
  expect(sitemap).not.toContain('/admin')
  // 샘플·시험 운영: 크롤러가 noindex 헤더를 읽을 수 있게 공개 주소는 열어 두고, 편집국·검색만 막는다 (색인 금지는 X-Robots-Tag)
  const robots = await (await request.get('/robots.txt')).text()
  expect(robots).toContain('Disallow: /admin')
  expect(robots).not.toMatch(/^Sitemap:/m)
  const home = await request.get('/')
  expect(home.headers()['x-robots-tag']).toContain('noindex')
})

test('없는 주소는 404, 검색 페이지는 noindex (T26)', async ({ request }) => {
  expect((await request.get('/articles/does-not-exist')).status()).toBe(404)
  expect((await request.get('/category/nope')).status()).toBe(404)
  expect((await request.get('/articles/page/99')).status()).toBe(404)
  const search = await (await request.get('/search?q=x')).text()
  expect(search).toMatch(/<meta name="robots" content="noindex/)
})

test('내부 검색: 유의어·결과 개수 (T25)', async ({ page }) => {
  await page.goto('/search?q=' + encodeURIComponent('캘리그라피'))
  await expect(page.getByRole('status').filter({ hasText: '검색 결과' })).toContainText('건')
  await expect(page.getByRole('link', { name: /캘리그래피의 경계/ })).toBeVisible()
  await page.goto('/search?q=' + encodeURIComponent('없는낱말xyz'))
  await expect(page.getByText(/맞는 기사가 없습니다/)).toBeVisible()
})

test('공모전 상태는 오늘(한국 시간) 기준 텍스트로 표시 (T04)', async ({ page }) => {
  await page.goto('/contests')
  await expect(page.locator('[data-status="open"]').first()).toBeVisible()
  await expect(page.locator('[data-status="upcoming"]').first()).toHaveText('접수 예정')
  await expect(page.locator('[data-status="closed"]').first()).toHaveText('접수 종료')
  await page.getByRole('button', { name: '종료', exact: true }).click()
  await expect(page.locator('[data-contest-item]:visible')).toHaveCount(1)
})

test('공개 화면은 Supabase 를 부르지 않고 런타임 이미지 변환을 쓰지 않는다 (T09·T16)', async ({ page }) => {
  const hosts = new Set<string>()
  const paths: string[] = []
  page.on('request', (r) => {
    const u = new URL(r.url())
    hosts.add(u.host)
    paths.push(u.pathname)
  })
  for (const p of ['/', '/articles/sample-contest-open', '/search?q=공모전', '/contests']) {
    await page.goto(p)
    await page.waitForLoadState('networkidle')
  }
  expect([...hosts]).toEqual([new URL(page.url()).host])
  expect(paths.some((p) => p.startsWith('/_next/image'))).toBe(false)
  expect(paths.some((p) => /supabase|rest\/v1|storage\/v1/.test(p))).toBe(false)
})

test('이미지 확대: ESC 로 닫고 포커스 복귀', async ({ page }) => {
  await page.goto('/articles/sample-exhibition-ink')
  const trigger = page.getByRole('link', { name: /사진 크게 보기|원본 보기/ }).first()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: /크게 보기/ }).and(page.locator('[open]')).first()
  await expect(dialog).toBeVisible()
  await expect(page.getByRole('button', { name: '닫기 (ESC)' }).first()).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})
