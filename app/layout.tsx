import type { Metadata, Viewport } from 'next'
import { Hahmlet } from 'next/font/google'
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
// 글꼴: 본문은 기기 기본 한글 글꼴(내려받기 0), 제목은 Hahmlet 굵게 한 가지만(빌드 때 받아 자체 호스팅, 필요한 글자 구간만 내려받음).
// 붓 글꼴 Song Myung 은 쓰는 화면(1면 석문)에서만 불러온다 (app/(public)/page.tsx)
const display = Hahmlet({ weight: '700', subsets: ['latin'], preload: false, display: 'swap', variable: '--font-display' })

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffffff' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={display.variable}>
      <body>{children}</body>
    </html>
  )
}
