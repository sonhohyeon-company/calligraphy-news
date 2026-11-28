import { describe, expect, it } from 'vitest'
import { contestStatus, scheduleItems } from '@/lib/contest'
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
  it('일정 정렬: 진행 → 예정 → 종료', () => {
    const mk = (id: string, s: string, e: string) => ({ id, type: 'contest', event: { startDate: s, endDate: e } }) as never
    const out = scheduleItems([mk('closed', '2020-01-01', '2020-01-02'), mk('upcoming', '2999-01-01', '2999-02-01'), mk('open', '2020-01-01', '2999-01-01')])
    expect(out.map((x) => (x.a as { id: string }).id)).toEqual(['open', 'upcoming', 'closed'])
  })
})

describe('남은 날(D-day)', () => {
  it('공모전: 마감일 기준 D-n, 당일, 종료', async () => {
    const { dday } = await import('@/lib/contest')
    expect(dday('2026-12-01', '2026-12-10', 'contest', '2026-11-29')).toEqual({ status: 'upcoming', count: 'D-11', label: '12월 10일 마감' })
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
