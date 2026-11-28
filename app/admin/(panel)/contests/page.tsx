import Link from 'next/link'
import { requireEditorPage } from '@/lib/security/auth'
import { dday, statusLabel, contestStatus } from '@/lib/contest'
import { formatPlainDate, kstDateString } from '@/lib/dates'
import type { RevisionRow } from '@/lib/admin/revision'
import { allRows, inChunks } from '@/lib/admin/batch'
import { AdminTitle } from '@/components/admin/ui'

export const metadata = { title: '공모전·전시 일정' }

// 월 달력: 공모전·전시 기사에 적은 날짜를 막대로 그린다. 막대를 누르면 그 기사 편집으로 간다.
// 날짜는 'YYYY-MM-DD' 를 UTC 자정 기준 ‘날 번호’로 바꿔 계산한다 (시간대 영향 없음)
const DAY = 86400000
const num = (ymd: string) => Date.parse(`${ymd}T00:00:00Z`) / DAY
const ymd = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const wd = (n: number) => new Date(n * DAY).getUTCDay()
const WEEK = ['일', '월', '화', '수', '목', '금', '토']
const dayTone = (i: number) => (i === 0 ? 'text-[#c62828]' : i === 6 ? 'text-[#1f5fbf]' : '')
const KIND = {
  contest: { label: '공모전 접수', bar: 'bg-[#dfe5f6] text-[#1d2847] hover:bg-[#cfd8f1] max-md:bg-[#3d55a8]', dot: 'bg-[#3d55a8]' },
  exhibition: { label: '전시·행사', bar: 'bg-[#f7e2db] text-[#7d2616] hover:bg-[#f1d2c8] max-md:bg-[#b03621]', dot: 'bg-[#b03621]' },
} as const

type Ev = { id: string; name: string; type: 'contest' | 'exhibition'; s: number; e: number; start: string; end: string; draft: boolean; place: string }

const Chevron = ({ left }: { left?: boolean }) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={left ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
  </svg>
)

