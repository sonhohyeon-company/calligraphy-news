import type { Metadata } from 'next'
// 붓 글꼴: 로그인 화면 장식 '먹', 제호 미리보기 등에 쓴다 (독자 화면은 1면에서만 따로 불러온다)
import '@fontsource/song-myung/400.css'

// 편집국: 검색 노출 금지 (X-Robots-Tag 헤더도 함께 적용: next.config.ts)
export const metadata: Metadata = {
  title: { default: '편집국', template: '%s · 편집국' },
  robots: { index: false, follow: false, nocache: true },
}

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div data-admin className="min-h-dvh bg-sheet text-[1.0625rem]">{children}</div>
}
