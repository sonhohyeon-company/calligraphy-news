import { getAuthors, getArticles, getCategories } from '@/lib/content/load'
import type { SearchDoc } from '@/lib/search/search'

export const dynamic = 'force-static'

/** 본문은 앞부분만 넣어 전송량을 제한한다 (목표 200KB 이내, 초과 시 분할: docs/SEO_AI_SEARCH.md) */
const BODY_CHARS = 1200

export function GET() {
  const cats = new Map(getCategories().map((c) => [c.slug, c.name]))
  const authors = new Map(getAuthors().map((a) => [a.slug, a.name]))
  const docs: SearchDoc[] = getArticles().map((a) => ({
    slug: a.slug,
    title: a.title,
    summary: a.summary,
    category: a.categorySlug,
    categoryName: cats.get(a.categorySlug) ?? '',
    type: a.type,
    author: authors.get(a.authorSlug) ?? '',
    date: a.publishedAt,
    tags: a.tags,
    event: a.event ? `${a.event.name} ${a.event.organizer} ${a.event.venue}` : '',
    text: a.bodyText.slice(0, BODY_CHARS),
  }))
  return Response.json(docs, { headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' } })
}