export default async function AdminContests({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const { supabase } = await requireEditorPage()
  const today = kstDateString()
  const m = (await searchParams).m
  const month = m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m) ? m : today.slice(0, 7)
  const [y, mo] = month.split('-').map(Number) as [number, number]
  const shift = (d: number) => ymd(Date.UTC(y, mo - 1 + d, 1) / DAY).slice(0, 7)

  const arts = await allRows((from, to) => supabase.from('admin_articles').select('id, visibility, draft_revision_id').in('article_type', ['contest', 'exhibition']).neq('visibility', 'trashed').order('id').range(from, to))
  const revs = await inChunks(arts.map((a) => a.draft_revision_id), (ids) => supabase.from('article_revisions').select('id, title, article_type, event').in('id', ids))
  const revById = new Map(revs.map((r) => [r.id as string, r as Pick<RevisionRow, 'title' | 'article_type' | 'event'>]))
  const all = arts.flatMap((a) => {
    const r = revById.get(a.draft_revision_id)
    if (!r) return []
    const ev = r.event
    const start = ev?.startDate || ev?.endDate || ''
    const end = ev?.endDate || ev?.startDate || ''
    const [s, e] = start ? [num(start), num(end)].sort((p, q) => p - q) as [number, number] : [NaN, NaN]
    return [{ id: a.id, name: ev?.name || r.title || '(제목 없음)', type: r.article_type === 'contest' ? 'contest' : 'exhibition', s, e, start: ev?.startDate ?? '', end: ev?.endDate ?? '', draft: a.visibility === 'draft', place: ev?.venue || ev?.organizer || '' } as Ev]
  })
  const dated = all.filter((x) => !isNaN(x.s)).sort((p, q) => p.s - q.s || q.e - p.e)
  const undated = all.filter((x) => isNaN(x.s))

  // 달력 칸: 그 달 1일이 든 주의 일요일 ~ 말일이 든 주의 토요일
  const first = num(`${month}-01`)
  const last = num(`${shift(1)}-01`) - 1
  const gridStart = first - wd(first)
  const weeks = Array.from({ length: (last + (6 - wd(last)) - gridStart + 1) / 7 }, (_, w) => gridStart + w * 7)
  const inMonth = dated.filter((x) => x.s <= last && x.e >= first)
  const next = dated.find((x) => x.s > last)
  const todayN = num(today)
  const edit = (id: string) => `/admin/articles/${id}/edit`

  return (
    <div>
      <AdminTitle title="공모전·전시 일정" description="공모전·전시 기사에 적은 날짜가 달력에 막대로 나옵니다. 막대나 일정 목록을 누르면 그 기사를 고칠 수 있습니다.">
        <Link href="/admin/articles/new" className="btn btn-primary">+ 일정 기사 쓰기</Link>
      </AdminTitle>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="cal-title" className="card overflow-hidden p-0">
          {/* 머리: 달 이름 · 이전/오늘/다음 · 색 설명 */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line px-4 py-3 md:px-5">
            <div className="flex items-center gap-1">
              <Link href={`/admin/contests?m=${shift(-1)}`} className="grid size-9 place-items-center rounded-lg hover:bg-mat" aria-label="이전 달">
                <Chevron left />
              </Link>
              <h2 id="cal-title" className="min-w-[8.5rem] text-center text-[1.375rem] font-bold tabular-nums tracking-tight">
                {y}년 {mo}월
              </h2>
              <Link href={`/admin/contests?m=${shift(1)}`} className="grid size-9 place-items-center rounded-lg hover:bg-mat" aria-label="다음 달">
                <Chevron />
              </Link>
            </div>
            {month !== today.slice(0, 7) && (
              <Link href="/admin/contests" className="btn btn-sm">
                이번 달
              </Link>
            )}
            <ul className="ml-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] text-muted">
              {Object.values(KIND).map((k) => (
                <li key={k.label} className="flex items-center gap-1.5">
                  <span className={`h-2.5 w-5 rounded-sm ${k.dot}`} />
                  {k.label}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span className="h-2.5 w-5 rounded-sm border border-dashed border-muted" />
                초안 (아직 비공개)
              </li>
            </ul>
          </div>

          {/* 요일 */}
          <div className="grid grid-cols-7 border-b border-line bg-[#fafbfc] text-center text-[0.8125rem] font-semibold">
            {WEEK.map((d, i) => (
              <div key={d} className={`py-2 ${dayTone(i) || 'text-muted'}`}>
                {d}
              </div>
            ))}
          </div>

          {/* 주마다: 바탕 칸 → 날짜 → 일정 막대(겹치면 줄을 나눔) */}
          {weeks.map((ws) => {
            const we = ws + 6
            const lanes: number[] = []
            const segs = dated
              .filter((x) => x.s <= we && x.e >= ws)
              .map((x) => {
                const c = Math.max(x.s, ws) - ws
                const end = Math.min(x.e, we) - ws
                let lane = lanes.findIndex((l) => l < c)
                if (lane < 0) lane = lanes.push(-1) - 1
                lanes[lane] = end
                return { x, c, span: end - c + 1, lane, l: x.s < ws, r: x.e > we }
              })
            return (
              <div key={ws} className="grid min-h-[4.25rem] grid-cols-7 md:min-h-[7.25rem] border-b border-line last:border-b-0" style={{ gridTemplateRows: `2.25rem repeat(${lanes.length}, auto) 1fr` }}>
                {Array.from({ length: 7 }, (_, i) => {
                  const n = ws + i
                  const out = n < first || n > last
                  return (
                    <div key={n} style={{ gridColumn: i + 1, gridRow: '1 / -1' }} className={`border-l border-line first:border-l-0 ${out ? 'bg-[#fafbfc]' : ''} ${n === todayN ? 'bg-[#f3f5fb]' : ''}`}>
                      <div className={`flex justify-end px-2 pt-1.5 text-[0.875rem] font-semibold tabular-nums ${out ? 'opacity-35' : ''} ${dayTone(i)}`}>
                        <span className={n === todayN ? 'grid size-7 place-items-center rounded-full bg-indigo text-white' : 'grid size-7 place-items-center'}>
                          {n === todayN && <span className="sr-only">오늘 </span>}
                          {+ymd(n).slice(8)}
                        </span>
                      </div>
                    </div>
                  )
                })}
                {segs.map(({ x, c, span, lane, l, r }) => (
                  <Link
                    key={x.id}
                    href={edit(x.id)}
                    title={`${x.name} (${x.start ? formatPlainDate(x.start) : '?'} ~ ${x.end ? formatPlainDate(x.end) : '?'})`}
                    style={{ gridColumn: `${c + 1} / span ${span}`, gridRow: lane + 2 }}
                    className={`relative z-[1] mb-1 flex h-1.5 min-w-0 items-center gap-1 rounded-[5px] md:h-6 md:px-2 ${KIND[x.type].bar} ${contestStatus(x.start, x.end) === 'closed' ? 'opacity-55' : ''} ${x.draft ? 'outline-1 -outline-offset-1 outline-dashed outline-current' : ''} ${l ? 'rounded-l-none' : 'ml-1'} ${r ? 'rounded-r-none' : 'mr-1'}`}
                  >
                    <span className="truncate text-[0.8125rem] font-semibold max-md:sr-only">
                      {l && '… '}
                      {x.draft && '[초안] '}
                      {x.name}
                    </span>
                    {x.type === 'contest' && !r && x.end && <span className="ml-auto shrink-0 rounded bg-white/70 px-1 text-[0.6875rem] font-bold max-md:hidden">마감</span>}
                  </Link>
                ))}
              </div>
            )
          })}
        </section>

        {/* 이 달 일정 목록 (휴대폰에서는 이 목록이 주 화면) */}
        <aside aria-labelledby="agenda-title" className="card p-4 md:p-5">
          <h2 id="agenda-title" className="card-title">
            {mo}월 일정 <span className="text-muted">{inMonth.length}건</span>
          </h2>
          {inMonth.length === 0 ? (
            <div className="mt-3 rounded-lg bg-mat p-4 text-[0.9375rem]">
              <p>이 달에는 일정이 없습니다.</p>
              {next && (
                <Link href={`/admin/contests?m=${ymd(next.s).slice(0, 7)}`} className="more mt-2">
                  다음 일정이 있는 {+ymd(next.s).slice(5, 7)}월로 가기
                </Link>
              )}
            </div>
          ) : (
            <ul className="mt-2">
              {inMonth.map((x) => {
                const d = dday(x.start, x.end, x.type)
                const st = contestStatus(x.start, x.end)
                return (
                  <li key={x.id} className="border-b border-line py-3 last:border-b-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[0.8125rem]">
                      <span className={`size-2 rounded-full ${KIND[x.type].dot}`} />
                      <span className="font-semibold text-muted">{KIND[x.type].label}</span>
                      <span className={`badge ${st === 'open' ? 'badge-open' : st === 'upcoming' ? 'badge-upcoming' : 'badge-closed'}`}>{statusLabel(st, x.type)}</span>
                      {x.draft && <span className="badge badge-closed">초안</span>}
                      {d.count && <span className="ml-auto font-bold tabular-nums text-indigo">{d.count}</span>}
                    </div>
                    <Link href={edit(x.id)} className="mt-1 block font-bold leading-snug underline-offset-4 hover:underline">
                      {x.name}
                    </Link>
                    <p className="mt-0.5 text-[0.875rem] text-muted">
                      {x.start ? formatPlainDate(x.start) : '시작일 미정'}
                      {x.end && x.end !== x.start && ` ~ ${formatPlainDate(x.end)}`}
                      {x.place && <span className="block truncate">{x.place}</span>}
                    </p>
                  </li>
                )
              })}
            </ul>
          )}

          {undated.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <h3 className="text-[0.9375rem] font-bold">날짜를 아직 안 적은 일정</h3>
              <p className="text-[0.8125rem] text-muted">기사를 열어 시작일·종료일을 적으면 달력에 나옵니다.</p>
              <ul className="mt-1">
                {undated.map((x) => (
                  <li key={x.id}>
                    <Link href={edit(x.id)} className="more mt-1.5">
                      {x.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}
