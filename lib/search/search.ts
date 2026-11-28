// 정적 한글 검색: 빌드 시 공개 리비전만으로 만든 인덱스를 브라우저에서 검색한다.
// 형태소 분석 없이 NFC 정규화 + 띄어쓰기 무시 비교 + 소규모 유의어 사전.

export type SearchDoc = {
  slug: string
  title: string
  summary: string
  category: string
  categoryName: string
  type: string
  author: string
  date: string // ISO
  tags: string[]
  event: string // 행사명 + 주최기관
  text: string // 본문 일부
}

// 같은 그룹의 단어는 서로 같은 것으로 검색한다
const SYNONYM_GROUPS = [
  ['캘리그라피', '캘리그래피', '캘리', 'calligraphy'],
  ['서예', '붓글씨'],
  ['공모전', '공모', '대회'],
  ['전시', '전시회', '展'],
  ['손글씨', '손 글씨', '핸드레터링'],
]

export function normalize(s: string): string {
  return s.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()
}
const compact = (s: string) => normalize(s).replace(/ /g, '')

function expand(term: string): string[] {
  const c = compact(term)
  const group = SYNONYM_GROUPS.find((g) => g.some((w) => compact(w) === c))
  return group ? group.map(compact) : [c]
}

type Field = { value: string; weight: number }

function fields(d: SearchDoc): Field[] {
  return [
    { value: d.title, weight: 30 },
    { value: d.event, weight: 20 },
    { value: d.tags.join(' '), weight: 15 },
    { value: `${d.author} ${d.categoryName}`, weight: 10 },
    { value: d.summary, weight: 8 },
    { value: d.text, weight: 3 },
  ]
}

export type SearchOptions = {
  sort?: 'relevance' | 'latest'
  category?: string
  period?: 'all' | '1m' | '6m' | '1y'
  now?: Date
}

const PERIOD_DAYS = { '1m': 31, '6m': 183, '1y': 366 } as const

export function search(docs: SearchDoc[], query: string, opts: SearchOptions = {}): SearchDoc[] {
  const terms = normalize(query).split(' ').filter(Boolean).slice(0, 8)
  if (!terms.length) return []
  const whole = compact(query)
  const now = (opts.now ?? new Date()).getTime()
  const scored: { d: SearchDoc; s: number }[] = []

  for (const d of docs) {
    if (opts.category && d.category !== opts.category) continue
    if (opts.period && opts.period !== 'all') {
      if (now - new Date(d.date).getTime() > PERIOD_DAYS[opts.period] * 86400000) continue
    }
    const fs = fields(d).map((f) => ({ c: compact(f.value), weight: f.weight }))
    let score = 0
    let allMatched = true
    for (const term of terms) {
      const variants = expand(term)
      let best = 0
      for (const f of fs) if (variants.some((v) => f.c.includes(v))) best = Math.max(best, f.weight)
      if (!best) {
        allMatched = false
        break
      }
      score += best
    }
    if (!allMatched) {
      // 띄어쓰기가 다른 경우: 붙여 쓴 질의 전체가 들어 있으면 일치로 본다 (예: "청목 캘리" ↔ "청목캘리")
      const hit = fs.find((f) => f.c.includes(whole))
      if (!hit) continue
      score = hit.weight
    }
    const title = compact(d.title)
    if (title === whole) score += 100
    else if (title.includes(whole)) score += 40
    scored.push({ d, s: score })
  }

  return scored
    .sort((a, b) =>
      opts.sort === 'latest' ? Date.parse(b.d.date) - Date.parse(a.d.date) : b.s - a.s || Date.parse(b.d.date) - Date.parse(a.d.date),
    )
    .map((x) => x.d)
}
