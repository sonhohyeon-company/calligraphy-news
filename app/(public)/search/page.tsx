import type { Metadata } from 'next'
import { Suspense } from 'react'
import { WithRail } from '@/components/public/Rail'
import { PageTitle } from '@/components/public/parts'
import { SearchClient } from '@/components/public/SearchClient'
import { getCategories, getSite } from '@/lib/content/load'
import { pageMetadata } from '@/lib/seo/metadata'

// 내부 검색 결과는 색인하지 않는다
export function generateMetadata(): Metadata {
  return pageMetadata(getSite(), { title: '기사 검색', path: '/search', noindex: true })
}

export default function SearchPage() {
  return (
    <WithRail>
      <PageTitle title="기사 검색" description="제목, 요약, 본문 앞부분, 작가, 행사명, 주최 기관으로 찾습니다." />
      <div className="pt-6">
        <Suspense fallback={<p>검색 화면을 준비하고 있습니다…</p>}>
          <SearchClient categories={getCategories().map(({ slug, name }) => ({ slug, name }))} />
        </Suspense>
      </div>
    </WithRail>
  )
}
