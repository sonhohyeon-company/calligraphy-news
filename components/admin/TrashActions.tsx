'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { deleteArticlePermanently, restoreArticle } from '@/app/admin/actions'
import { OFFLINE_ACTION } from '@/lib/admin/errors'

export function TrashActions({ id, slug, title, canDelete }: { id: string; slug: string; title: string; canDelete: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState('')
  const [open, setOpen] = useState(false)
  const [confirmSlug, setConfirmSlug] = useState('')
  return (
    <div className="lg:min-w-[13rem]">
      <div className="flex flex-wrap gap-1.5 lg:justify-end">
        <button type="button" className="btn btn-sm" aria-label={`복원: ${title}`} disabled={pending} onClick={() => start(async () => {
          try {
            const r = await restoreArticle(id)
            setMsg(r.ok ? '초안으로 복원했습니다.' : r.message)
            if (r.ok) router.refresh()
          } catch {
            setMsg(OFFLINE_ACTION)
          }
        })}>복원</button>
        {canDelete && <button type="button" className="btn btn-sm btn-ghost text-error hover:bg-error-tint" aria-expanded={open} onClick={() => setOpen((v) => !v)}>영구 삭제…</button>}
      </div>
      {open && (
        <div className="mt-3 space-y-3 rounded-xl border border-[#f1c0b9] bg-error-tint/40 p-4 lg:w-[26rem]">
          <p className="text-[0.9643rem] font-semibold text-error">영구 삭제하면 기사와 모든 수정 기록이 지워지며 되돌릴 수 없습니다. 사진 파일은 사진 보관함에 남습니다.</p>
          <div>
            <label htmlFor={`confirm-${id}`} className="label">확인을 위해 기사 주소 <code className="rounded bg-mat px-1">{slug}</code> 를 그대로 입력하세요</label>
            <input id={`confirm-${id}`} className="input" value={confirmSlug} onChange={(e) => setConfirmSlug(e.target.value)} autoComplete="off" />
          </div>
          <button type="button" className="btn btn-danger" disabled={pending || confirmSlug.trim() !== slug} onClick={() => start(async () => {
            try {
              const r = await deleteArticlePermanently(id, confirmSlug)
              setMsg(r.ok ? '영구 삭제했습니다.' : r.message)
              if (r.ok) router.refresh()
            } catch {
              setMsg(OFFLINE_ACTION)
            }
          })}>영구 삭제</button>
        </div>
      )}
      {msg && <p role="status" className="mt-1 text-[0.9286rem] font-semibold text-indigo lg:text-right">{msg}</p>}
    </div>
  )
}
