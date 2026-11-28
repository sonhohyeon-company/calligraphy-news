'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { duplicateArticle, trashArticle } from '@/app/admin/actions'
import { OFFLINE_ACTION } from '@/lib/admin/errors'

// 홈 맨 위 기사 지정은 ‘홈 화면 꾸미기’ 한 곳에서만 한다 (같은 일을 두 곳에서 하면 헷갈린다)
export function ArticleRowActions({ id, slug, visibility }: { id: string; slug: string; visibility: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState('')
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, done: string) =>
    start(async () => {
      try {
        const r = await fn()
        setMsg(r.ok ? done : (r.message ?? '처리하지 못했습니다.'))
        if (r.ok) router.refresh()
      } catch {
        setMsg(OFFLINE_ACTION)
      }
    })
  // 줄마다 단추는 ‘편집’ 하나. 나머지는 ‘더보기’ 안에 (목록이 단추로 붐비지 않게)
  const item = 'flex min-h-10 w-full items-center rounded-md px-3 text-left text-[0.9643rem] font-medium hover:bg-[#f3f4f6]'
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <Link href={`/admin/articles/${id}/edit`} className="btn btn-sm">편집</Link>
      <details className="relative">
        <summary className="btn btn-sm btn-ghost list-none after:!ml-0.5 [&::-webkit-details-marker]:hidden">더보기</summary>
        <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-line bg-white p-1.5 shadow-[0_10px_30px_rgb(17_20_28/0.14)]">
          <Link href={`/admin/articles/${id}/preview`} className={item}>미리보기</Link>
          {visibility === 'public' && <a href={`/articles/${slug}`} target="_blank" rel="noopener" className={item}>독자 화면에서 보기 (새 창)</a>}
          {/* 내리기는 확인 절차가 있는 편집 화면 ‘발행’ 칸에서 한다 */}
          {visibility === 'public' && <Link href={`/admin/articles/${id}/edit#publish-title`} className={item}>독자 화면에서 내리기</Link>}
          <button type="button" className={item} disabled={pending} onClick={() => start(async () => {
            try {
              const r = await duplicateArticle(id)
              if (r.ok) router.push(`/admin/articles/${r.id}/edit`)
              else setMsg(r.message)
            } catch {
              setMsg(OFFLINE_ACTION)
            }
          })}>복사해서 새 기사 쓰기</button>
          {visibility !== 'public' && (
            <button type="button" className={`${item} text-error hover:bg-error-tint`} disabled={pending} onClick={() => {
              if (confirm('이 기사를 휴지통으로 옮길까요? 휴지통에서 언제든 복원할 수 있습니다.')) run(() => trashArticle(id), '휴지통으로 옮겼습니다.')
            }}>휴지통으로</button>
          )}
        </div>
      </details>
      {msg && <span role="status" aria-live="polite" className="w-full text-right text-[0.9286rem] font-semibold text-indigo">{msg}</span>}
    </div>
  )
}
