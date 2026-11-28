import { describe, expect, it } from 'vitest'
import { publicArticleSchema, type PublicArticle } from '@/lib/content/schema'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import { articleLd, schemaTypeFor, serializeJsonLd } from '@/lib/seo/structured-data'
import { buildNewsSitemap, buildRss, xmlEscape } from '@/lib/seo/feeds'
import { robotsRules } from '@/lib/seo/robots'
import { articleSeoDescription } from '@/lib/seo/metadata'

const article: PublicArticle = publicArticleSchema.parse({
  id: '00000000-0000-4000-8000-000000000001',
  revisionId: '00000000-0000-4000-8000-000000000002',
  slug: 'test-article',
  title: '제목 </script><script>alert(1)</script> & "따옴표"',
  subtitle: '',
  summary: '요약 & <b>',
  keyPoints: [],
  body: { type: 'doc', content: [] },
  bodyText: '본문',
  categorySlug: 'contests',
  type: 'contest',
  authorSlug: 'newsroom',
  publishedAt: '2026-11-25T01:00:00Z',
  modifiedAt: '2026-11-26T01:00:00Z',
  image: null,
  photos: [],
  sources: [],
  event: null,
  corrections: [],
  tags: [],
  isOriginal: true,
  conflictOfInterest: '',
  seoTitle: '',
  seoDescription: '',
})

// T24: JSON-LD injection 방지·내용 일치
describe('구조화 데이터', () => {
  it('script 탈출 불가', () => {
    const s = serializeJsonLd(articleLd(article, DEFAULT_SITE, null, null))
    expect(s).not.toContain('</script>')
    expect(s).not.toContain('<')
    expect(JSON.parse(s)['@graph'][0].headline).toBe(article.title)
  })
  it('기사 유형·날짜·작성자', () => {
    const ld = articleLd(article, DEFAULT_SITE, { slug: 'newsroom', name: '편집국', title: '', bio: '', links: [] }, { slug: 'contests', name: '공모전', description: '', sortOrder: 1 })
    const n = ld['@graph'][0] as Record<string, unknown>
    expect(n['@type']).toBe('NewsArticle')
    expect(n.datePublished).toBe('2026-11-25T10:00:00+09:00')
    expect(n.dateModified).toBe('2026-11-26T10:00:00+09:00')
    expect(n.inLanguage).toBe('ko-KR')
    expect(n.image).toBeUndefined() // 실제 이미지가 없으면 생략
    expect(schemaTypeFor('column')).toBe('Article')
    expect(schemaTypeFor('artwork')).toBe('Article')
    expect(schemaTypeFor('interview')).toBe('NewsArticle')
  })
  it('검색 설명 기본값은 요약에서', () => {
    expect(articleSeoDescription(article)).toBe('요약 & <b>')
  })
})

// T23: RSS·뉴스 사이트맵
describe('RSS·사이트맵', () => {
  it('XML 이스케이프·안정 GUID', () => {
    const rss = buildRss(DEFAULT_SITE, [article], [])
    expect(rss).toContain('&lt;/script&gt;')
    expect(rss).toContain('&amp; &quot;따옴표&quot;')
    expect(rss).toContain(`<guid isPermaLink="false">${article.id}</guid>`)
    expect(rss).not.toMatch(/<script>/)
    expect(xmlEscape('a\u0001b')).toBe('ab')
  })
  it('뉴스 사이트맵: 2일 경계', () => {
    const at = new Date('2026-11-25T01:00:00Z').getTime()
    const within = buildNewsSitemap(DEFAULT_SITE, [article], new Date(at + 2 * 86400000))
    const after = buildNewsSitemap(DEFAULT_SITE, [article], new Date(at + 2 * 86400000 + 1))
    expect(within).toContain('/articles/test-article')
    expect(after).not.toContain('/articles/test-article')
    expect(buildNewsSitemap(DEFAULT_SITE, [{ ...article, type: 'column' }], new Date(at))).not.toContain('<url>')
  })
})

// T22: 검색·AI 크롤러 정책
describe('robots', () => {
  it('색인 미허용이면 전체 차단', () => {
    expect(robotsRules(false, 'https://x.kr')).toEqual({ rules: [{ userAgent: '*', disallow: '/' }] })
  })
  it('AI 검색은 늘 허용·학습 수집은 늘 차단, 그룹마다 보호 경로', () => {
    const r = robotsRules(true, 'https://x.kr')
    const rules = r.rules as { userAgent: string | string[]; allow?: string; disallow?: string | string[] }[]
    const search = rules.find((g) => Array.isArray(g.userAgent) && g.userAgent.includes('OAI-SearchBot'))!
    const training = rules.find((g) => Array.isArray(g.userAgent) && g.userAgent.includes('GPTBot'))!
    expect(search.allow).toBe('/')
    expect(search.disallow).toContain('/admin')
    expect(training.disallow).toBe('/')
    expect(rules[0]!.disallow).toContain('/api/admin')
    expect(r.sitemap).toEqual(['https://x.kr/sitemap.xml', 'https://x.kr/news-sitemap.xml'])
    expect(JSON.stringify(rules)).not.toContain('ChatGPT-User') // 사용자 요청형 에이전트는 검색 허용 수단이 아님
  })
})
