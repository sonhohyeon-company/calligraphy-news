import Link from 'next/link'
import { contestStatus, dday, type ScheduleEntry } from '@/lib/contest'
import { ARTICLE_TYPE_LABEL } from '@/lib/content/schema'
import { formatRange, kstDateString } from '@/lib/dates'
import { ContestBadge, DDayCount, ScheduleOrder, ScheduleTile } from './client-widgets'

// 공모전·전시 일정. 간단(홈·오른쪽 칸): 날짜 타일 + ‘D-7 · 마감’ + 행사명. 자세히(일정 화면): 남은 날 | 행사명 · 기간 · 상태·주최.
// 날짜 원문은 HTML 에 있고, 남은 날·상태·순서는 브라우저에서 오늘(한국 시간) 기준으로 다시 계산한다.
// 간단 목록은 끝난 일정을 빼고 limit 개만 보이며, 빌드 뒤 일정이 끝나면 다음 일정이 그 자리를 채운다.

export function ScheduleBoard({ entries, limit, id, headingLevel = 3, detailed = false, strip = false }: { entries: ScheduleEntry[]; limit?: number; id?: string; headingLevel?: 2 | 3; detailed?: boolean; /** 홈 1면: 가로 한 줄(PC 4단) */ strip?: boolean }) {
  const H = headingLevel === 2 ? 'h2' : 'h3'
  const items = entries.map((e) => {
    const d = dday(e.start, e.end, e.type)
    const node = detailed ? (
      <li data-contest-item className="row-link grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-x-4 py-4 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-x-6">
        <div className="border-r border-line pr-3 sm:pr-5">
          <DDayCount start={e.start} end={e.end} type={e.type} initial={d} />
        </div>
        <div className="min-w-0">
          <H className="text-[1.1875rem] font-bold leading-snug sm:text-[1.25rem]">
            <Link prefetch={false} href={`/articles/${e.slug}`} className="headline stretch">
              {e.name}
            </Link>
          </H>
          <p className="mt-1 text-[1.0625rem] text-muted sm:text-[1.125rem]">
            {e.type === 'contest' ? '접수' : '기간'} {formatRange(e.start, e.end)}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[1rem] text-muted">
            <ContestBadge start={e.start} end={e.end} type={e.type} initial={contestStatus(e.start, e.end)} />
            <span>{ARTICLE_TYPE_LABEL[e.type]}</span>
            {e.organizer && <span>{e.organizer}</span>}
            {e.venue && <span>{e.venue}</span>}
          </p>
        </div>
      </li>
    ) : (
      <li data-contest-item className={`row-link grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-x-4 py-4 ${strip ? 'border-t border-line first:border-t-0 sm:border-t-0 lg:py-1' : 'border-t border-line first:border-t-0'}`}>
        <ScheduleTile start={e.start} end={e.end} type={e.type} initial={d} />
        <H className="serif mt-1.5 self-start text-[1.125rem] leading-snug md:text-[1.1875rem]">
          <Link prefetch={false} href={`/articles/${e.slug}`} className="headline stretch">
            {e.name}
          </Link>
        </H>
      </li>
    )
    return { e, node }
  })
  return (
    <ul id={id} className={detailed ? 'rule-list' : strip ? 'col-rules col-rules-4 grid sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-12' : ''}>
      <ScheduleOrder day={kstDateString()} items={items} upcoming={!detailed} limit={limit} />
    </ul>
  )
}
