import type { MetadataRoute } from 'next'

// robots.txt 는 접근 통제 수단이 아니다. 관리자·초안은 인증·RLS·Storage 정책으로 보호한다.
// 특정 User-agent 그룹은 '*' 그룹 규칙을 상속하지 않으므로 보호 경로를 그룹마다 명시한다.

export const PROTECTED_PATHS = ['/admin', '/api/admin', '/preview', '/search']

/** AI 검색(답변에 출처로 인용) 크롤러: 2026-11-26 각 업체 공식 문서 확인 (OpenAI, Anthropic). Perplexity 는 구현 시 재확인 */
export const AI_SEARCH_BOTS = ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot']
/** AI 학습 수집 크롤러/제어 토큰. Google-Extended·Applebot-Extended 는 검색 노출과 무관한 학습 제어 토큰 */
export const AI_TRAINING_BOTS = ['GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', 'Meta-ExternalAgent', 'Bytespider']

// 발행인 결정(2026-11-28): AI 검색(출처 인용)은 늘 허용, AI 학습용 수집은 늘 차단. 설정 화면에서 바꾸지 않는다
export function robotsRules(indexable: boolean, siteUrl: string): MetadataRoute.Robots {
  const rules: MetadataRoute.Robots['rules'] = [
    { userAgent: '*', allow: '/', disallow: PROTECTED_PATHS },
    { userAgent: AI_SEARCH_BOTS, allow: '/', disallow: PROTECTED_PATHS },
    { userAgent: AI_TRAINING_BOTS, disallow: '/' },
  ]
  // 창간 준비·미리보기·도메인 미확정: 수집은 막지 않고 모든 화면의 noindex(X-Robots-Tag 헤더·robots 메타)로 색인을 막는다.
  // robots.txt 로 막으면 검색엔진이 noindex 를 읽지 못해, 밖에서 링크된 주소가 검색 결과에 남을 수 있다 (Google 검색 센터 안내).
  // 사이트맵은 운영(색인 허용) 때만 알린다
  if (!indexable) return { rules }
  return { rules, sitemap: [`${siteUrl}/sitemap.xml`, `${siteUrl}/news-sitemap.xml`] }
}
