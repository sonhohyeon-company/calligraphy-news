// 시간은 UTC로 저장하고 화면·집계는 Asia/Seoul(UTC+9, 일광절약시간 없음)로 표시한다.
const KST_OFFSET_MS = 9 * 60 * 60 * 1000

function kstParts(input: string | Date) {
  const d = new Date(new Date(input).getTime() + KST_OFFSET_MS)
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    hh: d.getUTCHours(),
    mm: d.getUTCMinutes(),
    ss: d.getUTCSeconds(),
    wd: d.getUTCDay(),
  }
}
const p2 = (n: number) => String(n).padStart(2, '0')
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토']

/** ISO 8601 +09:00 (time datetime, JSON-LD, RSS 계산용) */
export function toKstIso(input: string | Date): string {
  const t = kstParts(input)
  return `${t.y}-${p2(t.m)}-${p2(t.d)}T${p2(t.hh)}:${p2(t.mm)}:${p2(t.ss)}+09:00`
}

/** 2026년 11월 26일 (목) */
export function formatDateWithWeekday(input: string | Date): string {
  const t = kstParts(input)
  return `${t.y}년 ${t.m}월 ${t.d}일 (${WEEKDAYS[t.wd]})`
}

/** 2026.11.26 14:30 */
export function formatDateTime(input: string | Date): string {
  const t = kstParts(input)
  return `${t.y}.${p2(t.m)}.${p2(t.d)} ${p2(t.hh)}:${p2(t.mm)}`
}

/** 2026.11.26 */
export function formatShortDate(input: string | Date): string {
  const t = kstParts(input)
  return `${t.y}.${p2(t.m)}.${p2(t.d)}`
}

/** 한국 날짜 'YYYY-MM-DD' */
export function kstDateString(input: string | Date = new Date()): string {
  const t = kstParts(input)
  return `${t.y}-${p2(t.m)}-${p2(t.d)}`
}

/** 'YYYY-MM-DD' (한국 날짜) → 2026년 3월 5일 (목) */
export function formatPlainDate(ymd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd
  return formatDateWithWeekday(`${ymd}T00:00:00+09:00`)
}

/** 해당 시각이 속한 주의 월요일 00:00 KST (UTC Date) */
export function kstWeekStart(input: string | Date): Date {
  const t = kstParts(input)
  const daysSinceMonday = (t.wd + 6) % 7
  return new Date(Date.UTC(t.y, t.m - 1, t.d - daysSinceMonday) - KST_OFFSET_MS)
}

/** 요청 시점 기준 경과 시간 판정 (서버 컴포넌트에서 사용) */
export function olderThan(iso: string | null | undefined, ms: number, now: number = Date.now()): boolean {
  return !iso || now - new Date(iso).getTime() > ms
}

/** 11.26 08:00 (최신 기사 목록) */
export function formatMonthDayTime(input: string | Date): string {
  const t = kstParts(input)
  return `${p2(t.m)}.${p2(t.d)} ${p2(t.hh)}:${p2(t.mm)}`
}

/** 12.25 (목) 또는 2027.1.5 (화) — 'YYYY-MM-DD' 한국 날짜. withYear 이면 연도까지 */
export function formatMonthDay(ymd: string, withYear = false): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd
  const t = kstParts(`${ymd}T00:00:00+09:00`)
  return `${withYear ? `${t.y}.` : ''}${t.m}.${t.d} (${WEEKDAYS[t.wd]})`
}

/** 기간 표기: 올해 안이면 월.일, 해를 넘기거나 올해가 아니면 연도까지 */
export function formatRange(start: string, end: string, today: string = kstDateString()): string {
  const year = today.slice(0, 4)
  const withYear = [start, end].some((d) => d && d.slice(0, 4) !== year)
  return `${start ? formatMonthDay(start, withYear) : '미정'} ~ ${end ? formatMonthDay(end, withYear) : '미정'}`
}

/** [월, 일, 요일] 한국 날짜 (세로 날짜 표기용) */
export function kstMonthDay(input: string | Date = new Date()): [string, string, string] {
  const t = kstParts(input)
  return [String(t.m), String(t.d), WEEKDAYS[t.wd]!]
}
