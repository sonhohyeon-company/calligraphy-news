'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { formatDateWithWeekday } from '@/lib/dates'
import { subscribeDay } from './client-widgets'

// 머리 (디자인 v9, 신문식): 1면(홈)은 날짜 줄 + 가운데 큰 붓 제호 + 굵은 괘선의 분야 메뉴.
// 안쪽 화면은 한 줄(작은 제호·메뉴·검색). PC 에서 메뉴 줄은 화면 위에 붙어 따라온다 (긴 화면 끝까지).
// 휴대전화: 제호 · 검색·전체 메뉴 단추(전체 화면 창), 아래 분야 줄은 손가락으로 넘김.

type Item = { href: string; name: string }

export function Masthead({ name, compact = false, inverse = false }: { name: string; compact?: boolean; inverse?: boolean }) {
  // 가칭 제호의 붓 글씨(시안). 설정에서 제호가 바뀌면 붓 글꼴 글자로 대신한다.
  if (name === '한국캘리그라피신문') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src="/brand/masthead.webp"
        width={1424}
        height={238}
        alt={name}
        className={`h-auto max-w-full ${compact ? 'w-[min(9.5rem,45vw)]' : 'w-[min(9.5rem,42vw)] md:w-[11rem] lg:w-[12rem]'} ${inverse ? 'invert' : ''}`}
      />
    )
  }
  return <span className={`font-brush leading-none ${compact ? 'text-[1.75rem]' : 'text-[2rem]'}`}>{name}</span>
}

/** 1면 큰 제호 */
function BigMasthead({ name }: { name: string }) {
  if (name === '한국캘리그라피신문') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src="/brand/masthead.webp" width={1424} height={238} alt={name} className="mx-auto h-auto w-[min(32rem,100%)] lg:w-[36rem]" />
    )
  }
  return <span className="font-brush text-[4rem] leading-none">{name}</span>
}

/** 오늘 날짜(한국 시간). 정적 화면이라 브라우저에서만 채우고, 자정이 지나면 바꾼다 */
function Today() {
  return useSyncExternalStore(subscribeDay, () => formatDateWithWeekday(new Date()), () => '')
}

function Icon({ name }: { name: 'menu' | 'search' | 'close' | 'calendar' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      {name === 'menu' && <path d="M4 6h16M4 12h16M4 18h16" />}
      {name === 'search' && (
        <>
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m15.5 15.5 5 5" />
        </>
      )}
      {name === 'close' && <path d="M6 6l12 12M18 6 6 18" />}
      {name === 'calendar' && <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />}
    </svg>
  )
}

function SearchForm({ big = false }: { big?: boolean }) {
  return (
    <form role="search" action="/search" method="get" className={big ? 'grid w-full grid-cols-[minmax(0,1fr)_4.875rem] gap-2' : 'flex h-10 w-full items-center rounded-full bg-mat pl-3 focus-within:outline-2 focus-within:outline-accent'}>
      <label htmlFor={big ? 'sheet-search' : 'head-search'} className="sr-only">기사 검색어</label>
      {!big && (
        <span aria-hidden="true" className="text-muted [&_svg]:size-5">
          <Icon name="search" />
        </span>
      )}
      <input
        id={big ? 'sheet-search' : 'head-search'}
        name="q"
        type="search"
        placeholder="공모전·작가·전시 검색"
        aria-describedby={big ? 'sheet-search-hint' : undefined}
        className={`min-w-0 flex-1 text-ink placeholder:text-muted ${big ? 'h-14 rounded-md border border-line-strong bg-white px-4 text-[1.1875rem]' : 'h-10 bg-transparent px-2 text-[0.9375rem] focus-visible:outline-none'}`}
      />
      <button type="submit" className={big ? 'h-14 rounded-md bg-ink text-[1.125rem] font-bold text-white hover:bg-black' : 'sr-only'}>
        검색
      </button>
    </form>
  )
}

