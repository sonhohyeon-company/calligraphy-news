'use client' // 오류 화면은 클라이언트 컴포넌트여야 한다

import Link from 'next/link'
import { useEffect } from 'react'

// 편집국 화면을 불러오다 오류가 나면(연결 끊김·저장소 일시 중지 등) 흰 화면 대신 이 안내를 보인다.
// (panel)/error.tsx 도 이 화면을 쓴다: 페이지 오류일 때는 왼쪽 메뉴가 그대로 남는다
export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined
  return (
    <div role="alert" className="mx-auto max-w-xl px-4 py-12 md:py-16">
      <h1 className="page-title">화면을 불러오지 못했습니다</h1>
      <p className="mt-3 text-[1rem] leading-relaxed text-muted">
        인터넷 연결이 끊겼거나 저장소가 잠시 응답하지 않습니다. 잠시 뒤 ‘다시 시도’를 누르세요. 계속되면 기술 관리자에게 알려 주세요.
      </p>
      <p className="mt-6 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={() => retry()}>다시 시도</button>
        <Link href="/admin" className="btn">편집국 첫 화면</Link>
      </p>
      {digest && <p className="mt-6 text-[0.8571rem] text-muted">오류 번호: {digest}</p>}
    </div>
  )
}
