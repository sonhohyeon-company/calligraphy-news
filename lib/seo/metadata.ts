import type { Metadata } from 'next'
import type { PublicArticle, Site } from '../content/schema'
import { absoluteUrl, indexingAllowed } from '../env'
import { toKstIso } from '../dates'
import { truncateText } from '../content/body'

// 공유 미리보기 그림: 빌드 때 만든 1200×630 카드 (lib/seo/og-card.tsx)
export const DEFAULT_OG_IMAGE = { url: '/og-default.jpg', width: 1200, height: 630, alt: '한국캘리그라피신문 제호' }

// 페이지별 alternates 가 루트 설정을 덮어쓰므로 RSS 자동 발견 링크를 함께 넣는다
const RSS = { 'application/rss+xml': [{ url: '/rss.xml', title: 'RSS' }] }

export function robotsMeta(): Metadata['robots'] {
  return indexingAllowed()
    ? { index: true, follow: true, 'max-image-preview': 'large' }
    : { index: false, follow: false }
}

/** 기사 SEO 기본값: 미입력이면 실제 기사 데이터에서 만든다 */
export function articleSeoTitle(a: Pick<PublicArticle, 'seoTitle' | 'title'>) {
  return a.seoTitle.trim() || a.title
}
export function articleSeoDescription(a: Pick<PublicArticle, 'seoDescription' | 'summary' | 'bodyText'>) {
  return a.seoDescription.trim() || truncateText(a.summary || a.bodyText, 150)
}

export function pageMetadata(site: Site, opts: { title: string; description?: string; path: string; noindex?: boolean }): Metadata {
  const url = absoluteUrl(opts.path)
  const description = opts.description ?? site.description
  return {
    title: opts.title,
    description,
    alternates: { canonical: url, types: RSS },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      siteName: site.name,
      title: opts.title,
      description,
      url,
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', title: opts.title, description, images: [DEFAULT_OG_IMAGE.url] },
    ...(opts.noindex ? { robots: { index: false, follow: true } } : {}),
  }
}

export function articleMetadata(site: Site, a: PublicArticle, authorName: string): Metadata {
  const url = absoluteUrl(`/articles/${a.slug}`)
  const title = articleSeoTitle(a)
  const description = articleSeoDescription(a)
  const image = { url: `/og/articles/${a.slug}.jpg`, width: 1200, height: 630, alt: a.image?.alt || title }
  return {
    title,
    description,
    authors: [{ name: authorName, url: absoluteUrl(`/authors/${a.authorSlug}`) }],
    alternates: { canonical: url, types: RSS },
    openGraph: {
      type: 'article',
      locale: 'ko_KR',
      siteName: site.name,
      title,
      description,
      url,
      images: [image],
      publishedTime: toKstIso(a.publishedAt),
      modifiedTime: toKstIso(a.modifiedAt),
      authors: [absoluteUrl(`/authors/${a.authorSlug}`)],
      tags: a.tags,
    },
    twitter: { card: 'summary_large_image', title, description, images: [image.url] },
  }
}
