import { z } from 'zod'
import { ARTICLE_TYPES, SLUG_RE, SOURCE_TYPES } from '../content/schema'
import { bodyToText, countInternalLinks, firstParagraphText, sanitizeBody, truncateText, type BodyNode } from '../content/body'

// 편집기 ↔ 서버 액션 사이의 초안 데이터. 서버는 이 스키마로 다시 검증한 뒤 DB 함수에 넘긴다.

const str = (max: number) => z.string().max(max).default('')
const optDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).default('')
// 주소 칸은 입력 중에도 저장되게 길이만 본다 (형식이 틀려도 제목·본문 저장까지 막히지 않게).
// 형식은 발행 전 점검(draftChecks)에서 공개 화면과 같은 규칙으로 막는다.
const httpUrl = z.string().trim().max(2000).default('')
/** 공개 화면 스키마와 같은 주소 규칙 (http/https 의 올바른 주소) */
export const isHttpUrl = (v: string) => z.url({ protocol: /^https?$/ }).safeParse(v).success

/** 편집인에게 그대로 보여 줄 입력 오류 (저장 거절 사유) */
export class InvalidInput extends Error {}

const MAX_TEXT_NODE = 20000
function longestText(n: unknown): number {
  const node = n as { text?: unknown; content?: unknown[] } | null
  if (!node || typeof node !== 'object') return 0
  const own = typeof node.text === 'string' ? node.text.length : 0
  return Math.max(own, ...(Array.isArray(node.content) ? node.content.map(longestText) : [0]))
}

export const photoSchema = z.object({
  mediaId: z.uuid(),
  alt: str(300),
  caption: str(500),
  credit: str(200),
  artworkTitle: str(200),
  artist: str(100),
  source: str(300),
  transcription: str(2000),
  scriptStyle: str(100),
  materials: str(200),
})
export type DraftPhoto = z.infer<typeof photoSchema>

export const draftSchema = z.object({
  slug: z.string().regex(SLUG_RE, '주소는 영문 소문자, 숫자, 하이픈(-)만 쓸 수 있습니다.').max(80).refine((s) => s !== 'page', '이 주소는 쓸 수 없습니다.'),
  title: str(200),
  subtitle: str(300),
  summary: str(600),
  keyPoints: z.array(z.string().max(300)).max(4).default([]),
  body: z.unknown(),
  type: z.enum(ARTICLE_TYPES).default('news'),
  categoryId: z.uuid().or(z.literal('')).default(''),
  authorId: z.uuid().or(z.literal('')).default(''),
  seoTitle: str(200),
  seoDescription: str(300),
  representativeMediaId: z.uuid().or(z.literal('')).default(''),
  photos: z.array(photoSchema).max(40).default([]),
  sources: z
    .array(z.object({ name: str(200), url: httpUrl, type: z.enum(SOURCE_TYPES).default('reporting'), isPublic: z.boolean().default(true), checkedAt: optDate }))
    .max(20)
    .default([]),
  event: z
    .object({
      name: str(200),
      organizer: str(200),
      startDate: optDate,
      endDate: optDate,
      deadlineText: str(200),
      venue: str(200),
      target: str(300),
      officialUrl: httpUrl,
      contact: str(200),
      checkedAt: optDate,
    })
    .nullable()
    .default(null),
  corrections: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: str(300), content: z.string().min(1).max(2000) })).max(30).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  isOriginal: z.boolean().default(false),
  originalBasis: str(1000),
  conflictOfInterest: str(500),
  internalMemo: str(2000),
})
export type Draft = z.infer<typeof draftSchema>

/** 저장 직전 정리: 본문 정제, 평문 추출, 사진 목록과 본문 그림 동기화 */
export function normalizeDraft(input: unknown) {
  const d = draftSchema.parse(input)
  // 정제 과정에서 긴 문단을 말없이 잘라 저장하지 않게, 먼저 알려 준다
  if (longestText(d.body) > MAX_TEXT_NODE) throw new InvalidInput('한 문단이 2만 자를 넘어 저장하지 못했습니다. 문단을 나눠 주세요.')
  // 본문에 넣은 사진은 사진 목록에 있어야 한다 (권리·대체텍스트 확인 대상). 목록에 없는 그림은 버린다.
  const ids = new Set(d.photos.map((p) => p.mediaId))
  const stripOrphans = (nodes: BodyNode[]): BodyNode[] =>
    nodes
      .filter((n) => !(n.type === 'figure' && !ids.has(String(n.attrs?.mediaId))))
      .map((n) => (n.content ? { ...n, content: stripOrphans(n.content) } : n))
  const clean = sanitizeBody(d.body)
  const body = { type: 'doc' as const, content: stripOrphans(clean.content) }
  if (d.representativeMediaId && !ids.has(d.representativeMediaId)) d.representativeMediaId = ''
  return { ...d, body, bodyText: bodyToText(body), tags: [...new Set(d.tags)] }
}

export function emptyEvent(): NonNullable<Draft['event']> {
  return { name: '', organizer: '', startDate: '', endDate: '', deadlineText: '', venue: '', target: '', officialUrl: '', contact: '', checkedAt: '' }
}

// ───────── 발행 전 점검 (규칙 기반, 가짜 점수 없음) ─────────

export type Check = { level: 'error' | 'warn'; field: string; message: string }
export type MediaRights = Record<string, { rights: string }>

