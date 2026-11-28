// 기사 본문(Tiptap JSON)의 화이트리스트 정제기.
// 관리자 저장 시, 발행 스냅샷 생성 시, 공개 렌더링 시 모두 같은 함수를 통과한다.
// 허용 목록 밖의 노드/속성/링크는 버린다 (스크립트·이벤트 속성·iframe·javascript: 링크 차단).

export type Mark = { type: 'bold' } | { type: 'italic' } | { type: 'link'; attrs: { href: string } }
export type BodyNode = {
  type: string
  attrs?: Record<string, string | number>
  content?: BodyNode[]
  text?: string
  marks?: Mark[]
}
export type BodyDoc = { type: 'doc'; content: BodyNode[] }

const BLOCKS = new Set([
  'paragraph', 'heading', 'blockquote', 'bulletList', 'orderedList', 'listItem',
  'horizontalRule', 'table', 'tableRow', 'tableHeader', 'tableCell', 'figure',
])
const INLINE = new Set(['text', 'hardBreak'])
const DROP_WITH_CONTENT = new Set(['script', 'style', 'iframe', 'object', 'embed', 'noscript', 'template'])
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_TEXT = 20000
const MAX_DEPTH = 12

export function safeHref(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const href = input.trim()
  if (!href || href.length > 2000) return null
  if (/^\/(?![\/\\])/.test(href)) return href // 사이트 안 주소 (‘//’, ‘/\’ 는 바깥 주소로 해석되므로 제외)
  if (/^mailto:[^\s<>"]+@[^\s<>"]+$/i.test(href)) return href
  try {
    const url = new URL(href)
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.toString()
  } catch {
    /* 잘못된 URL은 버린다 */
  }
  return null
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.trunc(n)))
}

function sanitizeMarks(marks: unknown): Mark[] | undefined {
  if (!Array.isArray(marks)) return undefined
  const out: Mark[] = []
  for (const m of marks) {
    const type = (m as { type?: unknown })?.type
    if (type === 'bold' || type === 'italic') out.push({ type })
    else if (type === 'link') {
      const href = safeHref((m as { attrs?: { href?: unknown } }).attrs?.href)
      if (href) out.push({ type: 'link', attrs: { href } })
    }
  }
  return out.length ? out : undefined
}

function sanitizeNode(raw: unknown, depth: number): BodyNode[] {
  if (!raw || typeof raw !== 'object' || depth > MAX_DEPTH) return []
  const node = raw as Record<string, unknown>
  const type = node.type

  if (type === 'text') {
    const t = typeof node.text === 'string' ? node.text.slice(0, MAX_TEXT) : ''
    if (!t) return []
    const marks = sanitizeMarks(node.marks)
    return [marks ? { type: 'text', text: t, marks } : { type: 'text', text: t }]
  }
  if (type === 'hardBreak' || type === 'horizontalRule') return [{ type }]

  // 스크립트·스타일·프레임류는 내용까지 통째로 버린다
  if (typeof type === 'string' && DROP_WITH_CONTENT.has(type.toLowerCase())) return []

  const children = Array.isArray(node.content)
    ? node.content.flatMap((c) => sanitizeNode(c, depth + 1))
    : []

  if (typeof type !== 'string' || !(BLOCKS.has(type) || INLINE.has(type))) {
    // 허용되지 않은 래퍼(예: h1이 아닌 임의 노드)는 벗겨내고 안전한 자식만 남긴다
    return children
  }

  const out: BodyNode = { type }
  const attrs = (node.attrs ?? {}) as Record<string, unknown>
  switch (type) {
    case 'heading':
      out.attrs = { level: clampInt(attrs.level, 2, 3, 2) } // 본문 H1 금지: 제목 H1은 기사 제목 하나뿐
      break
    case 'orderedList': {
      const start = clampInt(attrs.start, 1, 9999, 1)
      if (start !== 1) out.attrs = { start }
      break
    }
    case 'tableCell':
    case 'tableHeader': {
      const colspan = clampInt(attrs.colspan, 1, 20, 1)
      const rowspan = clampInt(attrs.rowspan, 1, 50, 1)
      if (colspan !== 1 || rowspan !== 1) out.attrs = { colspan, rowspan }
      break
    }
    case 'figure': {
      const mediaId = typeof attrs.mediaId === 'string' && UUID_RE.test(attrs.mediaId) ? attrs.mediaId : null
      return mediaId ? [{ type: 'figure', attrs: { mediaId } }] : []
    }
  }
  if (children.length) out.content = children
  return [out]
}

export function sanitizeBody(raw: unknown): BodyDoc {
  const content =
    raw && typeof raw === 'object' && Array.isArray((raw as { content?: unknown }).content)
      ? ((raw as { content: unknown[] }).content.flatMap((n) => sanitizeNode(n, 0)))
      : []
  // 최상위에 떠도는 텍스트는 문단으로 감싼다
  const blocks: BodyNode[] = []
  for (const n of content) {
    if (INLINE.has(n.type)) {
      const last = blocks[blocks.length - 1]
      if (last?.type === 'paragraph' && last.content) last.content.push(n)
      else blocks.push({ type: 'paragraph', content: [n] })
    } else blocks.push(n)
  }
  return { type: 'doc', content: blocks }
}

const BLOCK_BREAK = new Set(['paragraph', 'heading', 'blockquote', 'listItem', 'tableRow', 'tableCell', 'tableHeader'])

export function bodyToText(doc: { content?: BodyNode[] } | BodyNode): string {
  const parts: string[] = []
  const walk = (n: BodyNode) => {
    if (n.type === 'text' && n.text) parts.push(n.text)
    else if (n.type === 'hardBreak') parts.push('\n')
    n.content?.forEach(walk)
    if (BLOCK_BREAK.has(n.type)) parts.push('\n')
  }
  ;(doc.content ?? []).forEach(walk)
  return parts.join('').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim()
}

export function firstParagraphText(doc: BodyDoc): string {
  for (const n of doc.content) {
    if (n.type !== 'paragraph') continue
    const t = bodyToText({ type: 'doc', content: [n] })
    if (t.length >= 10) return t
  }
  return ''
}

export function collectFigureIds(doc: { content?: BodyNode[] }): string[] {
  const ids: string[] = []
  const walk = (n: BodyNode) => {
    if (n.type === 'figure' && typeof n.attrs?.mediaId === 'string') ids.push(n.attrs.mediaId)
    n.content?.forEach(walk)
  }
  ;(doc.content ?? []).forEach(walk)
  return ids
}

export function countInternalLinks(doc: { content?: BodyNode[] }): number {
  let count = 0
  const walk = (n: BodyNode) => {
    for (const m of n.marks ?? []) if (m.type === 'link' && m.attrs.href.startsWith('/')) count++
    n.content?.forEach(walk)
  }
  ;(doc.content ?? []).forEach(walk)
  return count
}

/** 검색 설명 등에 쓰는 안전한 평문 자르기 (문장 중간이면 말줄임) */
export function truncateText(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max)
  const lastStop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('다. '), cut.lastIndexOf('。'))
  return (lastStop > max * 0.6 ? cut.slice(0, lastStop + 1) : cut.trimEnd() + '…').trim()
}
