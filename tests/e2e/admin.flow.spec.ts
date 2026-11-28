import { expect, test, type Page } from '@playwright/test'
import path from 'node:path'

// T05·T06·T18·T19·T20·T27: 관리자 UI 만으로 작성 → 사진 → 발행 → 실제 URL → 수정 → 비공개 → 휴지통 → 복원
// 전제: 로컬 Supabase(seed) + 개발 서버(PUBLISH_MODE=local, PUBLISH_VERIFY_URL=개발 서버 주소)

const EMAIL = 'editor@example.com'
const PASSWORD = 'local-dev-password-1'
const stamp = Date.now().toString(36)
const TITLE = `테스트 공모전 기사 ${stamp}`

async function login(page: Page) {
  await page.goto('/admin/login')
  await page.getByLabel('이메일 주소').fill(EMAIL)
  await page.getByLabel('비밀번호', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.getByRole('heading', { name: '편집국 첫 화면', level: 1 })).toBeVisible()
}

async function waitSaved(page: Page) {
  await expect(page.getByText(/^저장됨 ·/)).toBeVisible({ timeout: 30_000 })
}

async function waitJob(page: Page, text: RegExp) {
  await expect(page.getByRole('status').filter({ hasText: text }).first()).toBeVisible({ timeout: 120_000 })
}

test.describe.configure({ mode: 'serial' })

test('잘못된 비밀번호는 한국어 오류', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByLabel('이메일 주소').fill(EMAIL)
  await page.getByLabel('비밀번호', { exact: true }).fill('wrong-password-1')
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.locator('p[role=alert]')).toContainText('이메일 또는 비밀번호가 맞지 않습니다')
})

test('편집 권한 없는 계정은 로그인 거부', async ({ page }) => {
  await page.goto('/admin/login')
  await page.getByLabel('이메일 주소').fill('reporter@example.com')
  await page.getByLabel('비밀번호', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.locator('p[role=alert]')).toContainText('편집 권한이 없습니다')
})

