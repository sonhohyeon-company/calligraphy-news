import { getArticles, getCategories, getSite } from '@/lib/content/load'
import { buildRss } from '@/lib/seo/feeds'

export const dynamic = 'force-static'

export function GET() {
  return new Response(buildRss(getSite(), getArticles(), getCategories()), {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  })
}
