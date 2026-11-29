import type { Metadata } from 'next'
import { Hahmlet } from 'next/font/google'
// 편집국은 아무 글자나 입력하므로 전체 글꼴을 쓴다 (독자 화면은 쓰는 글자만 담은 파일: app/layout.tsx)
// 붓 글꼴: 로그인 화면 장식 '먹', 제호 미리보기 등
import '@fontsource/song-myung/400.css'

const display = Hahmlet({ weight: '700', subsets: ['latin'], preload: false, display: 'swap', variable: '--font-display' })

// 편집국: 검색 노출 금지 (X-Robots-Tag 헤더도 함께 적용: next.config.ts)
export const metadata: Metadata = {
  title: { default: '편집국', template: '%s · 편집국' },
  robots: { index: false, follow: false, nocache: true },
}

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div data-admin className={`${display.variable} min-h-dvh bg-sheet text-[1.0625rem]`}>{children}</div>
}
