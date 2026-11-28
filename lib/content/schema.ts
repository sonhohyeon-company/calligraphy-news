import { z } from 'zod'

// 공개 스냅샷(content/published)의 단일 스키마. 발행 스크립트는 이 스키마로 출력을 검증하고,
// 공개 페이지는 같은 스키마로 읽는다. 여기 없는 필드는 공개 경로에 기록되지 않는다.

export const ARTICLE_TYPES = ['news', 'interview', 'column', 'contest', 'exhibition', 'artwork'] as const
export type ArticleType = (typeof ARTICLE_TYPES)[number]
export const ARTICLE_TYPE_LABEL: Record<ArticleType, string> = {
  news: '뉴스',
  interview: '인터뷰',
  column: '칼럼',
  contest: '공모전',
  exhibition: '전시·행사',
  artwork: '작품 해설',
}

export const SOURCE_TYPES = ['official', 'interview', 'reporting', 'document', 'other'] as const
export const SOURCE_TYPE_LABEL: Record<(typeof SOURCE_TYPES)[number], string> = {
  official: '공식 주최기관',
  interview: '작가 인터뷰',
  reporting: '직접 취재',
  document: '원문 자료',
  other: '기타',
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const optionalDate = date.or(z.literal(''))
const isoDateTime = z.iso.datetime({ offset: true })
const text = (max: number) => z.string().max(max)

export const variantSchema = z.object({
  src: z.string().regex(/^\/media\/(?:_samples\/)?[a-z0-9-]+\.(?:webp|jpg|png)$/),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().nonnegative(),
})

export const publicImageSchema = z.object({
  id: z.string().min(1),
  alt: text(300),
  caption: text(500),
  credit: text(200),
  artworkTitle: text(200),
  artist: text(100),
  source: text(300),
  transcription: text(2000).default(''),
  scriptStyle: text(100).default(''),
  materials: text(200).default(''),
  thumb: variantSchema,
  body: variantSchema,
  large: variantSchema.optional(),
})
export type PublicImage = z.infer<typeof publicImageSchema>

export const eventSchema = z.object({
  name: text(200),
  organizer: text(200),
  startDate: optionalDate,
  endDate: optionalDate,
  deadlineText: text(200),
  venue: text(200),
  target: text(300),
  officialUrl: z.url({ protocol: /^https?$/ }).or(z.literal('')),
  contact: text(200),
  checkedAt: optionalDate,
})

export const sourceSchema = z.object({
  name: text(200).min(1),
  url: z.url({ protocol: /^https?$/ }).or(z.literal('')),
  type: z.enum(SOURCE_TYPES),
})

export const correctionSchema = z.object({ date, reason: text(300), content: text(2000) })

export const publicArticleSchema = z.object({
  id: z.uuid(),
  revisionId: z.uuid(),
  slug: z.string().regex(SLUG_RE).max(80),
  title: text(200).min(1),
  subtitle: text(300),
  summary: text(600),
  keyPoints: z.array(text(300)).max(4),
  body: z.object({ type: z.literal('doc'), content: z.array(z.any()) }),
  bodyText: z.string(),
  categorySlug: z.string().regex(SLUG_RE),
  type: z.enum(ARTICLE_TYPES),
  authorSlug: z.string().regex(SLUG_RE),
  publishedAt: isoDateTime,
  modifiedAt: isoDateTime,
  image: publicImageSchema.nullable(),
  photos: z.array(publicImageSchema),
  sources: z.array(sourceSchema),
  event: eventSchema.nullable(),
  corrections: z.array(correctionSchema),
  tags: z.array(text(40)).max(10),
  isOriginal: z.boolean(),
  conflictOfInterest: text(500),
  seoTitle: text(200),
  seoDescription: text(300),
  isSample: z.boolean().optional(),
})
export type PublicArticle = z.infer<typeof publicArticleSchema>

export const categorySchema = z.object({
  slug: z.string().regex(SLUG_RE),
  name: text(40).min(1),
  description: text(300),
  sortOrder: z.number().int(),
})
export type Category = z.infer<typeof categorySchema>

export const authorSchema = z.object({
  slug: z.string().regex(SLUG_RE),
  name: text(60).min(1),
  title: text(100),
  bio: text(2000),
  links: z.array(z.object({ label: text(60), url: z.url({ protocol: /^https$/ }) })).max(5),
})
export type Author = z.infer<typeof authorSchema>

export const pagesSchema = z.object({
  about: z.string(),
  editorialPolicy: z.string(),
  corrections: z.string(),
  contact: z.string(),
  privacy: z.string(),
  youthProtection: z.string(),
})

export const siteSchema = z.object({
  name: text(60).min(1),
  nameEn: text(80),
  slogan: text(120),
  motto: text(60),
  description: text(300),
  registration: z.object({
    status: z.enum(['preparing', 'registered']),
    number: text(60),
    registeredAt: optionalDate,
    authority: text(60),
  }),
  publisher: text(60),
  editor: text(60),
  address: text(200),
  phone: text(40),
  email: z.email().or(z.literal('')),
  youthOfficer: text(60),
  foundedAt: optionalDate,
  sameAs: z.array(z.url({ protocol: /^https$/ })).max(10),
  verification: z.object({ google: text(200), naver: text(200), bing: text(200) }),
  featuredArticleId: z.string(),
  featuredWorkId: z.string().default(''), // 홈 ‘이 주의 작품’ 기사 (비우면 석문이 적힌 최근 작품)
  policiesConfirmed: z.boolean(),
  pages: pagesSchema,
})
export type Site = z.infer<typeof siteSchema>

export type ArticleSummary = Pick<
  PublicArticle,
  'id' | 'slug' | 'title' | 'summary' | 'categorySlug' | 'type' | 'authorSlug' | 'publishedAt' | 'modifiedAt' | 'event' | 'isSample'
> & { thumb: PublicImage | null }

export function toSummary(a: PublicArticle): ArticleSummary {
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    summary: a.summary,
    categorySlug: a.categorySlug,
    type: a.type,
    authorSlug: a.authorSlug,
    publishedAt: a.publishedAt,
    modifiedAt: a.modifiedAt,
    event: a.event,
    isSample: a.isSample,
    thumb: a.image,
  }
}
