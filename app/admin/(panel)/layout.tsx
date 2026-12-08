import Link from 'next/link'
import { Masthead } from '@/components/public/SiteHeader'
import { AdminMobileBar, AdminSidebar } from '@/components/admin/AdminNav'
import { requireEditorPage } from '@/lib/security/auth'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import { signOut } from '../actions'

const out = (d: string) => (
  <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0 opacity-80" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
)

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const { editor, supabase } = await requireEditorPage()
  const { data: settings } = await supabase.from('site_settings').select('data').eq('id', 1).single()
  const siteName = ((settings?.data as { name?: string })?.name) || DEFAULT_SITE.name
  const brand = (
    <Link href="/admin" className="flex items-center gap-2.5 px-1 py-1 text-white" aria-label="편집국 첫 화면">
      <span className="[&_img]:h-[1.75rem]">
        <Masthead name={siteName} compact inverse />
      </span>
      <span className="shrink-0 whitespace-nowrap rounded border border-white/30 px-1.5 py-px text-[0.8571rem] font-semibold text-white/85">편집국</span>
    </Link>
  )
  const footer = (
    <div className="text-[0.9643rem] text-[#c3c8d0]">
      <p className="flex items-center gap-2.5 px-3 pb-2">
        <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-white/10 text-[0.8571rem] font-bold text-white">
          {editor.displayName.slice(0, 1)}
        </span>
        <span className="font-semibold text-white">{editor.displayName}</span>
      </p>
      <Link href="/" target="_blank" className="flex min-h-10 items-center gap-2.5 rounded-lg px-3 hover:bg-white/[0.06] hover:text-white">
        {out('M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5')}
        독자 화면 보기 <span className="sr-only">(새 창)</span>
      </Link>
      <form action={signOut}>
        <button type="submit" className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-3 hover:bg-white/[0.06] hover:text-white">
          {out('M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l4-4-4-4M14 12H4')}
          로그아웃
        </button>
      </form>
    </div>
  )
  return (
    <>
      <a href="#admin-main" className="skip-link">본문 바로가기</a>
      <AdminMobileBar brand={brand} footer={footer} />
      {/* 편집국: 먹색 메뉴 + 회색 책상 위 흰 지면. 화면마다 폭은 각 화면이 정한다 */}
      <div className="flex min-h-dvh bg-[#f3f4f6] [--color-accent:var(--color-indigo)]">
        <AdminSidebar brand={brand} footer={footer} />
        <main id="admin-main" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-16 pt-5 outline-none md:px-7 lg:pt-7">
          <div className="mx-auto max-w-[96rem]">{children}</div>
        </main>
      </div>
    </>
  )
}
