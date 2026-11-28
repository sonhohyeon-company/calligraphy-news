import { ARTICLE_TYPE_LABEL, type Author, type Category, type PublicArticle, type Site } from '../content/schema'
import { absoluteUrl, SITE_URL } from '../env'
import { toKstIso } from '../dates'
import { articleSeoDescription } from './metadata'

// JSON-LD 생성. 화면에 실제로 보이는 값만 사용한다.

/** <script> 탈출 방지 직렬화: <, >, &, U+2028/2029 이스케이프 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/[\u2028\u2029]/g, (c) => (c === '\u2028' ? '\\u2028' : '\\u2029'))
}

const ORG_ID = `${SITE_URL}/#organization`
const WEBSITE_ID = `${SITE_URL}/#website`
// 신문 표식: app/icon.png (제호 붓글씨 ‘한’ 낙관, 512×512)
const LOGO = { '@type': 'ImageObject', url: absoluteUrl('/icon.png'), width: 512, height: 512 }

export function organizationLd(site: Site) {
  return {
    '@type': 'NewsMediaOrganization',
    '@id': ORG_ID,
    name: site.name,
    alternateName: site.nameEn || undefined,
    url: absoluteUrl('/'),
    logo: LOGO,
    description: site.description,
    ...(site.sameAs.length ? { sameAs: site.sameAs } : {}),
    ...(site.email ? { email: site.email } : {}),
    publishingPrinciples: absoluteUrl('/editorial-policy'),
    correctionsPolicy: absoluteUrl('/corrections'),
  }
}

export function websiteLd(site: Site) {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: site.name,
    url: absoluteUrl('/'),
    inLanguage: 'ko-KR',
    publisher: { '@id': ORG_ID },
  }
}

export function homeLd(site: Site) {
  return { '@context': 'https://schema.org', '@graph': [organizationLd(site), websiteLd(site)] }
}

export function personLd(author: Author) {
  return {
    '@type': 'Person',
    '@id': absoluteUrl(`/authors/${author.slug}#person`),
    name: author.name,
    url: absoluteUrl(`/authors/${author.slug}`),
    ...(author.title ? { jobTitle: author.title } : {}),
    ...(author.bio ? { description: author.bio } : {}),
    ...(author.links.length ? { sameAs: author.links.map((l) => l.url) } : {}),
  }
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  }
}

/** 뉴스·공모전·전시·인터뷰 = NewsArticle, 칼럼·작품 해설 = Article */
export function schemaTypeFor(type: PublicArticle['type']): 'NewsArticle' | 'Article' {
  return type === 'column' || type === 'artwork' ? 'Article' : 'NewsArticle'
}

export function articleLd(article: PublicArticle, site: Site, author: Author | null, category: Category | null) {
  const url = absoluteUrl(`/articles/${article.slug}`)
  const node = {
    '@type': schemaTypeFor(article.type),
    '@id': `${url}#article`,
    headline: article.title,
    description: articleSeoDescription(article), // 검색 설명(meta description)과 같은 값
    mainEntityOfPage: url,
    url,
    datePublished: toKstIso(article.publishedAt),
    dateModified: toKstIso(article.modifiedAt),
    inLanguage: 'ko-KR',
    articleSection: category?.name ?? ARTICLE_TYPE_LABEL[article.type],
    // 사진이 없는 기사는 공유 카드(1200×630, 빌드 때 만든 정적 그림)로 대신한다
    image: [absoluteUrl(article.image ? (article.image.large?.src ?? article.image.body.src) : `/og/articles/${article.slug}.jpg`)],
    author: author ? [{ '@type': 'Person', name: author.name, url: absoluteUrl(`/authors/${author.slug}`) }] : undefined,
    publisher: { '@type': 'NewsMediaOrganization', '@id': ORG_ID, name: site.name, url: absoluteUrl('/'), logo: LOGO },
    isPartOf: { '@id': WEBSITE_ID },
    ...(article.tags.length ? { keywords: article.tags.join(', ') } : {}),
  }
  const crumbs = [{ name: '홈', path: '/' }]
  if (category) crumbs.push({ name: category.name, path: `/category/${category.slug}` })
  crumbs.push({ name: article.title, path: `/articles/${article.slug}` })
  return { '@context': 'https://schema.org', '@graph': [node, breadcrumbLd(crumbs)] }
}
