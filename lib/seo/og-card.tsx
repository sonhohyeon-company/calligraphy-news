// 공유 미리보기 그림 (카카오톡·문자·SNS 링크 카드, 1200×630).
// 빌드 때 한 번 그려 정적 파일로 둔다 (런타임 함수·이미지 변환 없음 → Vercel 무료 한도에 영향 없음).
// 글꼴: Song Myung(붓 명조, OFL).
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { ImageResponse } from 'next/og'
import type { Category, PublicArticle, Site } from '../content/schema'

const W = 1200
const H = 630
const INK = '#121417'
const MUTED = '#5d6470'
const ACCENT = '#b03621'
const MAT = '#f2f4f7'

// Node Buffer 는 더 큰 공용 메모리의 일부일 수 있어, 글꼴 해석기에 넘길 때는 딱 맞는 ArrayBuffer 로 자른다
const ab = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer
// 한글 전체(약 600KB)·라틴 woff 두 개 (ImageResponse 는 woff2 를 못 읽는다). 빌드 때만 읽는다
const FONTS = ['korean', 'latin'].map((k) => ({
  name: 'Song Myung',
  data: ab(fs.readFileSync(path.join(process.cwd(), `node_modules/@fontsource/song-myung/files/song-myung-${k}-400-normal.woff`))),
  weight: 400 as const,
  style: 'normal' as const,
}))

const dataUri = (buf: Buffer, type: string) => `data:${type};base64,${buf.toString('base64')}`
// 제호 붓글씨 그림 (SiteHeader 의 MASTHEAD 와 같은 파일·이름). 다른 제호면 붓 글꼴 글자로
const MAST = { name: '한국캘리문화신문', file: 'public/brand/masthead.webp', ratio: 545 / 1600 }
let mastheadCache: string | null = null
async function masthead() {
  mastheadCache ??= dataUri(await sharp(path.join(process.cwd(), MAST.file)).png().toBuffer(), 'image/png')
  return mastheadCache
}
async function Title({ name, width, fontSize }: { name: string; width: number; fontSize: number }) {
  if (name !== MAST.name) return <div style={{ display: 'flex', fontSize, lineHeight: 1 }}>{name}</div>
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={await masthead()} width={width} height={Math.round(width * MAST.ratio)} alt="" />
}
/** 공개 사진(/media/*.webp, 샘플 빌드는 /media/_samples/*)을 카드 칸 크기로 줄여 JPEG 로 */
async function photo(src: string, w: number, h: number, fit: 'cover' | 'inside') {
  const file = path.join(process.cwd(), 'public', src)
  if (!/^\/media\/(?:_samples\/)?[a-f0-9]{64}\.(webp|jpg|png)$/.test(src) || !fs.existsSync(file)) return null
  const buf = await sharp(file).resize({ width: w, height: h, fit, withoutEnlargement: fit === 'inside' }).jpeg({ quality: 86 }).toBuffer()
  const m = await sharp(buf).metadata()
  return { src: dataUri(buf, 'image/jpeg'), width: m.width!, height: m.height! }
}

/** PNG(ImageResponse) → JPEG: 카카오톡 미리보기가 빨리 뜨도록 용량을 줄인다 */
async function toJpeg(res: ImageResponse) {
  const jpg = await sharp(Buffer.from(await res.arrayBuffer())).jpeg({ quality: 88, mozjpeg: true }).toBuffer()
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' } })
}

const Seal = ({ ch, size }: { ch: string; size: number }) => (
  <div style={{ display: 'flex', width: size, height: size, alignItems: 'center', justifyContent: 'center', border: `3px solid ${ACCENT}`, borderRadius: 6, color: ACCENT, fontSize: size * 0.58, lineHeight: 1 }}>{ch}</div>
)

