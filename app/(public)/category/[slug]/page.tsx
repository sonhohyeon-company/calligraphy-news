import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArticleListPage } from '@/components/public/ArticleListPage'
import { JsonLd } from '@/components/public/parts'
import { getCategories, getCategory, getSite, getSummaries } from '@/lib/content/load'
import { pageMetadata } from '@/lib/seo/metadata'
import { breadcrumbLd } from '@/lib/seo/structured-data'

export const dynamicParams = false

export function generateStaticParams() {
  return getCategories().map((c) => ({ slug: c.slug }))
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = getCategory((await params).slug)
  if (!c) return {}
  const empty = !getSummaries().some((a) => a.categorySlug === c.slug)
  return pageMetadata(getSite(), { title: c.name, description: `${c.description ? `${c.description}. ` : ''}${getSite().name}의 ${c.name} 기사를 최신순으로 모았습니다.`, path: `/category/${c.slug}`, noindex: empty })
}

export default async function CategoryPage({ params }: Props) {
  const c = getCategory((await params).slug)
  if (!c) notFound()
  const hasSchedule = c.slug === 'contests' || c.slug === 'exhibitions'
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', ...breadcrumbLd([{ name: '홈', path: '/' }, { name: c.name, path: `/category/${c.slug}` }]) }} />
      <ArticleListPage
        title={c.name}
        description={c.description}
        items={getSummaries().filter((a) => a.categorySlug === c.slug)}
        page={1}
        basePath={`/category/${c.slug}`}
        slug={c.slug}
        extra={hasSchedule ? <Link prefetch={false} href="/contests" className="btn btn-sm rounded-full">공모전·전시 일정표</Link> : undefined}
      />
    </>
  )
}
