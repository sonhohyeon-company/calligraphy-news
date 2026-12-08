import Link from 'next/link'
import type { Category, Site } from '@/lib/content/schema'
import { SiteHeader as HeaderClient, Masthead } from './SiteHeader'

export function SiteHeader({ site, categories }: { site: Site; categories: Category[] }) {
  const items = [{ href: '/articles', name: '전체기사' }, ...categories.map((c) => ({ href: `/category/${c.slug}`, name: c.name }))]
  return <HeaderClient name={site.name} motto={site.motto} registered={site.registration.status === 'registered'} items={items} />
}

const UNSET = '미정'

/** 판권: 신문의 법정 표시 정보 (홈 첫 화면 포함 모든 페이지 아래) */
export function SiteFooter({ site }: { site: Site }) {
  const r = site.registration
  const registered = r.status === 'registered'
  const info: [string, string][] = [
    ['제호', site.name],
    ['등록번호', registered ? r.number || UNSET : '등록 전'],
    ['등록일', registered ? r.registeredAt || UNSET : '등록 전'],
    ['발행인', site.publisher || UNSET],
    ['편집인', site.editor || UNSET],
    ['청소년보호책임자', site.youthOfficer || UNSET],
    ['발행소', site.address || UNSET],
    ['대표 연락처', site.phone || UNSET],
    ['이메일', site.email || UNSET],
  ]
  const links: [string, string][] = [
    ['/about', '신문 소개'],
    ['/editorial-policy', '편집·윤리 방침'],
    ['/corrections', '정정·반론 요청'],
    ['/contact', '기사 제보'],
    ['/privacy', '개인정보처리방침'],
    ['/youth-protection', '청소년보호정책'],
    ['/contests', '공모전·전시 일정'],
    ['/rss.xml', 'RSS'],
  ]
  return (
    <footer className="mt-20 bg-dark text-white lg:mt-28">
      <div className="wrap py-10 lg:py-14">
        <div className="grid gap-8 md:grid-cols-[2fr_3fr]">
          <div>
            <Masthead name={site.name} compact inverse />
            {!registered && <p className="mt-2 text-[1rem] font-bold text-on-dark-muted">창간 준비 중</p>}
          </div>
          <nav aria-label="신문사 안내">
            <ul className="flex flex-wrap gap-x-6">
              {links.map(([href, label]) => (
                <li key={href}>
                  <Link prefetch={false} href={href} className={`inline-flex min-h-11 min-w-11 items-center text-[1rem] hover:underline focus-visible:outline-white ${href === '/privacy' ? 'font-extrabold' : 'font-semibold'}`}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <dl className="mt-8 grid grid-cols-1 gap-x-10 gap-y-1.5 border-t border-white/25 pt-6 text-[1rem] sm:grid-cols-2 lg:grid-cols-3">
          {info.map(([k, v]) => (
            <div key={k} className="flex min-w-0 flex-wrap gap-x-3">
              <dt className="text-on-dark-muted">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-[1rem] leading-relaxed text-on-dark-muted">
          {site.name}은 광고·협찬·유료 서비스 없이 운영합니다. 기사와 사진의 저작권은 각 저작권자에게 있으며 허락 없이 옮겨 실을 수 없습니다.
        </p>
      </div>
    </footer>
  )
}
