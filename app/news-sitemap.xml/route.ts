import { getArticles, getSite } from '@/lib/content/load'
import { buildNewsSitemap } from '@/lib/seo/feeds'

// 예외 경로: Google 뉴스 사이트맵의 '2일 이내' 규칙 때문에 하루 1회 다시 생성한다.
// 데이터는 배포에 포함된 공개 스냅샷에서만 읽는다 (Supabase 조회 없음). next.config 의 outputFileTracingIncludes 참조.
export const revalidate = 86400

export function GET() {
  return new Response(buildNewsSitemap(getSite(), getArticles(), new Date()), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  })
}