test('기사 작성부터 발행·수정·비공개·휴지통·복원까지', async ({ page, context }) => {
  page.on('dialog', (d) => d.accept())
  await login(page)

  // 새 기사 → ‘공모전 모집’: 분류·형식·작성자가 정해진 채로 열리고, 작성 화면에서는 바꾸는 칸이 없다
  await page.getByRole('link', { name: '새 기사 쓰기', exact: true }).first().click()
  await page.getByRole('button', { name: /공모전 모집/ }).click()
  await expect(page.getByRole('heading', { name: '기사 작성' })).toBeVisible()
  const editUrl = page.url()
  const info = page.locator('#section-4')
  await expect(info).toContainText('공모전')
  await expect(info).toContainText('공모전 모집')
  await expect(info).toContainText('김상돈')
  await expect(info.getByRole('radio')).toHaveCount(0)
  await expect(info.locator('select')).toHaveCount(0)
  await page.getByRole('textbox', { name: '제목', exact: true }).fill(TITLE)
  await page.getByLabel(/^요약/).fill('테스트용 공모전 기사입니다. 접수 기간과 대상을 확인합니다.')

  // 본문: 한글 입력 (IME 조합 중 저장 끊김이 없어야 함)
  const body = page.getByRole('textbox', { name: '기사 본문' })
  await body.click()
  await page.keyboard.type('가상의 협회가 공모전 작품을 받는다. 누구나 참여할 수 있다.')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: /문단 형식/ }).click() // SunEditor 도구 막대: 문단 형식 → 소제목
  await page.getByRole('button', { name: '소제목', exact: true }).click()
  await page.keyboard.type('응모 방법')

  // 사진: EXIF 회전 + GPS 가 있는 3000x2000 JPEG → 고르면 바로 압축·업로드되어 본문 커서 자리에 들어간다
  const { default: sharpLib } = await import('sharp')
  const unique = await sharpLib(path.join(import.meta.dirname, '../fixtures/exif-rotated.jpg'))
    .composite([{ input: { create: { width: 40, height: 40, channels: 3, background: { r: Math.floor(Math.random() * 256), g: Math.floor(Math.random() * 256), b: Math.floor(Math.random() * 256) } } }, left: 10, top: 10 }])
    .withMetadata({ orientation: 6 })
    .withExifMerge({ IFD3: { GPSLatitudeRef: 'N' } })
    .jpeg({ quality: 92 })
    .toBuffer()
  await page.setInputFiles('#photo-input', { name: `exif-rotated-${stamp}.jpg`, mimeType: 'image/jpeg', buffer: unique })
  // 새 사진이면 ‘올렸습니다.’, 같은 사진을 전에 올렸으면 다시 올리지 않고 그대로 붙인다
  await expect(page.getByText(/올렸습니다\.|그대로 첨부했습니다\./)).toBeVisible({ timeout: 60_000 })
  await page.getByLabel('사진 설명 (대체텍스트, 필수)').fill('한지 위에 굵은 먹 획이 그어진 테스트 작품')
  await page.getByLabel(/게재 권한, 필수/).selectOption('own')
  await expect(page.getByText('저장했습니다.')).toBeVisible()

  // 위장 파일은 거부
  await page.setInputFiles('#photo-input', path.join(import.meta.dirname, '../fixtures/fake.jpg'))
  await expect(page.getByText(/올릴 수 없는 파일입니다/)).toBeVisible()

  // 공모전 정보
  await page.getByLabel('행사(공모전) 이름').fill(`테스트 공모전 ${stamp}`)
  await page.getByLabel('주최 기관').fill('테스트 협회')
  await page.getByLabel('접수 시작일').fill('2026-11-01')
  await page.getByLabel('접수 마감일').fill('2099-12-31')
  await page.getByRole('checkbox', { name: /자체 기사입니다/ }).check()
  await page.getByLabel('취재·검증 근거').fill('주최 측 요강 원문 확인 및 전화 취재')
  await waitSaved(page)

  // 새로 고쳐도 서버 초안이 복원된다
  await page.reload()
  await expect(page.getByRole('textbox', { name: '제목', exact: true })).toHaveValue(TITLE)
  await expect(page.getByRole('textbox', { name: '기사 본문' })).toContainText('누구나 참여할 수 있다')

  // 미리보기 (인증 전용)
  const preview = await context.newPage()
  await preview.goto(editUrl.replace('/edit', '/preview'))
  await expect(preview.getByRole('heading', { level: 1, name: TITLE })).toBeVisible()
  await expect(preview.getByText('미리보기 — 아직 공개되지 않은 화면입니다')).toBeVisible()
  await preview.close()

  // 발행
  await page.getByRole('button', { name: '기사 발행' }).click()
  await page.getByRole('button', { name: '발행하기' }).click()
  await waitJob(page, /발행 완료/)

  const slug = await page.getByLabel('기사 주소 (고유 주소, slug)').inputValue()
  const pub = await page.request.get(`/articles/${slug}`)
  expect(pub.status()).toBe(200)
  const html = await pub.text()
  expect(html).toContain(TITLE)
  expect(html).toContain('"@type":"NewsArticle"')
  const firstPublished = html.match(/입력 <time dateTime="([^"]+)"/)?.[1]
  expect(firstPublished).toBeTruthy()

  // 공개 사진: 세로로 회전되어 있고 EXIF(GPS) 없음
  const imgSrc = html.match(/src="(\/media\/[a-f0-9]{64}\.(?:webp|jpg))"/)?.[1]
  expect(imgSrc).toBeTruthy()
  const img = await page.request.get(imgSrc!)
  expect(img.status()).toBe(200)
  const meta = await sharpLib(Buffer.from(await img.body())).metadata()
  expect(meta.height! > meta.width!).toBe(true)
  expect(meta.exif).toBeUndefined()

  // 수정: 초안 변경은 공개본에 보이지 않는다 (T20)
  await page.reload()
  await page.getByRole('textbox', { name: '제목', exact: true }).fill(`${TITLE} (수정)`)
  await waitSaved(page)
  expect(await (await page.request.get(`/articles/${slug}`)).text()).not.toContain(`${TITLE} (수정)`)
  const search = await (await page.request.get('/search-index.json')).text()
  expect(search).not.toContain(`${TITLE} (수정)`)

  // 수정 발행: 최초 발행일 유지
  await page.getByRole('button', { name: '수정 내용 발행' }).click()
  await page.getByRole('button', { name: '발행하기' }).click()
  await waitJob(page, /발행 완료/)
  const html2 = await (await page.request.get(`/articles/${slug}`)).text()
  expect(html2).toContain(`${TITLE} (수정)`)
  expect(html2.match(/입력 <time dateTime="([^"]+)"/)?.[1]).toBe(firstPublished)
  expect(await (await page.request.get('/rss.xml')).text()).toContain(`${TITLE} (수정)`)
  expect(await (await page.request.get('/sitemap.xml')).text()).toContain(`/articles/${slug}`)

  // 비공개
  await page.reload()
  await page.getByRole('button', { name: '독자 화면에서 내리기' }).click()
  await page.getByRole('button', { name: '비공개로 돌리기' }).click()
  await waitJob(page, /발행 완료/)
  expect((await page.request.get(`/articles/${slug}`)).status()).toBe(404)
  expect(await (await page.request.get('/sitemap.xml')).text()).not.toContain(`/articles/${slug}`)
  expect(await (await page.request.get('/rss.xml')).text()).not.toContain(slug)

  // 목록: 검색·필터 → 휴지통 → 복원
  await page.goto(`/admin/articles?q=${encodeURIComponent(stamp)}&visibility=withdrawn`)
  await expect(page.getByRole('heading', { level: 2, name: `${TITLE} (수정)` })).toBeVisible()
  await page.getByText('더보기', { exact: true }).click()
  await page.getByRole('button', { name: '휴지통으로' }).click()
  await expect(page.getByText('휴지통으로 옮겼습니다.')).toBeVisible()
  await page.goto('/admin/trash')
  await page.getByRole('button', { name: `복원: ${TITLE} (수정)` }).click()
  await expect(page.getByText('초안으로 복원했습니다.')).toBeVisible()
  await page.goto(editUrl)
  await expect(page.getByText('상태:').locator('strong')).toHaveText('발행 전')
  expect((await page.request.get(`/articles/${slug}`)).status()).toBe(404) // 복원은 자동 재발행하지 않는다
})

