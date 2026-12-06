import { notFound } from 'next/navigation'
import { getArticle, getArticles, getAuthor, getCategory, getSite } from '@/lib/content/load'
import { articleCard } from '@/lib/seo/og-card'

// 기사별 공유 그림 /og/articles/{주소}.jpg (빌드 때 공개 기사마다 한 장씩 만들어 정적 파일로)
export const dynamic = 'force-static'
export const dynamicParams = false

export function generateStaticParams() {
  return getArticles().map((a) => ({ file: `${a.slug}.jpg` }))
}

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const a = getArticle((await params).file.replace(/\.jpg$/, ''))
  if (!a) notFound()
  return articleCard(a, getCategory(a.categorySlug), getAuthor(a.authorSlug)?.name ?? '', getSite().name)
}