export function draftChecks(d: Draft, ctx: { media: MediaRights; otherTitles?: string[]; otherDescriptions?: string[] }): Check[] {
  const out: Check[] = []
  const body = sanitizeBody(d.body)
  const text = bodyToText(body)
  const err = (field: string, message: string) => out.push({ level: 'error', field, message })
  const warn = (field: string, message: string) => out.push({ level: 'warn', field, message })

  if (!d.title.trim()) err('title', '제목을 입력하세요.')
  if (text.length < 20) err('body', '본문을 입력하세요. (20자 이상)')
  if (!d.categoryId) err('categoryId', '분류를 선택하세요.')
  if (!d.authorId) err('authorId', '작성자(기자명)를 선택하세요.')
  if (!SLUG_RE.test(d.slug)) err('slug', '기사 주소 형식이 올바르지 않습니다.')
  for (const [i, p] of d.photos.entries()) {
    const rights = ctx.media[p.mediaId]?.rights ?? 'unknown'
    if (rights === 'unknown') err(`photo-${p.mediaId}`, `사진 ${i + 1}: 게재 권한 확인 상태를 선택하세요.`)
    if (!p.alt.trim()) err(`photo-${p.mediaId}`, `사진 ${i + 1}: 사진 설명(대체텍스트)을 입력하세요. 눈이 불편한 독자에게 읽어 주는 글입니다.`)
  }
  for (const [i, src] of d.sources.entries()) {
    if (src.url && !isHttpUrl(src.url)) err('sources', `출처 ${i + 1}의 주소가 올바르지 않습니다. https:// 로 시작하는 전체 주소를 넣어 주세요.`)
  }
  if (d.isOriginal && d.originalBasis.trim().length < 5) err('originalBasis', '자체 기사로 표시하려면 취재·검증 근거를 적어 주세요.')
  if ((d.type === 'contest' || d.type === 'exhibition') && d.event) {
    if (!d.event.name.trim()) err('event', '행사(공모전) 이름을 입력하세요.')
    if (!d.event.organizer.trim()) err('event', '주최 기관을 입력하세요.')
    if (d.event.startDate && d.event.endDate && d.event.startDate > d.event.endDate) err('event', '시작일이 종료일보다 늦습니다.')
    if (!d.event.startDate && !d.event.endDate) warn('event', '접수(행사) 기간을 입력하면 일정표에 상태가 표시됩니다.')
    if (!d.event.officialUrl) warn('event', '공식 안내 주소가 없습니다.')
    else if (!isHttpUrl(d.event.officialUrl)) err('event', '공식 안내 주소가 올바르지 않습니다. https:// 로 시작하는 전체 주소를 넣어 주세요.')
    if (!d.event.checkedAt) warn('event', '정보를 확인한 날짜(확인일)를 입력하세요.')
  }

  if (!d.summary.trim()) warn('summary', '요약이 없습니다. 검색 결과와 목록에 쓰입니다.')
  if (!d.representativeMediaId) warn('representativeMediaId', '대표 사진이 없습니다. (사진이 없어도 발행할 수 있습니다)')
  if (!d.sources.length) warn('sources', '출처가 없습니다. 취재 출처나 공식 자료를 적으면 신뢰도가 높아집니다.')
  if (countInternalLinks(body) === 0) warn('body', '본문에 우리 신문의 다른 기사 링크가 없습니다. 관련 기사를 연결하면 좋습니다.')
  if (!d.tags.length) warn('tags', '주제어(태그)가 없습니다.')
  const title = d.title.trim()
  if (title && ctx.otherTitles?.includes(title)) warn('title', '같은 제목의 기사가 이미 있습니다.')
  const desc = seoDescriptionDefault(d)
  if (desc && ctx.otherDescriptions?.includes(desc)) warn('seoDescription', '다른 기사와 검색 설명이 같습니다.')
  if (d.type === 'column' && !d.authorId) warn('authorId', '칼럼은 필자를 밝혀야 합니다.')
  return out
}

export function seoTitleDefault(d: Pick<Draft, 'seoTitle' | 'title'>, siteName: string) {
  return d.seoTitle.trim() || `${d.title.trim()} | ${siteName}`
}

export function seoDescriptionDefault(d: Pick<Draft, 'seoDescription' | 'summary' | 'body'>) {
  if (d.seoDescription.trim()) return d.seoDescription.trim()
  const body = sanitizeBody(d.body)
  return truncateText(d.summary.trim() || firstParagraphText(body) || bodyToText(body), 150)
}

/** 핵심 요약 후보: 본문 앞 문단의 첫 문장들 (편집인이 고쳐 쓰는 출발점일 뿐, 새 사실을 만들지 않는다) */
export function extractKeyPoints(body: unknown, max = 3): string[] {
  const doc = sanitizeBody(body)
  const out: string[] = []
  for (const n of doc.content) {
    if (n.type !== 'paragraph') continue
    const t = bodyToText({ type: 'doc', content: [n] })
    const first = t.split(/(?<=[.!?。]|다\.)\s+/)[0]?.trim()
    if (first && first.length >= 10) out.push(truncateText(first, 120))
    if (out.length >= max) break
  }
  return out
}

/** 새 기사 기본 주소: 날짜 + 짧은 임의값 (영문 단어로 바꿀 수 있음, 최초 공개 후 잠김) */
export function defaultSlug(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600000).toISOString().slice(0, 10).replace(/-/g, '')
  return `${kst}-${Math.random().toString(36).slice(2, 8)}`
}