test('편집국 메뉴: 하는 일별 묶음으로 모든 화면에 간다 (초보자 길찾기)', async ({ page }) => {
  await login(page)
  // 편집국 첫 화면의 신문 1면 축소판: 머리기사·이 주의 작품을 눌러 바로 바꾼다
  await expect(page.getByRole('heading', { name: '신문 1면' })).toBeVisible()
  await page.getByRole('button', { name: '머리기사 바꾸기' }).click()
  await expect(page.getByRole('radio', { name: /자동: 가장 최근에 발행한 기사/ })).toBeVisible()
  await page.getByRole('button', { name: '취소' }).click()
  await page.getByRole('button', { name: '이 주의 작품 바꾸기' }).click()
  await expect(page.getByRole('radio', { name: /자동: 석문이 적힌 가장 최근 작품/ })).toBeVisible()
  await page.getByRole('button', { name: '취소' }).click()
  // 왼쪽 메뉴: 묶음 제목과 신문사 정보 갈래 화면
  const nav = page.getByRole('navigation', { name: '편집국 메뉴' })
  for (const group of ['기사', '사진', '신문사 정보', '관리']) await expect(nav.getByRole('heading', { name: group, exact: true })).toBeVisible()
  for (const [link, heading] of [['등록 정보', '등록 정보'], ['안내 문서', '안내 문서'], ['발행 기록', '발행 기록'], ['검색 노출', '검색 노출']]) {
    await nav.getByRole('link', { name: link, exact: true }).click()
    await expect(page.getByRole('heading', { name: heading, level: 1 })).toBeVisible()
    await expect(nav.getByRole('link', { name: link, exact: true })).toHaveAttribute('aria-current', 'page')
  }
  expect((await page.request.get('/admin/settings/nothing')).status()).toBe(404)
})