/** 사이트 기본 카드: 1면 제호판 (제호 · 표어 · 위아래 먹선 · 인장) */
export async function siteCard(site: Site) {
  const motto = site.motto || site.slogan || ''
  const desc = '캘리그라피 전문 인터넷 신문'
  return toJpeg(
    new ImageResponse(
      (
        <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#fff', padding: '64px 80px', fontFamily: 'Song Myung', color: INK }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: `2px solid ${INK}`, paddingBottom: 18, fontSize: 26, color: MUTED }}>
            <span>{desc}</span>
            <Seal ch="먹" size={56} />
          </div>
          <div style={{ display: 'flex', flex: 1, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            {await Title({ name: site.name, width: 640, fontSize: 96 })}
            {motto && <div style={{ display: 'flex', marginTop: 34, fontSize: 34, letterSpacing: 10, color: MUTED }}>{motto}</div>}
          </div>
          <div style={{ display: 'flex', borderTop: `6px solid ${INK}` }} />
        </div>
      ),
      { width: W, height: H, fonts: FONTS },
    ),
  )
}

/** 기사 카드: 왼쪽 사진(작품은 자르지 않고 흰 매트에), 오른쪽 분야 · 제목 · 제호 · 기자 인장 */
export async function articleCard(a: PublicArticle, category: Category | null, authorName: string, siteName: string) {
  const PW = 620 // 사진 칸 너비
  const img = a.image
  // 작품이거나 세로로 긴 사진(세로 글씨 수상작 등)은 잘라내지 않고 매트 위에 온전히
  const artwork = Boolean(img && (img.artworkTitle || img.transcription || img.body.height > img.body.width))
  const src = img ? (img.large ?? img.body).src : ''
  const pic = img ? await photo(src, artwork ? PW - 120 : PW, artwork ? H - 120 : H, artwork ? 'inside' : 'cover') : null
  const kicker = category?.name ?? ''
  const title = a.title.length > 58 ? `${a.title.slice(0, 56)}…` : a.title
  const size = pic ? (title.length <= 22 ? 54 : title.length <= 36 ? 46 : 40) : title.length <= 22 ? 72 : title.length <= 40 ? 60 : 50
  const seal = authorName.trim().slice(0, 1)
  // 한 줄에 들어가는 글자 수(한글 한 글자 ≈ 글자 크기). 이보다 긴 어절(띄어쓰기 없는 긴 낱말)은 잘라 여러 덩어리로
  const perLine = Math.floor((pic ? W - PW - 116 : W - 192) / size)
  const text = (
    <div style={{ display: 'flex', flex: 1, flexDirection: 'column', padding: pic ? '58px 60px 52px 56px' : '72px 96px 60px', color: INK }}>
      {kicker && <div style={{ display: 'flex', fontSize: 28, color: ACCENT, justifyContent: pic ? 'flex-start' : 'center' }}>{kicker}</div>}
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: pic ? 'flex-start' : 'center' }}>
        {/* 어절 단위 줄바꿈: 어절마다 한 덩어리로 (그림 엔진이 keep-all 을 지원하지 않는다) */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: pic ? 'flex-start' : 'center', fontSize: size, lineHeight: 1.38 }}>
          {title.split(/\s+/).flatMap((w, i, all) =>
            (w.match(new RegExp(`.{1,${perLine}}`, 'gu')) ?? [w]).map((part, j, parts) => (
              <span key={`${i}-${j}`} style={{ whiteSpace: 'nowrap', marginRight: i < all.length - 1 && j === parts.length - 1 ? size * 0.28 : 0 }}>{part}</span>
            )),
          )}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: `3px solid ${INK}`, paddingTop: 22 }}>
        {await Title({ name: siteName, width: 170, fontSize: 32 })}
        {seal && <Seal ch={seal} size={50} />}
      </div>
    </div>
  )
  return toJpeg(
    new ImageResponse(
      (
        <div style={{ display: 'flex', width: '100%', height: '100%', background: '#fff', fontFamily: 'Song Myung' }}>
          {pic && (
            <div style={{ display: 'flex', width: PW, height: H, alignItems: 'center', justifyContent: 'center', background: artwork ? MAT : INK, overflow: 'hidden' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pic.src} width={pic.width} height={pic.height} alt="" style={artwork ? { border: '10px solid #fff', boxShadow: '0 0 0 1px #e3e6eb' } : {}} />
            </div>
          )}
          {text}
        </div>
      ),
      { width: W, height: H, fonts: FONTS },
    ),
  )
}

export const OG_SIZE = { width: W, height: H }
