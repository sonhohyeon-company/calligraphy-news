'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

import { Icon } from './Icon'
import { NAV_GROUPS, START, type NavItem } from './nav-groups'

// 편집국 메뉴: 하는 일별로 묶는다. PC 는 왼쪽 먹색 판에 늘 펼쳐 두고, 휴대전화는 ‘메뉴’를 누르면 전체 화면으로 연다.
const ALL = [START, { href: '/admin/articles/new', label: '새 기사 쓰기', desc: '' }, ...NAV_GROUPS.flatMap((g) => g.items)]

/** 지금 화면에 해당하는 메뉴: 가장 길게 맞는 주소 (기사 고치기 화면은 ‘기사 목록’) */
function useCurrent() {
  const path = usePathname()
  return ALL.filter((i) => path === i.href || (i.href !== '/admin' && path.startsWith(`${i.href}/`))).sort((a, b) => b.href.length - a.href.length)[0]?.href
}

function NavList({ big = false }: { big?: boolean }) {
  const current = useCurrent()
  const link = (it: NavItem) => (
    <Link
      href={it.href}
      aria-current={current === it.href ? 'page' : undefined}
      className={`relative flex items-center gap-3 rounded-lg px-3 text-[#c3c8d0] transition-colors hover:bg-white/[0.06] hover:text-white aria-[current=page]:bg-white/[0.1] aria-[current=page]:text-white aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-2 aria-[current=page]:before:left-0 aria-[current=page]:before:w-[3px] aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-[#e8735c] ${big ? 'min-h-14 py-2' : 'min-h-10'}`}
    >
      {it.icon && <Icon name={it.icon} className={big ? 'size-6 opacity-90' : 'size-[1.15rem] opacity-90'} />}
      <span className="min-w-0">
        <span className={`block font-medium ${big ? 'text-[1.125rem]' : 'text-[1rem]'}`}>{it.label}</span>
        {big && it.desc && <span className="block text-[0.9286rem] leading-snug text-[#9aa0aa]">{it.desc}</span>}
      </span>
    </Link>
  )
  return (
    <div className="space-y-5">
      <ul>
        <li>{link(ALL[0]!)}</li>
      </ul>
      {NAV_GROUPS.map((g) => (
        <section key={g.title} aria-labelledby={`nav-${g.title}${big ? '-m' : ''}`}>
          <h2 id={`nav-${g.title}${big ? '-m' : ''}`} className="px-3 pb-1.5 text-[0.8571rem] font-semibold text-[#8a909a]">
            {g.title}
          </h2>
          <ul className="space-y-0.5">
            {g.items.map((it) => (
              <li key={it.href}>{link(it)}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** PC 왼쪽 메뉴 (64rem 이상): 먹색 판 */
export function AdminSidebar({ brand, footer }: { brand: React.ReactNode; footer: React.ReactNode }) {
  return (
    <aside className="hidden w-[15rem] shrink-0 bg-dark lg:block">
      <div className="sticky top-0 flex h-dvh flex-col overflow-y-auto px-3 pb-4 pt-5">
        {brand}
        <Link href="/admin/articles/new" className="btn btn-seal mt-5 w-full">
          <Icon name="pen" />
          새 기사 쓰기
        </Link>
        <nav aria-label="편집국 메뉴" className="mt-6">
          <NavList />
        </nav>
        <div className="mt-auto border-t border-white/10 pt-4">{footer}</div>
      </div>
    </aside>
  )
}

/** 휴대전화 위쪽 줄 + 전체 화면 메뉴 */
export function AdminMobileBar({ brand, footer }: { brand: React.ReactNode; footer: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const path = usePathname()
  useEffect(() => ref.current?.close(), [path])
  return (
    <header className="sticky top-0 z-30 flex min-h-14 items-center justify-between gap-3 bg-dark px-4 lg:hidden">
      {brand}
      <button
        type="button"
        className="btn btn-sm border-white/25 bg-transparent text-white hover:border-white/50 hover:bg-white/10"
        aria-haspopup="dialog"
        aria-controls="admin-menu"
        onClick={() => {
          ref.current?.showModal()
          ref.current?.querySelector<HTMLAnchorElement>('nav a')?.focus()
        }}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
        메뉴
      </button>
      <dialog id="admin-menu" ref={ref} aria-label="편집국 메뉴" className="m-0 h-dvh max-h-none w-full max-w-none bg-dark p-0 text-white backdrop:bg-transparent">
        <div className="px-4 pb-10">
          <div className="flex min-h-14 items-center justify-between border-b border-white/10">
            <p className="text-[1.125rem] font-bold">편집국 메뉴</p>
            <button type="button" className="btn btn-sm border-white/25 bg-transparent text-white hover:bg-white/10" onClick={() => ref.current?.close()}>
              닫기
            </button>
          </div>
          <Link href="/admin/articles/new" className="btn btn-seal mt-5 min-h-12 w-full text-[1.0714rem]">
            <Icon name="pen" />
            새 기사 쓰기
          </Link>
          <nav aria-label="편집국 메뉴" className="mt-6">
            <NavList big />
          </nav>
          <div className="mt-8 border-t border-white/10 pt-4">{footer}</div>
        </div>
      </dialog>
    </header>
  )
}
