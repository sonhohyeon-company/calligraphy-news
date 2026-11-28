import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArticleListPage } from '@/components/public/ArticleListPage'
import { getSite, getSummaries, paginate } from '@/lib/content/load'
import { pageMetadata } from '@/lib/seo/metadata'

export const dynamicParams = false

export function generateStaticParams() {
  const { totalPages } = paginate(getSummaries(), 1)
  return Array.from({ length: totalPages - 1 }, (_, i) => ({ page: String(i + 2) }))
}

type Props = { params: Promise<{ page: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = Number((await params).page)
  return pageMetadata(getSite(), { title: `전체 기사 ${page}쪽`, path: `/articles/page/${page}` })
}

export default async function ArticlesPaged({ params }: Props) {
  const page = Number((await params).page)
  if (!Number.isInteger(page) || page < 2) notFound()
  return <ArticleListPage title="전체 기사" items={getSummaries()} page={page} basePath="/articles" />
}
