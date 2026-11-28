import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { WithRail } from '@/components/public/Rail'
import { ArticleView } from '@/components/public/ArticleView'
import { JsonLd } from '@/components/public/parts'
import { getArticle, getArticles, getAuthor, getCategories, getCategory, getSite, relatedArticles } from '@/lib/content/load'
import { articleMetadata } from '@/lib/seo/metadata'
import { articleLd } from '@/lib/seo/structured-data'

// 공개 기사만 빌드 시 정적 생성. 목록에 없는 주소는 404 (비공개·삭제·초안 포함).
export const dynamicParams = false

export function generateStaticParams() {
  return getArticles().map((a) => ({ slug: a.slug }))
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = getArticle((await params).slug)
  if (!a) return {}
  return articleMetadata(getSite(), a, getAuthor(a.authorSlug)?.name ?? '')
}

export default async function ArticlePage({ params }: Props) {
  const article = getArticle((await params).slug)
  if (!article) notFound()
  const author = getAuthor(article.authorSlug)
  const category = getCategory(article.categorySlug)
  return (
    <WithRail excludeId={article.id}>
      <JsonLd data={articleLd(article, getSite(), author, category)} />
      <ArticleView article={article} author={author} category={category} related={relatedArticles(article)} categories={getCategories()} />
    </WithRail>
  )
}
