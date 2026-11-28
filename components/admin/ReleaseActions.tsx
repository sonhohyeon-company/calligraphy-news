'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { requestSettingsRelease, retryRelease, runReconcile } from '@/app/admin/actions'
import { OFFLINE_ACTION } from '@/lib/admin/errors'

export function ReleaseActions({ id, status, stale, slug, target }: { id: string; status: string; stale: boolean; slug?: string; target?: string | null }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState('')
  return (
    <div className="flex flex-wrap items-center gap-2 lg:justify-end">
      {(status === 'failed' || stale || status === 'queued') && (
        <button type="button" className="btn btn-sm btn-primary" disabled={pending} onClick={() => start(async () => {
          try {
            const r = await retryRelease(id)
            setMsg(r.ok ? (r.triggered ? '다시 시도를 시작했습니다.' : r.triggerMessage) : r.message)
            router.refresh()
          } catch {
            setMsg(OFFLINE_ACTION)
          }
        })}>{status === 'queued' ? '작업 다시 시작' : '다시 시도'}</button>
      )}
      {status === 'verified' && slug && target === 'public' && <a href={`/articles/${slug}`} target="_blank" rel="noopener" className="more min-h-0 whitespace-nowrap">기사 열기<span className="sr-only"> (새 창)</span></a>}
      {msg && <span role="status" className="text-[0.9286rem] font-semibold text-indigo">{msg}</span>}
    </div>
  )
}

export function ReconcileButton() {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState('')
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn btn-sm" disabled={pending} onClick={() => start(async () => {
        try {
          const r = await runReconcile()
          setMsg(r.ok ? '배포 상태 다시 확인을 시작했습니다. 잠시 후 새로 고침하세요.' : r.message)
        } catch {
          setMsg(OFFLINE_ACTION)
        }
      })}>배포 상태 다시 확인</button>
      {msg && <span role="status" className="text-[0.9286rem] text-muted">{msg}</span>}
    </span>
  )
}

/** 진행 중인 작업이 있을 때만 이 화면을 주기적으로 새로 고친다 */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000)
    return () => clearInterval(t)
  }, [router, seconds])
  return <p className="mb-4 rounded-xl border border-[#efd9a8] bg-warn-tint px-4 py-2.5 font-semibold text-warn" role="status">진행 중인 작업이 있어 {seconds}초마다 자동으로 새로 고칩니다.</p>
}

/** 분야·기자처럼 저장 단추가 여럿인 화면: 다 고친 뒤 한 번에 독자 화면에 반영 */
export function PublishSettingsButton({ label }: { label: string }) {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  return (
    <div className="sticky bottom-4 z-10 mt-6 rounded-xl border border-line bg-white/95 px-4 py-3 shadow-[0_12px_32px_-14px_rgb(17_20_28/0.3)] backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[0.9643rem] text-muted">줄마다 ‘저장’한 뒤, 다 고쳤으면 독자 화면에 한 번에 반영하세요.</p>
        <button type="button" className="btn btn-primary" disabled={pending} onClick={() => start(async () => {
          try {
            const r = await requestSettingsRelease(crypto.randomUUID())
            setMsg(!r.ok ? { ok: false, text: `독자 화면에 반영하지 못했습니다. ${r.message}` } : r.triggered ? { ok: true, text: '반영을 시작했습니다. 몇 분 뒤 독자 화면에서 확인하세요.' } : { ok: false, text: `독자 화면에 반영하지 못했습니다. ${r.triggerMessage}` })
          } catch {
            setMsg({ ok: false, text: OFFLINE_ACTION })
          }
        })}>{pending ? '반영하는 중…' : label}</button>
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-1 text-[0.9643rem] font-semibold ${msg.ok ? 'text-indigo' : 'text-error'}`}>{msg.text}</p>}
    </div>
  )
}
