import { SiteFooter, SiteHeader } from '@/components/public/SiteChrome'
import { getCategories, getSite } from '@/lib/content/load'

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  const site = getSite()
  return (
    <>
      <a href="#main" className="skip-link">본문 바로가기</a>
      <SiteHeader site={site} categories={getCategories()} />
      <main id="main" tabIndex={-1} className="wrap outline-none">
        {children}
      </main>
      <SiteFooter site={site} />
    </>
  )
}
