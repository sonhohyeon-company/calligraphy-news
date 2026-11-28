import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { CONTENT_DIR, IS_SAMPLE_CONTENT } from '../env'
import {
  authorSchema,
  categorySchema,
  publicArticleSchema,
  siteSchema,
  toSummary,
  type ArticleSummary,
  type Author,
  type Category,
  type PublicArticle,
  type Site,
} from './schema'
import { DEFAULT_SITE } from './site-defaults'

// 공개 페이지의 유일한 데이터 원천: 검증된 정적 스냅샷 (빌드 시 읽음). Supabase 를 호출하지 않는다.

if (IS_SAMPLE_CONTENT && process.env.NODE_ENV === 'production' && process.env.ALLOW_SAMPLE_BUILD !== '1') {
  throw new Error('샘플 콘텐츠로 production 빌드를 만들 수 없습니다. CONTENT_DIR 를 확인하세요.')
}

// 스냅샷 폴더만 읽는다. 배포 추적은 next.config 의 outputFileTracingIncludes 로 명시한다.
const root = path.join(/*turbopackIgnore: true*/ process.cwd(), CONTENT_DIR)

function readJson<T>(file: string, schema: z.ZodType<T>, fallback: T): T {
  const full = path.join(/*turbopackIgnore: true*/ root, file)
  if (!fs.existsSync(full)) return fallback
  return schema.parse(JSON.parse(fs.readFileSync(full, 'utf8')))
}

type Snapshot = {
  site: Site
  categories: Category[]
  authors: Author[]
  articles: PublicArticle[]
}

let cached: Snapshot | null = null

function load(): Snapshot {
  // 개발 서버에서는 발행 직후 내용을 바로 보여주기 위해 매번 읽는다
  if (cached && process.env.NODE_ENV === 'production') return cached
  const site = readJson('site.json', siteSchema, DEFAULT_SITE)
  const categories = readJson('categories.json', z.array(categorySchema), []).sort((a, b) => a.sortOrder - b.sortOrder)
  const authors = readJson('authors.json', z.array(authorSchema), [])
  const dir = path.join(/*turbopackIgnore: true*/ root, 'articles')
  const articles = fs.existsSync(dir)
    ? fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .map((f) => {
          try {
            return publicArticleSchema.parse(JSON.parse(fs.readFileSync(path.join(/*turbopackIgnore: true*/ dir, f), 'utf8')))
          } catch (e) {
            throw new Error(`공개 스냅샷 검증 실패: ${f}\n${String(e)}`)
          }
        })
    : []
  // 시각은 문자열이 아니라 시각 값으로 비교한다 (‘…Z’ 와 ‘…+09:00’ 처럼 표기가 섞여도 맞게)
  articles.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
  cached = { site, categories, authors, articles }
  return cached
}

export const getSite = () => load().site
export const getCategories = () => load().categories
export const getAuthors = () => load().authors
export const getArticles = () => load().articles
export const getSummaries = (): ArticleSummary[] => load().articles.map(toSummary)

export function getArticle(slug: string) {
  return load().articles.find((a) => a.slug === slug) ?? null
}
export function getCategory(slug: string) {
  return load().categories.find((c) => c.slug === slug) ?? null
}
export function getAuthor(slug: string) {
  return load().authors.find((a) => a.slug === slug) ?? null
}

export const PAGE_SIZE = 12

export function paginate<T>(items: T[], page: number) {
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE))
  return { items: items.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), totalPages }
}

/** 관련 기사: 같은 분류 → 같은 태그 → 최신 순, 최대 n건 */
export function relatedArticles(article: PublicArticle, n = 4): ArticleSummary[] {
  const all = load().articles.filter((a) => a.id !== article.id)
  const score = (a: PublicArticle) =>
    (a.categorySlug === article.categorySlug ? 2 : 0) + a.tags.filter((t) => article.tags.includes(t)).length
  return all
    .map((a) => ({ a, s: score(a) }))
    .sort((x, y) => y.s - x.s || Date.parse(y.a.publishedAt) - Date.parse(x.a.publishedAt))
    .slice(0, n)
    .map((x) => toSummary(x.a))
}

/** 홈 대표 기사: 편집인 지정 → 없으면 최신 기사 */
export function featuredArticle(): PublicArticle | null {
  const { site, articles } = load()
  return articles.find((a) => a.id === site.featuredArticleId) ?? articles[0] ?? null
}