/** 휴대전화 전체 화면 창 (검색·전체 메뉴). 열려도 아래 화면을 밀어내지 않는다. ESC·닫기로 닫힘 */
function Sheet({ id, title, name, dialogRef, children }: { id: string; title: string; name: string; dialogRef: React.RefObject<HTMLDialogElement | null>; children: React.ReactNode }) {
  return (
    <dialog id={id} ref={dialogRef} aria-labelledby={`${id}-title`} className="m-0 h-dvh max-h-none w-full max-w-none bg-white p-0 text-ink backdrop:bg-transparent">
      <div className="flex min-h-full flex-col px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="flex h-14 items-center justify-between border-b border-line">
          <Masthead name={name} compact />
          <button type="button" onClick={() => dialogRef.current?.close()} className="-mr-2 flex size-11 items-center justify-center" aria-label={`${title} 닫기`}>
            <Icon name="close" />
          </button>
        </div>
        <h2 id={`${id}-title`} className="display mt-7 text-[1.75rem]">{title}</h2>
        {children}
      </div>
    </dialog>
  )
}

const EXTRA: Item[] = [
  { href: '/contests', name: '공모전·전시 일정' },
  { href: '/about', name: '신문 소개' },
  { href: '/contact', name: '기사 제보' },
  { href: '/corrections', name: '정정·반론 요청' },
]

