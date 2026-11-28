import Link from 'next/link'
import { requireEditorPage } from '@/lib/security/auth'
import { formatDateTime, formatDateWithWeekday, formatPlainDate, kstDateString, kstWeekStart } from '@/lib/dates'
import { dday } from '@/lib/contest'
import { LEGAL_MIN_RATIO, weeklyReport } from '@/lib/publishing/weekly'
import { Icon } from '@/components/admin/Icon'
import { FrontPageEditor } from '@/components/admin/FrontPageEditor'
import { loadHomeChoices } from '@/lib/admin/home'
import { allRows, inChunks } from '@/lib/admin/batch'

// 편집국 첫 화면: 알림 → 숫자 → 최근 발행한 기사·다가오는 일정 → 신문 1면(눌러서 바로 바꾸기)

export default async function Dashboard() {
  const { supabase, editor } = await requireEditorPage()
  const now = new Date()
  // 공모전·전시 기사(내린 기사 제외)의 초안 일정
  const loadEvents = async () => {
    const arts = await allRows((from, to) => supabase.from('admin_articles').select('id, draft_revision_id').in('article_type', ['contest', 'exhibition']).not('visibility', 'in', '(withdrawn,trashed)').order('id').range(from, to))
    const revs = await inChunks(arts.map((a) => a.draft_revision_id), (ids) => supabase.from('article_revisions').select('id, title, article_type, event').in('id', ids))
    return { arts, revs }
  }
  // 모두 한꺼번에 묻는다. 전체 기사를 훑지 않고 숫자·이번 주·최근 6건만 따로 가져온다 (마지막 발행 상태는 최근 6건만 계산)
  const [home, publishedRes, weekRes, recentRes, jobsRes, events] = await Promise.all([
    loadHomeChoices(supabase),
    supabase.from('admin_articles').select('id', { count: 'exact', head: true }).eq('visibility', 'public'),
    supabase
      .from('admin_articles')
      .select('id, title, visibility, first_published_at, published_title, published_is_original, published_original_basis')
      .neq('visibility', 'trashed')
      .gte('first_published_at', kstWeekStart(now).toISOString()),
    supabase.from('admin_articles').select('id, title, first_published_at, last_job_status').eq('visibility', 'public').not('first_published_at', 'is', null).order('first_published_at', { ascending: false }).limit(6),
    supabase.from('release_jobs').select('id, status').order('created_at', { ascending: false }).limit(50),
    loadEvents(),
  ])
  const queryError = publishedRes.error ?? weekRes.error ?? recentRes.error
  if (queryError) throw queryError
  const jobs = jobsRes.data ?? []
  const published = publishedRes.count ?? 0
  const failed = jobs.filter((j) => j.status === 'failed')
  const running = jobs.filter((j) => ['queued', 'building', 'deploying'].includes(j.status))
  const weeks = weeklyReport(
    (weekRes.data ?? []).map((a) => ({
      id: a.id,
      title: a.published_title ?? a.title,
      firstPublishedAt: a.first_published_at,
      visibility: a.visibility,
      isOriginal: a.published_is_original,
      originalBasis: a.published_original_basis,
    })),
    1,
    now,
  )
  const thisWeek = weeks[0]!

  // 손볼 일이 있을 때만 알림을 띄운다
  const notices: { tone: 'error' | 'warn'; text: string; href: string; action: string }[] = []
  if (failed.length) notices.push({ tone: 'error', text: `발행 실패 ${failed.length}건 — 기존 공개 기사는 그대로입니다.`, href: '/admin/releases', action: '확인하기' })
  if (running.length) notices.push({ tone: 'warn', text: `발행 중 ${running.length}건`, href: '/admin/releases', action: '진행 상황' })
  if (thisWeek.ratio !== null && thisWeek.ratio < LEGAL_MIN_RATIO) notices.push({ tone: 'error', text: `이번 주 자체 기사 비율 ${Math.round(thisWeek.ratio * 100)}% — 기준 30%보다 낮습니다.`, href: '/admin/articles', action: '기사 보기' })
  // 최근 발행한 기사: 눌러서 바로 고친다
  const recent = recentRes.data ?? []

  // 다가오는 공모전·전시 (오늘 이후 끝나는 것, 마감·개막이 가까운 순)
  const articleByRev = new Map(events.arts.map((a) => [a.draft_revision_id as string, a.id as string]))
  const today = kstDateString()
  const upcoming = events.revs
    .map((r) => ({ r, articleId: articleByRev.get(r.id)!, e: r.event as { name?: string; startDate?: string; endDate?: string } | null }))
    .filter((x) => x.e && (x.e.endDate || x.e.startDate || '') >= today)
    .map((x) => ({ ...x, key: x.r.article_type === 'contest' ? x.e!.endDate || x.e!.startDate! : (x.e!.startDate || '') > today ? x.e!.startDate! : x.e!.endDate || x.e!.startDate! }))
    .sort((p, q) => p.key.localeCompare(q.key))
    .slice(0, 5)

  const stats: { k: string; v: string; href: string; bad?: boolean; note?: string }[] = [
    { k: '공개 기사', v: `${published}`, href: '/admin/articles?visibility=public' },
    { k: '이번 주 발행', v: `${thisWeek.newCount}`, href: '/admin/articles?visibility=public' },
    { k: '자체 기사 비율', v: thisWeek.ratio === null ? '—' : `${Math.round(thisWeek.ratio * 100)}%`, href: '/admin/articles', bad: thisWeek.ratio !== null && thisWeek.ratio < LEGAL_MIN_RATIO, note: '이번 주 · 기준 30%' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="page-title">편집국 첫 화면</h1>
          <p className="mt-1.5 text-[1rem] text-muted">
            {formatDateWithWeekday(today)} · {editor.displayName}님, 안녕하세요.
          </p>
        </div>
        <Link href="/admin/articles/new" className="btn btn-seal lg:hidden">
          <Icon name="pen" />
          새 기사 쓰기
        </Link>
      </div>

      {notices.length > 0 && (
        <section aria-label="확인할 일" className="space-y-2">
          {notices.map((n, i) => (
            <div key={i} className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-1 rounded-xl border px-4 py-1.5 ${n.tone === 'error' ? 'border-[#f1c0b9] bg-error-tint text-error' : 'border-[#efd9a8] bg-warn-tint text-warn'}`}>
              <p className="py-2 font-semibold">{n.text}</p>
              <Link href={n.href} className="more text-inherit hover:text-inherit">{n.action}</Link>
            </div>
          ))}
        </section>
      )}

      {/* 이번 주 숫자: 한 판에 네 칸, 칸을 누르면 그 기사 목록으로 */}
      <dl aria-label="숫자로 보는 편집국" className="card grid grid-cols-1 overflow-hidden sm:grid-cols-3">
        {stats.map((x, i) => (
          <div key={x.k} className={`row-link px-5 py-4 hover:bg-[#fafbfc] ${i ? 'border-t border-line sm:border-l sm:border-t-0' : ''}`}>
            <dt className="text-[0.9286rem] font-medium text-muted">
              <Link href={x.href} className="stretch">{x.k}</Link>
            </dt>
            <dd className={`mt-1 flex items-baseline gap-1.5 whitespace-nowrap ${x.bad ? 'text-error' : ''}`}>
              <span className="font-serif text-[2rem] font-bold leading-none tabular-nums tracking-tight">{x.v}</span>
              {!x.v.endsWith('%') && x.v !== '—' && <span className="text-[0.9286rem] text-muted">건</span>}
            </dd>
            {x.note && <dd className="mt-1 text-[0.8571rem] text-muted">{x.note}</dd>}
          </div>
        ))}
      </dl>

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-5">
          <section aria-labelledby="recent" className="card overflow-hidden">
            <div className="panel-head">
              <h2 id="recent" className="card-title">최근 발행한 기사</h2>
              <Link href="/admin/articles" className="more min-h-0">기사 목록</Link>
            </div>
            <ul className="rows">
              {recent.map((a) => (
                <li key={a.id} className="row-link row-hover flex items-center gap-4 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/admin/articles/${a.id}/edit`} className="stretch block truncate font-semibold">{a.title || '(제목 없음)'}</Link>
                    <p className="mt-0.5 text-[0.9286rem] text-muted">
                      발행 {formatDateTime(a.first_published_at!)}
                      {a.last_job_status === 'failed' && <span className="badge badge-seal ml-2">발행 실패</span>}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1 text-[0.9286rem] font-semibold text-indigo" aria-hidden="true">
                    고치기
                    <span className="chev text-indigo" />
                  </span>
                </li>
              ))}
              {recent.length === 0 && <li className="px-5 py-6 text-muted">아직 발행한 기사가 없습니다. 왼쪽 ‘새 기사 쓰기’로 시작하세요.</li>}
            </ul>
          </section>

          <section aria-labelledby="upcoming" className="card overflow-hidden">
            <div className="panel-head">
              <h2 id="upcoming" className="card-title">다가오는 공모전·전시</h2>
              <Link href="/admin/contests" className="more min-h-0">달력 보기</Link>
            </div>
            <ul className="rows">
              {upcoming.map(({ r, articleId, e }) => {
                const d = dday(e!.startDate ?? '', e!.endDate ?? '', r.article_type)
                return (
                  <li key={r.id} className="row-link row-hover grid grid-cols-[4.75rem_minmax(0,1fr)] items-center gap-4 px-5 py-3">
                    <span className={`badge justify-center tabular-nums ${d.status === 'open' ? 'badge-open' : 'badge-upcoming'}`}>{d.count ?? (d.status === 'open' ? (r.article_type === 'contest' ? '접수 중' : '전시 중') : d.label)}</span>
                    <div className="min-w-0">
                      <Link href={`/admin/articles/${articleId}/edit`} className="stretch block truncate font-semibold">{e!.name || r.title}</Link>
                      <p className="text-[0.9286rem] text-muted">
                        {r.article_type === 'contest' ? '공모전' : '전시·행사'} · {e!.startDate ? formatPlainDate(e!.startDate) : '시작일 미정'}
                        {e!.endDate && e!.endDate !== e!.startDate ? ` ~ ${formatPlainDate(e!.endDate)}` : ''}
                      </p>
                    </div>
                  </li>
                )
              })}
              {upcoming.length === 0 && <li className="px-5 py-6 text-muted">다가오는 일정이 없습니다.</li>}
            </ul>
          </section>
        </div>

        {home.list.length > 0 && <FrontPageEditor list={home.list} media={home.media} initial={home.initial} canEdit={editor.role === 'admin'} />}
      </div>
    </div>
  )
}
