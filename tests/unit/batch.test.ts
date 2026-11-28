import { describe, expect, it } from 'vitest'
import { allRows, inChunks } from '@/lib/admin/batch'

describe('편집국 목록 조회 도우미', () => {
  it('inChunks: 100개씩 나누고 빈 값·중복은 뺀다', async () => {
    const ids = Array.from({ length: 250 }, (_, i) => `id-${i}`)
    const sizes: number[] = []
    const rows = await inChunks([...ids, null, '', 'id-0'], async (chunk) => {
      sizes.push(chunk.length)
      return { data: chunk.map((id) => ({ id })), error: null }
    })
    expect(sizes).toEqual([100, 100, 50])
    expect(rows.map((r) => r.id)).toEqual(ids)
    expect(await inChunks([], async () => ({ data: [{}], error: null }))).toEqual([])
    await expect(inChunks(['a'], async () => ({ data: null, error: new Error('414') }))).rejects.toThrow('414')
  })

  it('allRows: 1000행씩 끝까지 넘겨 받는다', async () => {
    const all = Array.from({ length: 2500 }, (_, i) => i)
    const ranges: [number, number][] = []
    const rows = await allRows(async (from, to) => {
      ranges.push([from, to])
      return { data: all.slice(from, to + 1), error: null }
    })
    expect(ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]])
    expect(rows).toEqual(all)
    await expect(allRows(async () => ({ data: null, error: new Error('x') }))).rejects.toThrow('x')
  })
})
