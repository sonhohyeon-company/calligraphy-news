import { describe, expect, it } from 'vitest'
import { normalize, search, type SearchDoc } from '@/lib/search/search'

// T25: 한글 유의어·띄어쓰기·필터
const doc = (p: Partial<SearchDoc>): SearchDoc => ({ slug: 's', title: '', summary: '', category: 'news', categoryName: '뉴스', type: 'news', author: '편집국', date: '2026-11-01T00:00:00Z', tags: [], event: '', text: '', ...p })
const docs = [
  doc({ slug: 'a', title: '청목 캘리그라피 공모전 개막', date: '2026-11-20T00:00:00Z', category: 'contests', event: '청목 공모전 한국협회' }),
  doc({ slug: 'b', title: '캘리그래피 서체 세미나', date: '2026-10-01T00:00:00Z', category: 'education' }),
  doc({ slug: 'c', title: '붓글씨 전시', text: '서예 작품 30점', date: '2025-01-01T00:00:00Z' }),
  doc({ slug: 'd', title: 'Calligraphy Week', date: '2026-11-25T00:00:00Z' }),
]
const now = new Date('2026-11-26T00:00:00Z')

describe('내부 검색', () => {
  it('NFC·공백 정규화', () => {
    expect(normalize('  캘리  그라피 ')).toBe('캘리 그라피')
    expect(normalize('캘리'.normalize('NFD'))).toBe('캘리')
  })
  it('캘리그래피/캘리그라피/calligraphy 유의어', () => {
    expect(search(docs, '캘리그래피', { now }).map((d) => d.slug).sort()).toEqual(['a', 'b', 'd'])
  })
  it('서예 ↔ 붓글씨', () => {
    expect(search(docs, '서예', { now }).map((d) => d.slug)).toEqual(['c'])
  })
  it('띄어쓰기가 달라도 찾는다', () => {
    expect(search(docs, '청목캘리그라피', { now }).map((d) => d.slug)).toEqual(['a'])
    expect(search(docs, '캘리 그라피 공모전', { now }).map((d) => d.slug)).toContain('a')
  })
  it('주최기관·행사명 검색', () => {
    expect(search(docs, '한국협회', { now }).map((d) => d.slug)).toEqual(['a'])
  })
  it('제목 정확 일치 우선, 최신순 정렬, 분류·기간 필터', () => {
    expect(search(docs, '캘리그래피 서체 세미나', { now })[0]!.slug).toBe('b')
    expect(search(docs, '캘리그라피', { now, sort: 'latest' }).map((d) => d.slug)).toEqual(['d', 'a', 'b'])
    expect(search(docs, '캘리그라피', { now, category: 'education' }).map((d) => d.slug)).toEqual(['b'])
    expect(search(docs, '캘리그라피', { now, period: '1m' }).map((d) => d.slug).sort()).toEqual(['a', 'd'])
  })
  it('결과 없음 / 빈 검색어', () => {
    expect(search(docs, '없는낱말', { now })).toEqual([])
    expect(search(docs, '   ', { now })).toEqual([])
  })
})