export function SiteHeader({ name, motto, registered, items }: { name: string; motto: string; registered: boolean; items: Item[] }) {
  const path = usePathname()
  const searchSheet = useRef<HTMLDialogElement>(null)
  const menuSheet = useRef<HTMLDialogElement>(null)
  const strip = useRef<HTMLUListElement>(null)
  useEffect(() => {
    // 다른 화면으로 가면 열린 창을 닫는다
    searchSheet.current?.close()
    menuSheet.current?.close()
  }, [path])
  useEffect(() => {
    // 분야 줄: 오른쪽에 더 넘길 메뉴가 남아 있을 때만 끝을 흐리게 (끝까지 넘기면 마지막 메뉴도 또렷하게)
    const el = strip.current
    if (!el) return
    const check = () => el.toggleAttribute('data-end', el.scrollLeft + el.clientWidth >= el.scrollWidth - 2)
    check()
    el.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      el.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [])

  const isHome = path === '/'
  const today = Today()
  const current = (href: string) => (href === '/articles' ? path === '/articles' || path.startsWith('/articles/page') : path === href || path.startsWith(`${href}/`))
  const rowLink = 'flex min-h-16 items-center justify-between border-b border-line text-[1.1875rem] font-semibold'
  // 메뉴 글자: 지금 화면은 굵게 + 아래 주홍 선
  const navLink = 'relative flex items-center whitespace-nowrap font-semibold text-[#2b2e33] hover:text-accent aria-[current=page]:text-accent aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-[3px] aria-[current=page]:after:bg-accent'

  return (
    // PC: 머리 전체가 화면 위에 붙고, 1면은 제호판 높이(15.5rem = 날짜 줄 2.5rem + 제호 13rem)만큼 위로 올려 메뉴 줄만 보이게 한다.
    // (메뉴 줄만 sticky 로 두면 머리가 끝나는 곳에서 함께 밀려 올라간다) 제호판 높이를 바꾸면 이 값도 함께 바꾼다
    <header className={`z-40 bg-white lg:sticky lg:bg-transparent ${isHome ? 'lg:-top-[15.5rem]' : 'lg:top-0'}`}>
      {/* 1면: 날짜 줄 + 가운데 큰 붓 제호 + 표어 (PC·태블릿) */}
      {isHome && (
        <div className="wrap hidden md:block">
          <div className="flex items-center justify-between border-b border-line py-2 text-[0.875rem] text-muted lg:h-10 lg:py-0">
            <span className="min-w-[12rem]">{today}</span>
            {!registered && <span className="font-semibold text-accent">창간 준비 중</span>}
            <span className="flex min-w-[12rem] justify-end gap-4">
              <Link prefetch={false} href="/about" className="hover:text-ink">신문 소개</Link>
              <Link prefetch={false} href="/contact" className="hover:text-ink">기사 제보</Link>
            </span>
          </div>
          <div className="py-7 text-center lg:flex lg:h-[13rem] lg:flex-col lg:items-center lg:justify-center lg:py-0">
            <Link prefetch={false} href="/" aria-label={`${name} 첫 화면`} className="inline-block">
              <BigMasthead name={name} />
            </Link>
            <p className="mt-3 text-[0.9375rem] tracking-[0.2em] text-muted">{motto}</p>
          </div>
        </div>
      )}

      {/* 메뉴 줄: 1면은 굵은 위 괘선, 안쪽 화면은 작은 제호와 함께. PC 에서 위에 붙어 따라온다 */}
      <div className={`bg-white/95 backdrop-blur-sm ${isHome ? 'md:border-t-0' : ''} border-b border-line`}>
        <div className={`wrap flex min-h-14 flex-wrap items-center gap-x-4 md:gap-x-6 lg:gap-x-8 ${isHome ? 'md:border-t-[3px] md:border-ink' : ''}`}>
          <Link prefetch={false} href="/" aria-label={`${name} 첫 화면`} className={`flex shrink-0 items-center py-3 ${isHome ? 'md:hidden' : ''}`}>
            <Masthead name={name} />
          </Link>
          <nav aria-label="주요 메뉴" className="hidden lg:flex">
            <ul className="flex flex-wrap gap-x-8">
              {items.map((it) => (
                <li key={it.href} className="flex">
                  <Link prefetch={false} href={it.href} aria-current={current(it.href) ? 'page' : undefined} className={`${navLink} min-h-14 text-[1.0625rem]`}>
                    {it.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link prefetch={false} href="/contests" aria-current={current('/contests') ? 'page' : undefined} className={`${navLink} ml-auto hidden min-h-14 gap-1.5 text-[1rem] text-accent lg:flex [&_svg]:size-5`}>
            <Icon name="calendar" />
            공모전·전시 일정
          </Link>
          <div className="hidden w-[min(13rem,100%)] lg:block">
            <SearchForm />
          </div>
          <div className="-mr-2 ml-auto flex shrink-0 items-center lg:hidden">
            <button type="button" className="flex size-11 items-center justify-center" aria-label="기사 검색" aria-haspopup="dialog" aria-controls="search-sheet" onClick={() => {
                searchSheet.current?.showModal()
                document.getElementById('sheet-search')?.focus()
              }}>
              <Icon name="search" />
            </button>
            <button type="button" className="flex size-11 items-center justify-center" aria-label="전체 메뉴" aria-haspopup="dialog" aria-controls="menu-sheet" onClick={() => {
                menuSheet.current?.showModal()
                menuSheet.current?.querySelector<HTMLButtonElement>('button')?.focus() // 첫 초점은 닫기: 열자마자 닫을 수 있게
              }}>
              <Icon name="menu" />
            </button>
          </div>
        </div>
      </div>

      {/* 휴대전화·태블릿: 분야 줄 (손가락으로 넘김) */}
      <nav aria-label="분야 메뉴" className="border-b border-line lg:hidden">
        <ul ref={strip} className="strip wrap gap-6 [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] data-end:[mask-image:none]">
          {items.map((it) => (
            <li key={it.href} className="flex">
              <Link prefetch={false} href={it.href} aria-current={current(it.href) ? 'page' : undefined} className={`${navLink} min-h-11 min-w-11 justify-center text-[0.9688rem]`}>
                {it.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <Sheet id="search-sheet" title="기사 검색" name={name} dialogRef={searchSheet}>
        <div className="pt-4">
          <SearchForm big />
          <p id="sheet-search-hint" className="sr-only">공모전 이름, 작가 이름, 전시 제목으로 찾을 수 있습니다.</p>
        </div>
        <h3 className="mt-10 border-b border-ink pb-2 text-[1rem] font-bold text-muted">분야별 기사</h3>
        <ul>
          {items.map((it) => (
            <li key={`s-${it.href}`}>
              <Link prefetch={false} href={it.href} className={rowLink}>
                {it.name}
                <span aria-hidden="true" className="chev" />
              </Link>
            </li>
          ))}
        </ul>
      </Sheet>

      <Sheet id="menu-sheet" title="전체 메뉴" name={name} dialogRef={menuSheet}>
        <ul className="mt-4 border-t border-ink">
          {[...items, ...EXTRA].map((it) => (
            <li key={`m-${it.href}`}>
              <Link prefetch={false} href={it.href} aria-current={current(it.href) ? 'page' : undefined} className={`${rowLink} aria-[current=page]:text-accent`}>
                {it.name}
                <span aria-hidden="true" className="chev" />
              </Link>
            </li>
          ))}
        </ul>
        {!registered && <p className="mt-6 text-[0.9375rem] text-muted">창간 준비 중입니다.</p>}
      </Sheet>
    </header>
  )
}
