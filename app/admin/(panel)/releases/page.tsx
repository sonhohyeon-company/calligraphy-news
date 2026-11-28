import Link from 'next/link'
import { requireEditorPage } from '@/lib/security/auth'
import { formatDateTime, olderThan } from '@/lib/dates'
import { SITE_URL } from '@/lib/env'
import { AdminTitle, JobBadge, Notice } from '@/components/admin/ui'
import { ReleaseActions, ReconcileButton, AutoRefresh } from '@/components/admin/ReleaseActions'

export const metadata = { title: '발행 기록' }

async function liveRelease() {
  const base = (process.env.PUBLISH_VERIFY_URL || SITE_URL).replace(/\/$/, '')
  try {
    const r = await fetch(`${base}/release.json?check=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    return r.ok ? ((await r.json()) as { releaseId: string; generatedAt: string; articles: unknown[] }) : null
  } catch {
    return null
  }
}

export default async function Releases() {
  const { supabase } = await requireEditorPage()
  const [{ data: jobs }, live] = await Promise.all([
    supabase.from('release_jobs').select('*, article:articles(slug, draft:article_revisions!articles_draft_fk(title))').order('created_at', { ascending: false }).limit(50),
    liveRelease(),
  ])
  const running = (jobs ?? []).some((j) => ['queued', 'building', 'deploying'].includes(j.status))
  const mode = process.env.PUBLISH_MODE
  return (
    <div>
      <AdminTitle title="발행 기록" description="기사나 신문사 정보를 독자 화면에 반영한 기록입니다. 실패한 것이 있으면 여기서 다시 시도합니다.">
        <ReconcileButton />
      </AdminTitle>
      {running && <AutoRefresh seconds={8} />}
      <dl className="card mb-5 grid grid-cols-1 md:grid-cols-2">
        <div className="px-5 py-4">
          <dt className="text-[0.9286rem] font-medium text-muted">지금 독자에게 보이는 배포</dt>
          {live ? (
            <dd className="mt-1 font-semibold">
              공개 기사 {live.articles.length}건 <span className="font-normal text-muted">· {formatDateTime(live.generatedAt)} · {live.releaseId}</span>
            </dd>
          ) : (
            <dd className="mt-1 text-muted">운영 주소에서 배포 정보를 확인하지 못했습니다 (도메인 연결 전이거나 아직 발행 전).</dd>
          )}
        </div>
        <div className="border-t border-line px-5 py-4 md:border-l md:border-t-0">
          <dt className="text-[0.9286rem] font-medium text-muted">발행 방식</dt>
          <dd className="mt-1 font-semibold">{mode === 'github' ? 'GitHub Actions 자동 발행' : mode === 'local' ? '로컬 개발용 발행 (운영 아님)' : <span className="text-error">설정 안 됨 — 기술 관리자에게 알리세요</span>}</dd>
        </div>
      </dl>
      {(jobs ?? []).length === 0 && <Notice>아직 발행 기록이 없습니다.</Notice>}
      {(jobs ?? []).length > 0 && (
        <div className="card overflow-hidden">
          <div aria-hidden="true" className="hidden grid-cols-[8.5rem_9.5rem_minmax(0,1fr)_9.5rem_7rem] gap-x-4 border-b border-line bg-[#fafbfc] px-5 py-2 text-[0.8571rem] font-semibold text-muted lg:grid">
            <span>결과</span>
            <span>한 일</span>
            <span>대상</span>
            <span>요청 시각</span>
            <span />
          </div>
          <ul className="rows">
            {(jobs ?? []).map((j) => {
              const art = j.article as { slug: string; draft: { title: string } | null } | null
              const label = j.kind === 'settings' ? '신문사 설정 반영' : j.target_visibility === 'public' ? '기사 발행' : j.target_visibility === 'trashed' ? '비공개 후 휴지통' : '발행 취소(비공개)'
              return (
                <li key={j.id} className="row-hover grid grid-cols-1 gap-x-4 gap-y-1 px-5 py-3 lg:grid-cols-[8.5rem_9.5rem_minmax(0,1fr)_9.5rem_7rem] lg:items-center">
                  <span><JobBadge status={j.status} /></span>
                  <span className="text-[0.9643rem] font-semibold">{label}</span>
                  <span className="min-w-0 text-[0.9643rem]">
                    {art ? <Link href={`/admin/articles/${j.article_id}/edit`} className="block truncate hover:underline hover:underline-offset-4">{art.draft?.title || art.slug}</Link> : <span className="text-muted">신문 이름·등록 정보·1면 등</span>}
                    {j.error_summary && <span className="mt-0.5 block font-semibold text-error">{j.error_summary}</span>}
                  </span>
                  <span className="text-[0.8571rem] text-muted" title={j.release_id ?? undefined}>
                    {formatDateTime(j.created_at)}
                    {j.attempts > 1 && ` · ${j.attempts}번째 시도`}
                  </span>
                  <ReleaseActions id={j.id} status={j.status} stale={['building', 'deploying'].includes(j.status) && olderThan(j.updated_at, 30 * 60_000)} slug={art?.slug} target={j.target_visibility} />
                </li>
              )
            })}
          </ul>
        </div>
      )}
      <p className="mt-3 px-1 text-[0.9286rem] text-muted">‘발행 완료’는 실제 운영 주소에서 새 배포가 확인된 뒤에만 표시됩니다. 실패해도 이전에 공개된 기사는 그대로 유지됩니다.</p>
    </div>
  )
}
