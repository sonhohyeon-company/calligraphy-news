import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ArticleListPage } from '@/components/public/ArticleListPage'
import { getCategories, getCategory, getSite, getSummaries, paginate } from '@/lib/content/load'
import { pageMetadata } from '@/lib/seo/metadata'

export const dynamicParams = false

export function generateStaticParams() {
  const all = getSummaries()
  return getCategories().flatMap((c) => {
    const { totalPages } = paginate(all.filter((a) => a.categorySlug === c.slug), 1)
    return Array.from({ length: totalPages - 1 }, (_, i) => ({ slug: c.slug, page: String(i + 2) }))
  })
}

type Props = { params: Promise<{ slug: string; page: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, page } = await params
  const c = getCategory(slug)
  if (!c) return {}
  return pageMetadata(getSite(), { title: `${c.name} ${page}쪽`, path: `/category/${slug}/page/${page}` })
}

export default async function CategoryPaged({ params }: Props) {
  const { slug, page } = await params
  const c = getCategory(slug)
  const n = Number(page)
  if (!c || !Number.isInteger(n) || n < 2) notFound()
  return <ArticleListPage title={c.name} items={getSummaries().filter((a) => a.categorySlug === slug)} page={n} basePath={`/category/${slug}`} slug={slug} />
}
