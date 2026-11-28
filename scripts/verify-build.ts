// 빌드 결과 검수 (npm run build 후 실행): T09·T12·T16·T20
// - 모든 공개 기사·분류·작성자·목록 페이지가 정적으로 생성되었는가 (런타임 재검증 없음)
// - 공개 스냅샷과 release.json 이 일치하는가, 샘플이 운영 스냅샷에 섞이지 않았는가
// - 브라우저 번들에 서비스 키·비밀값이 없는가
// - 검색 인덱스 크기(압축 전송 목표 200KB)
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

const ROOT = process.cwd()
const CONTENT_DIR = process.env.CONTENT_DIR || 'content/published'
const problems: string[] = []
const notes: string[] = []
const fail = (m: string) => problems.push(m)

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, '.next/prerender-manifest.json'), 'utf8')) as {
  routes: Record<string, { initialRevalidateSeconds: number | false }>
}
const routes = manifest.routes
const articlesDir = path.join(ROOT, CONTENT_DIR, 'articles')
const articles = fs.existsSync(articlesDir) ? fs.readdirSync(articlesDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(articlesDir, f), 'utf8'))) : []

// 1) 정적 생성
const expected = ['/', '/articles', '/contests', '/search', '/rss.xml', '/sitemap.xml', '/robots.txt', '/search-index.json', ...articles.map((a) => `/articles/${a.slug}`)]
for (const r of expected) {
  if (!routes[r]) fail(`정적으로 생성되지 않은 공개 경로: ${r}`)
  else if (routes[r].initialRevalidateSeconds !== false) fail(`공개 경로에 런타임 재검증이 설정됨: ${r}`)
}
const nsm = routes['/news-sitemap.xml']
if (!nsm || nsm.initialRevalidateSeconds !== 86400) fail('뉴스 사이트맵은 하루 1회 재생성(86400초)이어야 합니다.')
notes.push(`정적 생성 확인: 공개 기사 ${articles.length}건 + 기본 경로 ${expected.length - articles.length}개`)

// 2) 스냅샷·release.json 일치, 샘플 격리
if (CONTENT_DIR === 'content/published') {
  if (articles.some((a) => a.isSample)) fail('운영 스냅샷(content/published)에 샘플 기사가 있습니다.')
  const relFile = path.join(ROOT, 'public/release.json')
  if (articles.length && fs.existsSync(relFile)) {
    const rel = JSON.parse(fs.readFileSync(relFile, 'utf8')) as { articles: { id: string; revisionId: string }[] }
    const a = articles.map((x) => `${x.id}:${x.revisionId}`).sort().join()
    const b = rel.articles.map((x) => `${x.id}:${x.revisionId}`).sort().join()
    if (a !== b) fail('release.json 의 기사·리비전 목록이 공개 스냅샷과 다릅니다.')
  }
  for (const a of articles) {
    for (const p of a.photos ?? []) for (const v of [p.thumb, p.body, p.large].filter(Boolean)) {
      if (!fs.existsSync(path.join(ROOT, 'public', v.src))) fail(`공개 기사에서 쓰는 사진 파일이 없습니다: ${v.src}`)
    }
  }
}

// 3) 브라우저 번들 비밀값 검사
const secrets = [process.env.SUPABASE_SERVICE_ROLE_KEY, process.env.GITHUB_PUBLISH_TOKEN, process.env.VERCEL_DEPLOY_HOOK_URL].filter((s): s is string => Boolean(s && s.length > 8))
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]))
const clientFiles = walk(path.join(ROOT, '.next/static')).filter((f) => f.endsWith('.js'))
for (const f of clientFiles) {
  const js = fs.readFileSync(f, 'utf8')
  if (secrets.some((s) => js.includes(s)) || /SUPABASE_SERVICE_ROLE_KEY|GITHUB_PUBLISH_TOKEN/.test(js)) fail(`브라우저 번들에 비밀값이 포함됨: ${path.relative(ROOT, f)}`)
}
notes.push(`브라우저 번들 ${clientFiles.length}개 파일 비밀값 검사 완료`)

// 4) 검색 인덱스 크기
const idx = path.join(ROOT, '.next/server/app/search-index.json.body')
if (fs.existsSync(idx)) {
  const raw = fs.readFileSync(idx)
  const gz = zlib.gzipSync(raw).length
  notes.push(`검색 인덱스: 원본 ${(raw.length / 1024).toFixed(1)}KB, gzip ${(gz / 1024).toFixed(1)}KB (목표 200KB)`)
  if (gz > 200 * 1024) fail('검색 인덱스가 압축 후 200KB 를 넘습니다. 기간별 분할이 필요합니다 (docs/SEO_AI_SEARCH.md).')
}

// 5) robots·noindex 상태 기록
const robots = path.join(ROOT, '.next/server/app/robots.txt.body')
if (fs.existsSync(robots)) notes.push(`robots.txt: ${fs.readFileSync(robots, 'utf8').includes('Disallow: /\n') ? '전체 차단 (색인 미허용 상태)' : '색인 허용 규칙'}`)

for (const n of notes) console.log(`✓ ${n}`)
if (problems.length) {
  for (const p of problems) console.error(`✗ ${p}`)
  process.exit(1)
}
console.log('빌드 검수 통과')
