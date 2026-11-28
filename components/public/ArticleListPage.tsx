import Link from 'next/link'
import { getCategories, paginate } from '@/lib/content/load'
import type { ArticleSummary } from '@/lib/content/schema'
import { ArticleRow, PageTitle, Pagination } from './parts'
import { WithRail } from './Rail'

// 전체기사·분야 목록 (신문식): 명조 분야 이름 + 굵은 괘선 → 기사 줄(분야·날짜 / 제목 / 요약 / 사진) → 오른쪽 칸(일정·최신)
export function ArticleListPage({
  title,
  description,
  items,
  page,
  basePath,
  extra,
}: {
  title: string
  description?: string
  items: ArticleSummary[]
  page: number
  basePath: string
  /** 분야 주소 (지금은 표시에 쓰지 않음) */
  slug?: string
  extra?: React.ReactNode
}) {
  const { items: pageItems, totalPages } = paginate(items, page)
  const catBySlug = new Map(getCategories().map((c) => [c.slug, c]))
  return (
    <WithRail>
      <PageTitle
        title={page > 1 ? `${title} (${page}쪽)` : title}
        description={description}
        meta={
          <>
            <p className="text-[0.875rem] font-medium text-muted">
              모두 {items.length}건{totalPages > 1 && ` · ${page}/${totalPages}쪽`}
            </p>
            {extra}
          </>
        }
      />
      {pageItems.length === 0 ? (
        <p className="pt-8 text-[1.0625rem]">
          아직 기사가 없습니다. <Link prefetch={false} href="/articles" className="link">전체기사 보기</Link>
        </p>
      ) : (
        <div className="rule-list">{pageItems.map((a) => <ArticleRow key={a.id} a={a} category={catBySlug.get(a.categorySlug)} headingLevel={2} />)}</div>
      )}
      <Pagination page={page} totalPages={totalPages} basePath={basePath} />
    </WithRail>
  )
}
