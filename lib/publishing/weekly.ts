import { kstWeekStart, kstDateString } from '../dates'

// 주간 발행 집계 (신문법 시행령 제2조 관리용). 기준: 한국 시간 월요일 00:00 ~ 다음 월요일 00:00.
// 신규 기사 = 그 주에 '최초 공개'된 기사. 수정·재발행은 신규로 세지 않는다 (first_published_at 1회만 기록).
// 자체 기사 = 현재 공개 리비전의 자체 기사 표시 + 근거 입력. 비공개된 기사는 별도 열로 센다.

export type WeeklyInput = {
  id: string
  title: string
  firstPublishedAt: string | null
  visibility: string
  isOriginal: boolean | null
  originalBasis: string | null
}

export type WeeklyRow = {
  weekStart: string // YYYY-MM-DD (월요일, 한국 날짜)
  weekEnd: string // YYYY-MM-DD (일요일)
  newCount: number
  originalCount: number
  ratio: number | null // 신규 0건이면 null ('신규 기사 없음')
  withdrawnCount: number
  articles: { id: string; title: string; isOriginal: boolean; basis: string; withdrawn: boolean }[]
}

const WEEK = 7 * 86400000

export function weeklyReport(items: WeeklyInput[], weeks: number, now: Date = new Date()): WeeklyRow[] {
  const current = kstWeekStart(now).getTime()
  const rows: WeeklyRow[] = []
  for (let i = 0; i < weeks; i++) {
    const start = current - i * WEEK
    const end = start + WEEK
    const inWeek = items.filter((a) => {
      if (!a.firstPublishedAt) return false
      const t = new Date(a.firstPublishedAt).getTime()
      return t >= start && t < end
    })
    // 비공개(철회)된 기사도 그 주에 신규로 공개된 사실은 남지만, 자체 비율 계산에서는 공개 유지 기사만 센다
    const live = inWeek.filter((a) => a.visibility === 'public')
    const original = live.filter((a) => a.isOriginal && (a.originalBasis ?? '').trim().length > 0)
    rows.push({
      weekStart: kstDateString(new Date(start)),
      weekEnd: kstDateString(new Date(end - 1)),
      newCount: live.length,
      originalCount: original.length,
      ratio: live.length ? original.length / live.length : null,
      withdrawnCount: inWeek.length - live.length,
      articles: inWeek.map((a) => ({
        id: a.id,
        title: a.title,
        isOriginal: Boolean(a.isOriginal && (a.originalBasis ?? '').trim()),
        basis: a.originalBasis ?? '',
        withdrawn: a.visibility !== 'public',
      })),
    })
  }
  return rows
}

export const LEGAL_MIN_RATIO = 0.3
export const TARGET_RATIO = 0.7
