// 독자 화면 글꼴을 '쓰는 글자만' 담은 파일로 만든다 (빌드 직전 prebuild 에서 실행).
//
// 제목 글꼴(Hahmlet 굵게)·붓 글꼴(Song Myung)을 통째로 쓰면 한글이 100여 조각으로 나뉘어
// 한 화면에서 글꼴 파일만 9~14번 내려받는다 (Vercel 무료 한도 'CDN 요청'의 가장 큰 몫).
// 발행할 때마다 다시 빌드되므로, 지금 공개된 제목·분류·이름과 화면 문구에 쓰인 글자만 모아
// Google Fonts 의 글자 지정(text=) 기능으로 파일 1~2개를 받아 public/fonts 에 둔다 (독자는 Google 에 접속하지 않는다).
//
// 사용법: tsx scripts/build-fonts.ts   (CONTENT_DIR 로 콘텐츠 폴더 지정, 기본 content/published)
// 실패하면 빌드를 멈춘다. 로컬 개발(predev)에서는 `|| true` 로 실패해도 기본 글꼴로 계속한다.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const CONTENT = path.join(ROOT, process.env.CONTENT_DIR || 'content/published')
const OUT = path.join(ROOT, 'public/fonts')
// woff2 를 받도록 최신 브라우저로 요청한다
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const CHUNK = 700 // 요청 주소 길이 제한을 넘지 않게 한 파일에 담을 최대 글자 수

export type FontFile = { file: string; unicodeRange?: string }
export type FontManifest = { display: FontFile[]; brush: FontFile[] }

const readJson = <T>(f: string, fallback: T): T => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8')) as T
  } catch {
    return fallback
  }
}
const add = (set: Set<string>, s: unknown) => {
  if (typeof s === 'string') for (const c of s) if (c.trim()) set.add(c)
}

/** 제목 글꼴로 그리는 글자: 기사 제목·부제, 분류·기자 이름, 신문 이름·표어, 화면 문구(소스), 영문·숫자·문장부호 전부 */
function displayChars() {
  const s = new Set<string>()
  for (let c = 0x20; c <= 0x7e; c++) s.add(String.fromCharCode(c))
  add(s, '‘’“”…·「」『』《》〈〉–—•→←↑↓○×※★☆♥')
  const dir = path.join(CONTENT, 'articles')
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    const a = readJson<{ title?: string; subtitle?: string }>(path.join(dir, f), {})
    add(s, a.title)
    add(s, a.subtitle)
  }
  for (const c of readJson<{ name?: string }[]>(path.join(CONTENT, 'categories.json'), [])) add(s, c.name)
  for (const a of readJson<{ name?: string }[]>(path.join(CONTENT, 'authors.json'), [])) add(s, a.name)
  const site = readJson<Record<string, unknown>>(path.join(CONTENT, 'site.json'), {})
  for (const k of ['name', 'motto', 'slogan']) add(s, site[k])
  // 화면 문구: 독자 화면 소스에 적힌 글자 (주석 글자도 들어가지만 수십 자라 문제 없다)
  const src = ['components/public', 'app/(public)', 'app/not-found.tsx', 'app/layout.tsx', 'lib/contest.ts', 'lib/dates.ts', 'lib/content/site-defaults.ts']
  const walk = (p: string): string[] => (fs.statSync(p).isDirectory() ? fs.readdirSync(p).flatMap((x) => walk(path.join(p, x))) : /\.(tsx?|json)$/.test(p) ? [p] : [])
  for (const p of src.map((x) => path.join(ROOT, x)).filter(fs.existsSync).flatMap(walk)) add(s, fs.readFileSync(p, 'utf8'))
  return [...s].sort()
}

/** 붓 글꼴로 그리는 글자: 작품명·석문(1면 ‘이 주의 작품’), 신문 이름 */
function brushChars() {
  const s = new Set<string>()
  const dir = path.join(CONTENT, 'articles')
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    const a = readJson<{ photos?: { artworkTitle?: string; transcription?: string }[] }>(path.join(dir, f), {})
    for (const p of a.photos ?? []) {
      add(s, p.artworkTitle)
      add(s, p.transcription)
    }
  }
  add(s, readJson<Record<string, unknown>>(path.join(CONTENT, 'site.json'), {}).name)
  return [...s].sort()
}

/** 'U+AC00-AC02,U+B098' 꼴 */
function unicodeRange(chars: string[]) {
  const cps = [...new Set(chars.map((c) => c.codePointAt(0)!))].sort((a, b) => a - b)
  const out: string[] = []
  for (let i = 0; i < cps.length; ) {
    let j = i
    while (j + 1 < cps.length && cps[j + 1] === cps[j]! + 1) j++
    const hex = (n: number) => n.toString(16).toUpperCase()
    out.push(i === j ? `U+${hex(cps[i]!)}` : `U+${hex(cps[i]!)}-${hex(cps[j]!)}`)
    i = j + 1
  }
  return out.join(',')
}

async function fetchSubset(family: string, chars: string[], name: string): Promise<FontFile[]> {
  const files: FontFile[] = []
  for (let i = 0; i < chars.length; i += CHUNK) {
    const part = chars.slice(i, i + CHUNK)
    const cssUrl = `https://fonts.googleapis.com/css2?family=${family}&display=swap&text=${encodeURIComponent(part.join(''))}`
    const css = await (await fetch(cssUrl, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) })).text()
    const url = css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)\s*format\('woff2'\)/)?.[1]
    if (!url) throw new Error(`글꼴 주소를 찾지 못했습니다 (${family}): ${css.slice(0, 200)}`)
    const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30_000) })
    const buf = Buffer.from(await res.arrayBuffer())
    if (!res.ok || buf.subarray(0, 4).toString() !== 'wOF2') throw new Error(`글꼴 파일을 받지 못했습니다 (${family}, 응답 ${res.status})`)
    const file = `${name}-${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10)}.woff2`
    fs.writeFileSync(path.join(OUT, file), buf)
    // 파일이 하나면 모든 글자를 담으므로 범위를 적지 않는다 (없는 글자는 다음 글꼴로 넘어간다)
    files.push(chars.length > CHUNK ? { file, unicodeRange: unicodeRange(part) } : { file })
  }
  return files
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true })
  fs.mkdirSync(OUT, { recursive: true })
  const display = displayChars()
  const brush = brushChars()
  const manifest: FontManifest = {
    display: await fetchSubset('Hahmlet:wght@700', display, 'display'),
    brush: brush.length ? await fetchSubset('Song+Myung', brush, 'brush') : [],
  }
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  const kb = (files: FontFile[]) => files.reduce((s, f) => s + fs.statSync(path.join(OUT, f.file)).size, 0) / 1024
  console.log(`글꼴: 제목 ${display.length}자 → 파일 ${manifest.display.length}개 ${kb(manifest.display).toFixed(0)}KB, 붓 ${brush.length}자 → 파일 ${manifest.brush.length}개 ${kb(manifest.brush).toFixed(0)}KB`)
}

main().catch((e) => {
  console.error('글꼴 만들기 실패:', e instanceof Error ? e.message : e)
  process.exit(1)
})
