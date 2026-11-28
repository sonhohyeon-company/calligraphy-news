import { getSite } from '@/lib/content/load'
import { siteCard } from '@/lib/seo/og-card'

// 사이트 기본 공유 그림 (빌드 때 한 번 만들어 정적 파일로)
export const dynamic = 'force-static'

export function GET() {
  return siteCard(getSite())
}
