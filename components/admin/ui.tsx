// 관리자 공통 표시 요소 (서버·클라이언트 양쪽에서 사용 가능)

const VIS: Record<string, { text: string; cls: string }> = {
  draft: { text: '발행 전', cls: 'badge-closed' },
  public: { text: '공개 중', cls: 'badge-open' },
  withdrawn: { text: '비공개(발행 취소)', cls: 'badge-upcoming' },
  trashed: { text: '휴지통', cls: 'badge-seal' },
}

export const JOB_TEXT: Record<string, string> = {
  queued: '발행 대기',
  building: '발행 준비 중',
  deploying: '독자 화면 반영 확인 중',
  verified: '발행 완료',
  failed: '발행 실패',
  superseded: '최신 요청으로 대체됨',
}

export function VisibilityBadge({ visibility, job }: { visibility: string; job?: string | null }) {
  const v = VIS[visibility] ?? { text: visibility, cls: 'badge-closed' }
  const running = job && ['queued', 'building', 'deploying'].includes(job)
  return (
    <span className="inline-flex flex-wrap gap-1">
      <span className={`badge badge-dot ${v.cls}`}>{v.text}</span>
      {running && <span className="badge badge-upcoming">{JOB_TEXT[job]}</span>}
      {job === 'failed' && <span className="badge badge-seal">발행 실패</span>}
    </span>
  )
}

export function JobBadge({ status }: { status: string }) {
  const cls = status === 'verified' ? 'badge-open' : status === 'failed' ? 'badge-seal' : status === 'superseded' ? 'badge-closed' : 'badge-upcoming'
  return <span className={`badge ${cls}`}>{JOB_TEXT[status] ?? status}</span>
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: React.ReactNode }) {
  const cls = {
    info: 'border-line bg-white text-ink',
    ok: 'border-[#cdd4e6] bg-indigo-tint text-indigo-dark',
    warn: 'border-[#efd9a8] bg-warn-tint text-warn',
    error: 'border-[#f1c0b9] bg-error-tint text-error',
  }[tone]
  return <div className={`rounded-xl border px-4 py-3 text-[1rem] font-semibold leading-relaxed ${cls}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
}

/** 화면 제목(명조) + 이 화면에서 하는 일 한 줄 + 오른쪽 주동작 */
export function AdminTitle({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="page-title">{title}</h1>
        {description && <p className="mt-1.5 max-w-[46rem] text-[1rem] leading-relaxed text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}
