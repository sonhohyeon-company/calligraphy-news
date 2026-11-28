// 편집국 목록 조회 도우미 (순수 함수: 서버 전용 값 없음)
type Res<T> = PromiseLike<{ data: T[] | null; error: unknown }>

/** PostgREST 는 .in() 목록을 주소(URL)에 싣는다. id 가 수백 개면 414(주소가 너무 김)로 실패하므로 100개씩 나눠 묻는다 */
export async function inChunks<T>(ids: (string | null | undefined)[], query: (chunk: string[]) => Res<T>): Promise<T[]> {
  const uniq = [...new Set(ids.filter((x): x is string => Boolean(x)))]
  const parts: string[][] = []
  for (let i = 0; i < uniq.length; i += 100) parts.push(uniq.slice(i, i + 100))
  const res = await Promise.all(parts.map(query))
  return res.flatMap(({ data, error }) => {
    if (error) throw error
    return data ?? []
  })
}

/** 한 번에 1000행까지만 돌려주므로(max_rows) 끝까지 1000행씩 넘겨 받는다. 순서가 고정된 조회여야 한다 (.order('id')) */
export async function allRows<T>(query: (from: number, to: number) => Res<T>): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999)
    if (error) throw error
    out.push(...(data ?? []))
    if ((data?.length ?? 0) < 1000) return out
  }
}
