import type { Metadata, Viewport } from 'next'
import fs from 'node:fs'
import path from 'node:path'
import './globals.css'
import { getSite } from '@/lib/content/load'
import { SITE_URL } from '@/lib/env'
import { robotsMeta } from '@/lib/seo/metadata'

export function generateMetadata(): Metadata {
  const site = getSite()
  const other: Record<string, string> = {}
  if (site.verification.naver) other['naver-site-verification'] = site.verification.naver
  if (site.verification.bing) other['msvalidate.01'] = site.verification.bing
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `${site.name}`, template: `%s | ${site.name}` },
    description: site.description,
    applicationName: site.name,
    robots: robotsMeta(),
    alternates: { types: { 'application/rss+xml': [{ url: '/rss.xml', title: `${site.name} 최신 기사` }] } },
    verification: { ...(site.verification.google ? { google: site.verification.google } : {}), other },
    formatDetection: { telephone: false },
  }
}

// 확대 축소를 막지 않는다 (maximum-scale 미지정)
// 글꼴: 본문은 기기 기본 한글 글꼴(내려받기 0). 제목(Hahmlet 굵게)·붓(Song Myung) 글꼴은 빌드 때
// 공개 콘텐츠·화면 문구에 쓰인 글자만 담아 만든 파일 1~2개를 쓴다 (scripts/build-fonts.ts → public/fonts).
// 편집국은 아무 글자나 입력하므로 전체 글꼴을 따로 불러온다 (app/admin/layout.tsx).
type FontFile = { file: string; unicodeRange?: string }
function fontManifest(): { display: FontFile[]; brush: FontFile[] } {
  try {
    return JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ process.cwd(), 'public/fonts/manifest.json'), 'utf8'))
  } catch {
    return { display: [], brush: [] } // 글꼴 파일이 없으면 기기 기본 명조로 보인다 (로컬 개발에서 받지 못했을 때)
  }
}
const face = (family: string, f: FontFile, weight: number) =>
  `@font-face{font-family:'${family}';font-style:normal;font-weight:${weight};font-display:swap;src:url(/fonts/${f.file}) format('woff2')${f.unicodeRange ? `;unicode-range:${f.unicodeRange}` : ''}}`

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffffff' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const fonts = fontManifest()
  const css =
    fonts.display.map((f) => face('Hahmlet Sub', f, 700)).join('') +
    fonts.brush.map((f) => face('Song Myung Sub', f, 400)).join('') +
    // html:root: globals.css 의 :root 값보다 우선 (스타일 순서와 상관없이)
    `html:root{--font-display:'Hahmlet Sub';--font-brush:'Song Myung Sub','Song Myung','Noto Serif KR',AppleMyungjo,Batang,'바탕',serif}`
  return (
    <html lang="ko">
      <head>
        {/* 제목 글꼴은 모든 화면에 쓰이므로 미리 받는다 (머리기사 제목이 빨리 제 글꼴로 보이게) */}
        {fonts.display.map((f) => (
          <link key={f.file} rel="preload" href={`/fonts/${f.file}`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
        <style dangerouslySetInnerHTML={{ __html: css }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
