import type { NextConfig } from 'next'
import { indexingAllowed, SITE_URL, SITE_URL_CONFIGURED } from './lib/env'

const isDev = process.env.NODE_ENV === 'development'
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/$/, '')

// 정적 공개 페이지는 요청별 nonce 를 쓸 수 없어 인라인 스크립트를 허용한다.
// 본문은 구조화 JSON 화이트리스트 렌더링으로 HTML 삽입 자체가 없다.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob:${supabaseUrl ? ` ${supabaseUrl}` : ''}`,
  "font-src 'self'",
  `connect-src 'self'${supabaseUrl ? ` ${supabaseUrl}` : ''}${isDev ? ' ws:' : ''}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'", // 편집국 휴대전화 미리보기(iframe)만 허용
  ...(SITE_URL_CONFIGURED ? ['upgrade-insecure-requests'] : []),
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const noindex = { key: 'X-Robots-Tag', value: 'noindex, nofollow' }

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  // next/image 런타임 변환(/_next/image)을 쓰지 않는다: 이미지는 사전 압축된 정적 파일
  images: { unoptimized: true },
  // 뉴스 사이트맵(하루 1회 재생성)이 배포에 포함된 공개 스냅샷을 읽을 수 있게 한다
  outputFileTracingIncludes: { '/news-sitemap.xml': ['./content/published/**/*'] },
  async headers() {
    return [
      { source: '/:path*', headers: [...securityHeaders, ...(indexingAllowed() ? [] : [noindex])] },
      { source: '/admin/:path*', headers: [noindex, { key: 'Cache-Control', value: 'private, no-store' }] },
      { source: '/media/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      // 제호 그림(모든 화면)은 파일 이름이 바뀌지 않으므로 하루 캐시 + 바뀐 뒤 일주일까지는 묵은 것을 보여 주며 새로 받는다
      { source: '/brand/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
      // 글꼴 파일 이름에 내용 해시가 들어가므로(scripts/build-fonts.ts) 오래 보관해도 된다
      { source: '/fonts/:file*.woff2', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
      { source: '/release.json', headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }] },
    ]
  },
  async redirects() {
    // 운영 배포에서만: Vercel 기본 주소(*.vercel.app)로 들어온 요청을 운영 도메인으로 영구 이동 (중복 색인 방지)
    // 시험 운영처럼 운영 주소 자체가 *.vercel.app 이면 이동하지 않는다 (자기 자신으로 무한 이동 방지)
    if (process.env.VERCEL_ENV !== 'production' || !SITE_URL_CONFIGURED || /\.vercel\.app$/.test(new URL(SITE_URL).host)) return []
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: '(?<host>.+\\.vercel\\.app)' }],
        destination: `${SITE_URL}/:path*`,
        permanent: true,
      },
    ]
  },
}

export default config
