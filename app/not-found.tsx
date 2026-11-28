import Link from 'next/link'
import { SiteFooter, SiteHeader } from '@/components/public/SiteChrome'
import { getCategories, getSite } from '@/lib/content/load'

export default function NotFound() {
  const site = getSite()
  return (
    <>
      <SiteHeader site={site} categories={getCategories()} />
      <main id="main" className="wrap flex min-h-[60svh] items-center py-12"><div className="w-full max-w-[47.5rem] border-t-[3px] border-ink pt-8">
        <p className="font-serif text-[1rem] font-bold text-accent">404</p>
        <h1 className="display mt-1 text-[2rem] leading-tight md:text-[2.5rem]">찾는 페이지가 없습니다</h1>
        <p className="mt-4 max-w-[38rem] text-[1.125rem] leading-relaxed text-muted">
          주소가 바뀌었거나 더 이상 공개되지 않는 기사입니다. 아래에서 다시 찾아보세요.
        </p>
        <p className="mt-7 flex flex-wrap gap-2">
          <Link prefetch={false} href="/" className="btn btn-ink">첫 화면으로</Link>
          <Link prefetch={false} href="/articles" className="btn">전체 기사</Link>
          <Link prefetch={false} href="/search" className="btn">기사 검색</Link>
        </p>
      </div></main>
      <SiteFooter site={site} />
    </>
  )
}
