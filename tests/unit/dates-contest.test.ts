import { describe, expect, it } from 'vitest'
import { contestStatus, scheduleEntries, scheduleList, type ScheduleEntry } from '@/lib/contest'
import { kstDateString, kstWeekStart, toKstIso } from '@/lib/dates'

// T04: 한국 시간 날짜 경계
describe('한국 시간', () => {
  it('UTC 14:59 는 같은 날, 15:00 은 다음 날 (KST 자정)', () => {
    expect(kstDateString('2026-12-31T14:59:59Z')).toBe('2026-12-31')
    expect(kstDateString('2026-12-31T15:00:00Z')).toBe('2027-01-01')
  })
  it('ISO +09:00 표기', () => {
    expect(toKstIso('2026-11-26T05:30:00Z')).toBe('2026-11-26T14:30:00+09:00')
  })
  it('주 시작은 월요일 00:00 KST', () => {
    // 2026-11-30(월) 00:00 KST = 2026-11-29T15:00Z
    expect(kstWeekStart('2026-11-29T15:00:00Z').toISOString()).toBe('2026-11-29T15:00:00.000Z')
    expect(kstWeekStart('2026-11-29T14:59:59Z').toISOString()).toBe('2026-11-22T15:00:00.000Z')
  })
})

describe('공모전 상태', () => {
  it('시작일 전날 예정 / 시작일·마감일 당일 진행 / 다음 날 종료', () => {
    expect(contestStatus('2026-12-01', '2026-12-10', '2026-11-30')).toBe('upcoming')
    expect(contestStatus('2026-12-01', '2026-12-10', '2026-12-01')).toBe('open')
    expect(contestStatus('2026-12-01', '2026-12-10', '2026-12-10')).toBe('open')
    expect(contestStatus('2026-12-01', '2026-12-10', '2026-12-11')).toBe('closed')
  })
  it('날짜가 없으면 확인 필요, 한쪽만 있으면 그 기준', () => {
    expect(contestStatus('', '', '2026-12-01')).toBe('unknown')
    expect(contestStatus('', '2026-12-10', '2026-12-01')).toBe('open')
    expect(contestStatus('2026-12-05', '', '2026-12-01')).toBe('upcoming')
  })
  it('시작일만 있으면 하루 일정: 다음 날 종료 (편집국 달력과 같게)', () => {
    expect(contestStatus('2026-12-05', '', '2026-12-05')).toBe('open')
    expect(contestStatus('2026-12-05', '', '2026-12-06')).toBe('closed')
  })
  it('일정 정렬: 진행 → 예정 → 미정 → 종료, 같은 상태는 보이는 날짜 순', () => {
    const mk = (id: string, type: 'contest' | 'exhibition', start: string, end: string): ScheduleEntry => ({ id, slug: id, type, name: id, start, end, organizer: '', venue: '' })
    const list = [
      mk('closed', 'contest', '2026-11-01', '2026-11-20'),
      mk('undated', 'contest', '', ''),
      mk('expo-later', 'exhibition', '2026-12-20', '2026-12-25'), // 개막일 12-20 이 보인다
      mk('contest-soon', 'contest', '2026-12-10', '2027-01-31'), // 접수 시작 12-10 이 보인다
      mk('open-late', 'contest', '2026-11-01', '2026-12-30'),
      mk('open-early', 'exhibition', '2026-11-20', '2026-12-05'),
    ]
    expect(scheduleList(list, '2026-11-29').map((x) => x.e.id)).toEqual(['open-early', 'open-late', 'contest-soon', 'expo-later', 'undated', 'closed'])
    // 홈·오른쪽 칸: 끝난 일정·미정 빼고 limit 개. 빌드 뒤 날이 지나 끝난 일정은 빠지고 다음 일정이 채운다
    expect(scheduleList(list, '2026-11-29', { upcoming: true, limit: 2 }).map((x) => x.e.id)).toEqual(['open-early', 'open-late'])
    expect(scheduleList(list, '2026-12-06', { upcoming: true, limit: 2 }).map((x) => x.e.id)).toEqual(['open-late', 'contest-soon'])
  })
  it('일정 후보: 공모전·전시만, upcoming 은 끝났거나 날짜 없는 일정 제외', () => {
    const mk = (id: string, type: string, startDate: string, endDate: string) => ({ id, slug: id, title: id, type, event: { name: '', organizer: '', venue: '', startDate, endDate } }) as never
    const arts = [mk('a', 'contest', '2026-12-01', '2026-12-10'), mk('b', 'news', '2026-12-01', ''), mk('c', 'exhibition', '', ''), mk('d', 'exhibition', '2026-11-01', '2026-11-02')]
    expect(scheduleEntries(arts, { today: '2026-11-29' }).map((e) => e.id)).toEqual(['a', 'c', 'd'])
    expect(scheduleEntries(arts, { upcoming: true, today: '2026-11-29' }).map((e) => e.id)).toEqual(['a'])
  })
})

describe('남은 날(D-day)', () => {
  it('공모전: 접수 전에는 접수 시작까지, 그 뒤 마감일 기준 D-n, 당일, 종료', async () => {
    const { dday } = await import('@/lib/contest')
    expect(dday('2026-12-01', '2026-12-10', 'contest', '2026-11-29')).toEqual({ status: 'upcoming', count: 'D-2', label: '12월 1일 접수 시작' })
    expect(dday('2026-12-01', '2026-12-10', 'contest', '2026-12-03')).toEqual({ status: 'open', count: 'D-7', label: '12월 10일 마감' })
    expect(dday('2026-12-01', '2026-12-10', 'contest', '2026-12-10')).toEqual({ status: 'open', count: null, label: '오늘 마감' })
    expect(dday('2026-12-01', '2026-12-10', 'contest', '2026-12-11')).toEqual({ status: 'closed', count: null, label: '접수 종료' })
  })
  it('전시: 개막일 기준 D-n, 오늘 개막, 전시 중, 종료 (해 넘김 포함)', async () => {
    const { dday } = await import('@/lib/contest')
    expect(dday('2027-01-02', '2027-01-20', 'exhibition', '2026-12-30')).toEqual({ status: 'upcoming', count: 'D-3', label: '1월 2일 개막' })
    expect(dday('2026-12-11', '2026-12-25', 'exhibition', '2026-12-11')).toEqual({ status: 'open', count: null, label: '오늘 개막' })
    expect(dday('2026-12-11', '2026-12-25', 'exhibition', '2026-12-15')).toEqual({ status: 'open', count: null, label: '전시 중 · 12월 25일까지' })
    expect(dday('2026-12-11', '2026-12-25', 'exhibition', '2026-12-26').label).toBe('전시 종료')
    expect(dday('', '', 'exhibition', '2026-12-26').label).toBe('일정 미정')
  })
})
