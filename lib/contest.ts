import type { ArticleType, PublicArticle } from './content/schema'
import { kstDateString } from './dates'

export type ContestStatus = 'upcoming' | 'open' | 'closed' | 'unknown'

/** 날짜 문자열(YYYY-MM-DD, 한국 날짜) 비교로 상태 계산. 시작일·종료일 당일은 진행 중. */
export function contestStatus(startDate: string, endDate: string, today: string = kstDateString()): ContestStatus {
  if (!startDate && !endDate) return 'unknown'
  if (startDate && today < startDate) return 'upcoming'
  if (endDate && today > endDate) return 'closed'
  return 'open'
}

const LABELS: Record<'contest' | 'event', Record<ContestStatus, string>> = {
  contest: { upcoming: '접수 예정', open: '접수 중', closed: '접수 종료', unknown: '일정 미정' },
  event: { upcoming: '개막 예정', open: '전시 중', closed: '전시 종료', unknown: '일정 미정' },
}

export function statusLabel(status: ContestStatus, type: ArticleType): string {
  return LABELS[type === 'contest' ? 'contest' : 'event'][status]
}

const STATUS_ORDER: Record<ContestStatus, number> = { open: 0, upcoming: 1, unknown: 2, closed: 3 }

/** 일정 목록 정렬: 진행 중 → 예정 → 미정 → 종료(최근 종료 먼저) */
export function scheduleItems(articles: PublicArticle[], limit?: number) {
  return articles
    .filter((a) => a.event && (a.type === 'contest' || a.type === 'exhibition'))
    .map((a) => ({ a, status: contestStatus(a.event!.startDate, a.event!.endDate) }))
    .sort(
      (x, y) =>
        STATUS_ORDER[x.status] - STATUS_ORDER[y.status] ||
        (x.status === 'closed'
          ? (y.a.event!.endDate || '').localeCompare(x.a.event!.endDate || '')
          : (x.a.event!.endDate || '9999').localeCompare(y.a.event!.endDate || '9999')),
    )
    .slice(0, limit)
}


export type DDay = { status: ContestStatus; count: string | null; label: string }

const daysBetween = (from: string, to: string) =>
  Math.round((Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) - Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) / 86400000)
// 한국어 날짜 꼴 ‘12월 7일’
const md = (ymd: string) => `${+ymd.slice(5, 7)}월 ${+ymd.slice(8, 10)}일`

/**
 * 남은 날 (한국 날짜 기준). 기준일: 공모전은 접수 마감일, 전시·행사는 개막일.
 * 공모전 — D-7 · 12월 4일 마감 / 오늘 마감 / 접수 종료
 * 전시   — D-14 · 12월 11일 개막 / 오늘 개막 / 전시 중 · 12월 25일까지 / 전시 종료
 */
export function dday(startDate: string, endDate: string, type: ArticleType, today: string = kstDateString()): DDay {
  const status = contestStatus(startDate, endDate, today)
  if (status === 'unknown') return { status, count: null, label: '일정 미정' }
  if (type === 'contest') {
    if (status === 'closed') return { status, count: null, label: '접수 종료' }
    if (!endDate) return { status, count: null, label: status === 'upcoming' ? '접수 예정' : '접수 중' }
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
