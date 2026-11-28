import type { ArticleType, PublicArticle } from './content/schema'
import { kstDateString } from './dates'

export type ContestStatus = 'upcoming' | 'open' | 'closed' | 'unknown'

/**
 * 날짜 문자열(YYYY-MM-DD, 한국 날짜) 비교로 상태 계산. 시작일·종료일 당일은 진행 중.
 * 종료일이 없으면 시작일 하루 일정으로 본다 (편집국 일정 달력과 같은 기준).
 */
export function contestStatus(startDate: string, endDate: string, today: string = kstDateString()): ContestStatus {
  if (!startDate && !endDate) return 'unknown'
  if (startDate && today < startDate) return 'upcoming'
  if (today > (endDate || startDate)) return 'closed'
  return 'open'
}

const LABELS: Record<'contest' | 'event', Record<ContestStatus, string>> = {
  contest: { upcoming: '접수 예정', open: '접수 중', closed: '접수 종료', unknown: '일정 미정' },
  event: { upcoming: '개막 예정', open: '전시 중', closed: '전시 종료', unknown: '일정 미정' },
}

export function statusLabel(status: ContestStatus, type: ArticleType): string {
  return LABELS[type === 'contest' ? 'contest' : 'event'][status]
}

/** 일정 타일에 보이는 날짜: 접수·개막 전(전시는 개막 당일까지)은 시작일, 그 뒤로는 마감·종료일 */
export function shownDate(startDate: string, endDate: string, type: ArticleType, today: string = kstDateString()): string {
  const opening = contestStatus(startDate, endDate, today) === 'upcoming' || (type !== 'contest' && startDate === today)
  return opening ? startDate || endDate : endDate || startDate
}

/** 일정 목록 한 줄 (브라우저로 넘기는 가벼운 꼴) */
export type ScheduleEntry = { id: string; slug: string; type: 'contest' | 'exhibition'; name: string; start: string; end: string; organizer: string; venue: string }

/** 공모전·전시 기사 → 일정. upcoming: 오늘 기준 끝나지 않았고 날짜가 있는 일정만 (홈·오른쪽 칸) */
export function scheduleEntries(articles: PublicArticle[], { upcoming = false, today = kstDateString() } = {}): ScheduleEntry[] {
  return articles.flatMap((a) => {
    const e = a.event
    if (!e || (a.type !== 'contest' && a.type !== 'exhibition')) return []
    const st = contestStatus(e.startDate, e.endDate, today)
    if (upcoming && (st === 'closed' || st === 'unknown')) return []
    return [{ id: a.id, slug: a.slug, type: a.type, name: e.name || a.title, start: e.startDate, end: e.endDate, organizer: e.organizer, venue: e.venue }]
  })
}

const STATUS_ORDER: Record<ContestStatus, number> = { open: 0, upcoming: 1, unknown: 2, closed: 3 }

/** 오늘 기준 정렬: 진행 중 → 예정 → 미정 → 종료. 같은 상태끼리는 화면에 보이는 날짜가 가까운 순(종료는 최근 종료 먼저) */
export function scheduleList(entries: ScheduleEntry[], today: string = kstDateString(), { upcoming = false, limit }: { upcoming?: boolean; limit?: number } = {}) {
  return entries
    .map((e) => ({ e, status: contestStatus(e.start, e.end, today), date: shownDate(e.start, e.end, e.type, today) }))
    .filter((x) => !upcoming || (x.status !== 'closed' && x.status !== 'unknown'))
    .sort((x, y) => STATUS_ORDER[x.status] - STATUS_ORDER[y.status] || (x.status === 'closed' ? y.date.localeCompare(x.date) : x.date.localeCompare(y.date)))
    .slice(0, limit)
}

export type DDay = { status: ContestStatus; count: string | null; label: string }

const daysBetween = (from: string, to: string) =>
  Math.round((Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) - Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) / 86400000)
// 한국어 날짜 꼴 ‘12월 7일’
const md = (ymd: string) => `${+ymd.slice(5, 7)}월 ${+ymd.slice(8, 10)}일`

/**
 * 남은 날 (한국 날짜 기준). 기준일: 공모전은 접수 전이면 접수 시작일·그 뒤로는 마감일, 전시·행사는 개막일.
 * 공모전 — D-3 · 12월 1일 접수 시작 / D-7 · 12월 4일 마감 / 오늘 마감 / 접수 종료
 * 전시   — D-14 · 12월 11일 개막 / 오늘 개막 / 전시 중 · 12월 25일까지 / 전시 종료
 */
export function dday(startDate: string, endDate: string, type: ArticleType, today: string = kstDateString()): DDay {
  const status = contestStatus(startDate, endDate, today)
  if (status === 'unknown') return { status, count: null, label: '일정 미정' }
  if (type === 'contest') {
    if (status === 'closed') return { status, count: null, label: '접수 종료' }
    if (status === 'upcoming') return { status, count: `D-${daysBetween(today, startDate)}`, label: `${md(startDate)} 접수 시작` }
    if (!endDate) return { status, count: null, label: '접수 중' }
    const n = daysBetween(today, endDate)
    return n === 0 ? { status, count: null, label: '오늘 마감' } : { status, count: `D-${n}`, label: `${md(endDate)} 마감` }
  }
  if (status === 'closed') return { status, count: null, label: '전시 종료' }
  if (status === 'upcoming') {
    const n = daysBetween(today, startDate)
    return { status, count: `D-${n}`, label: `${md(startDate)} 개막` }
  }
  if (startDate === today) return { status, count: null, label: '오늘 개막' }
  return { status, count: null, label: endDate ? `전시 중 · ${md(endDate)}까지` : '전시 중' }
}
