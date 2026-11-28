import { describe, expect, it } from 'vitest'
import { weeklyReport, type WeeklyInput } from '@/lib/publishing/weekly'

// T11: 주간 경계(월 00:00 KST), 0건, 비공개 구분, 자체 비율
const item = (id: string, at: string | null, o: Partial<WeeklyInput> = {}): WeeklyInput => ({ id, title: id, firstPublishedAt: at, visibility: 'public', isOriginal: true, originalBasis: '현장 취재', ...o })
const now = new Date('2026-12-02T03:00:00Z') // 2026-12-02(수) KST

describe('주간 보고서', () => {
  const rows = weeklyReport(
    [
      item('mon-00', '2026-11-29T15:00:00Z'), // 11/30(월) 00:00 KST → 이번 주
      item('sun-2359', '2026-11-29T14:59:59Z'), // 11/29(일) 23:59 KST → 지난주
      item('copy', '2026-11-30T01:00:00Z', { isOriginal: false, originalBasis: '' }),
      item('no-basis', '2026-11-30T02:00:00Z', { isOriginal: true, originalBasis: '  ' }), // 근거 없으면 자체 아님
      item('withdrawn', '2026-11-30T03:00:00Z', { visibility: 'withdrawn' }),
      item('draft', null),
    ],
    3,
    now,
  )
  it('경계 시각을 정확히 나눈다', () => {
    expect(rows[0]!.weekStart).toBe('2026-11-30')
    expect(rows[0]!.weekEnd).toBe('2026-12-06')
    expect(rows[0]!.articles.map((a) => a.id)).toContain('mon-00')
    expect(rows[1]!.articles.map((a) => a.id)).toEqual(['sun-2359'])
  })
  it('비공개 기사는 신규·비율에서 빼고 따로 센다', () => {
    expect(rows[0]!.newCount).toBe(3)
    expect(rows[0]!.withdrawnCount).toBe(1)
    expect(rows[0]!.originalCount).toBe(1)
    expect(rows[0]!.ratio).toBeCloseTo(1 / 3)
  })
  it('신규 0건이면 비율은 null (0% 아님)', () => {
    expect(rows[2]!.newCount).toBe(0)
    expect(rows[2]!.ratio).toBeNull()
  })
})
