import type { MetadataRoute } from 'next'
import { getArticles, getAuthors, getCategories, paginate } from '@/lib/content/load'
import { absoluteUrl } from '@/lib/env'
import { lastModified as lastFor } from '@/lib/seo/feeds'

// 색인 가능한 canonical 공개 URL만. lastmod 는 실제 공개 수정 시각 (빌드 시각 아님).
export default function sitemap(): MetadataRoute.Sitemap {
  const articles = getArticles()
  // 홈·전체기사: 가장 최근에 고친 기사 시각 (가장 최근 기사의 시각이 아니라)
  const latest = lastFor(articles)
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl('/'), lastModified: latest },
    { url: absoluteUrl('/articles'), lastModified: latest },
    { url: absoluteUrl('/contests'), lastModified: lastFor(articles.filter((a) => a.event)) },
  ]
  const { totalPages } = paginate(articles, 1)
  for (let p = 2; p <= totalPages; p++) entries.push({ url: absoluteUrl(`/articles/page/${p}`) })
  for (const c of getCategories()) {
    const list = articles.filter((a) => a.categorySlug === c.slug)
    if (!list.length) continue // 빈 분류는 제외
    entries.push({ url: absoluteUrl(`/category/${c.slug}`), lastModified: lastFor(list) })
  }
  for (const au of getAuthors()) {
    const list = articles.filter((a) => a.authorSlug === au.slug)
    if (list.length) entries.push({ url: absoluteUrl(`/authors/${au.slug}`), lastModified: lastFor(list) })
  }
  for (const a of articles) entries.push({ url: absoluteUrl(`/articles/${a.slug}`), lastModified: a.modifiedAt })
  for (const d of ['about', 'editorial-policy', 'corrections', 'contact', 'privacy', 'youth-protection']) {
    entries.push({ url: absoluteUrl(`/${d}`) })
  }
  return entries
}
