import Link from 'next/link'
import { getArticles, getSummaries } from '@/lib/content/load'
import { scheduleItems } from '@/lib/contest'
import { ScheduleBoard } from './ScheduleBoard'
import { WhenLabel } from './client-widgets'
import { Time } from './parts'

// 기사·목록 화면 오른쪽 칸(PC) / 본문 뒤(휴대전화): 다음에 읽을 것을 바로 고르게 한다
export function Rail({ excludeId, schedule = true }: { excludeId?: string; schedule?: boolean }) {
  const items = schedule ? scheduleItems(getArticles()).filter((x) => x.status !== 'closed').slice(0, 3) : []
  const latest = getSummaries().filter((a) => a.id !== excludeId).slice(0, 5)
  return (
    <aside aria-label="함께 볼 소식" className="space-y-12">
      {items.length > 0 && (
        <section aria-labelledby="rail-schedule">
          <div className="sec-head">
            <h2 id="rail-schedule" className="sec-title">다가오는 일정</h2>
            <Link prefetch={false} href="/contests" className="more" aria-label="공모전·전시 일정 전체 보기">전체 보기</Link>
          </div>
          <ScheduleBoard items={items} />
        </section>
      )}
      {latest.length > 0 && (
        <section aria-labelledby="rail-latest">
          <div className="sec-head mb-1">
            <h2 id="rail-latest" className="sec-title">최신 기사</h2>
            <Link prefetch={false} href="/articles" className="more" aria-label="최신 기사 전체 보기">전체 보기</Link>
          </div>
          <ol>
            {latest.map((a) => (
              <li key={a.id} className="row-link grid grid-cols-[3rem_minmax(0,1fr)] gap-x-3 border-t border-line py-3.5 first:border-t-0">
                <Time iso={a.publishedAt}>
                  <span className="block whitespace-nowrap pt-0.5 text-[0.875rem] font-medium tabular-nums text-accent"><WhenLabel iso={a.publishedAt} /></span>
                </Time>
                <h3 className="serif text-[1.0625rem] leading-[1.55]">
                  <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">{a.title}</Link>
                </h3>
              </li>
            ))}
          </ol>
        </section>
      )}
    </aside>
  )
}

/** 본문 칸 + 오른쪽 칸. 휴대전화에서는 오른쪽 칸이 본문 뒤로 */
export function WithRail({ children, excludeId, schedule = true }: { children: React.ReactNode; excludeId?: string; schedule?: boolean }) {
  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-x-16">
      <div className="min-w-0 [&>article]:max-w-none">{children}</div>
      <div className="mt-20 lg:mt-14">
        <Rail excludeId={excludeId} schedule={schedule} />
      </div>
    </div>
  )
}
