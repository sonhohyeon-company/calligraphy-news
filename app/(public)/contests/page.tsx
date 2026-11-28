import type { Metadata } from 'next'
import { ContestFilter } from '@/components/public/client-widgets'
import { PageTitle } from '@/components/public/parts'
import { WithRail } from '@/components/public/Rail'
import { ScheduleBoard } from '@/components/public/ScheduleBoard'
import { getArticles, getSite } from '@/lib/content/load'
import { scheduleEntries } from '@/lib/contest'
import { pageMetadata } from '@/lib/seo/metadata'

export function generateMetadata(): Metadata {
  return pageMetadata(getSite(), {
    title: '공모전·전시 일정',
    description: '캘리그라피·서예 공모전 접수 일정과 전시·행사 일정을 마감이 가까운 순서로 정리했습니다.',
    path: '/contests',
  })
}

export default function ContestsPage() {
  const items = scheduleEntries(getArticles())
  return (
    <WithRail schedule={false}>
      <PageTitle title="공모전·전시 일정" description="마감이 가까운 일정부터 보여 줍니다. 남은 날은 오늘(한국 시간) 기준이며, 마감된 일정도 기록으로 남겨 둡니다." />
      <ContestFilter targetId="schedule-list" undated={items.some((e) => !e.start && !e.end)} />
      {items.length === 0 ? (
        <p className="pt-6 text-[1.0625rem]">등록된 일정이 없습니다.</p>
      ) : (
        <div className="border-t border-line"><ScheduleBoard entries={items} id="schedule-list" headingLevel={2} detailed /></div>
      )}
      <p className="mt-8 text-[0.9375rem] text-muted">이 신문은 공모전 접수·결제를 대행하지 않습니다. 접수는 주최 기관의 공식 안내를 따라 주세요.</p>
    </WithRail>
  )
}
