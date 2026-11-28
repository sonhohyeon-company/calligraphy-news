import type { Category, PublicArticle, Site } from '../content/schema'
import { absoluteUrl } from '../env'
import { toKstIso } from '../dates'

export function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
    // XML 1.0에서 허용되지 않는 제어문자 제거
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
}

export const RSS_LIMIT = 40

/** 가장 늦은 수정 시각 (최신 기사가 아니라 마지막으로 고친 기사 기준, 시각 값으로 비교) */
export function lastModified(list: Pick<PublicArticle, 'modifiedAt'>[]): Date | undefined {
  const t = list.reduce((m, a) => Math.max(m, Date.parse(a.modifiedAt)), 0)
  return t ? new Date(t) : undefined
}

export function buildRss(site: Site, articles: PublicArticle[], categories: Category[]): string {
  const catName = new Map(categories.map((c) => [c.slug, c.name]))
  const items = articles
    .slice(0, RSS_LIMIT)
    .map((a) => {
      const url = absoluteUrl(`/articles/${a.slug}`)
      return `    <item>
      <title>${xmlEscape(a.title)}</title>
      <link>${xmlEscape(url)}</link>
      <guid isPermaLink="false">${a.id}</guid>
      <description>${xmlEscape(a.seoDescription || a.summary)}</description>
      <category>${xmlEscape(catName.get(a.categorySlug) ?? '')}</category>
      <pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>
    </item>`
    })
    .join('\n')
  const last = lastModified(articles)
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xmlEscape(site.name)}</title>
    <link>${xmlEscape(absoluteUrl('/'))}</link>
    <atom:link href="${xmlEscape(absoluteUrl('/rss.xml'))}" rel="self" type="application/rss+xml" />
    <description>${xmlEscape(site.description)}</description>
    <language>ko</language>
${last ? `    <lastBuildDate>${last.toUTCString()}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>
`
}

export const NEWS_WINDOW_MS = 2 * 24 * 60 * 60 * 1000
/** 뉴스 사이트맵 대상 유형 (칼럼·작품 해설 제외) */
const NEWS_TYPES = new Set(['news', 'interview', 'contest', 'exhibition'])

/** Google 뉴스 사이트맵: 최근 2일 이내 최초 공개 뉴스 기사만, 최대 1000건 */
export function buildNewsSitemap(site: Site, articles: PublicArticle[], now: Date): string {
  const items = articles
    .filter((a) => NEWS_TYPES.has(a.type) && now.getTime() - new Date(a.publishedAt).getTime() <= NEWS_WINDOW_MS)
    .filter((a) => new Date(a.publishedAt).getTime() <= now.getTime())
    .slice(0, 1000)
    .map(
      (a) => `  <url>
    <loc>${xmlEscape(absoluteUrl(`/articles/${a.slug}`))}</loc>
    <news:news>
      <news:publication>
        <news:name>${xmlEscape(site.name)}</news:name>
        <news:language>ko</news:language>
      </news:publication>
      <news:publication_date>${toKstIso(a.publishedAt)}</news:publication_date>
      <news:title>${xmlEscape(a.title)}</news:title>
    </news:news>
  </url>`,
    )
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${items}
</urlset>
`
}
