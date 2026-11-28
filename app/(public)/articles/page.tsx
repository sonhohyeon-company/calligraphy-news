import type { Metadata } from 'next'
import { ArticleListPage } from '@/components/public/ArticleListPage'
import { getSite, getSummaries } from '@/lib/content/load'
import { pageMetadata } from '@/lib/seo/metadata'

export function generateMetadata(): Metadata {
  return pageMetadata(getSite(), { title: '전체 기사', path: '/articles' })
}

export default function ArticlesPage() {
  return <ArticleListPage title="전체 기사" description="최신 순으로 모든 기사를 봅니다." items={getSummaries()} page={1} basePath="/articles" />
}
