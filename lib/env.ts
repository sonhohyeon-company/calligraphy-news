// 공개 사이트 환경 설정. 서버(빌드)와 next.config 양쪽에서 사용한다.

const rawSiteUrl = (process.env.NEXT_PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '')

/** 운영 도메인이 확정되어 환경변수로 들어온 경우만 true */
export const SITE_URL_CONFIGURED = /^https:\/\/[^/]+$/.test(rawSiteUrl)
/** canonical·OG·RSS·사이트맵의 단일 기준 URL. 미확정이면 로컬 주소(색인 금지 상태) */
export const SITE_URL = rawSiteUrl || 'http://localhost:3000'

export const CONTENT_DIR = process.env.CONTENT_DIR || 'content/published'
export const IS_SAMPLE_CONTENT = CONTENT_DIR.includes('samples')

/**
 * 검색 색인 허용 여부. 모두 충족해야 index:
 * 운영자 승인(SITE_INDEXING=allow) + HTTPS 운영 도메인 확정 + 샘플 아님 + (Vercel이면 production 배포)
 */
export function indexingAllowed(): boolean {
  if (process.env.SITE_INDEXING !== 'allow') return false
  if (!SITE_URL_CONFIGURED || IS_SAMPLE_CONTENT) return false
  const vercelEnv = process.env.VERCEL_ENV
  return !vercelEnv || vercelEnv === 'production'
}

export function absoluteUrl(path: string): string {
  return SITE_URL + (path.startsWith('/') ? path : `/${path}`)
}
