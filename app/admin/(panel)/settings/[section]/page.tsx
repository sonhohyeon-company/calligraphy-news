import { notFound } from 'next/navigation'
import { requireEditorPage } from '@/lib/security/auth'
import { loadSiteSettings } from '@/lib/admin/site-settings'
import { AdminTitle, Notice } from '@/components/admin/ui'
import { SettingsForm } from '@/components/admin/SettingsForm'

// 신문사 정보의 나머지 주제 화면 (신문 이름·소개는 /admin/settings)
const SECTIONS = {
  registration: { title: '등록 정보', description: '인터넷신문 법정 표시입니다. 독자 화면의 모든 페이지 아래에 나옵니다. 확정되지 않은 칸은 비워 두면 ‘미정’으로 보입니다.' },
  pages: { title: '안내 문서', description: '독자 화면 아래 링크로 열리는 문서 6가지입니다. 고칠 문서를 눌러 펼치세요.' },
} as const

type Props = { params: Promise<{ section: string }> }

export async function generateMetadata({ params }: Props) {
  const s = SECTIONS[(await params).section as keyof typeof SECTIONS]
  return { title: s?.title ?? '신문사 정보' }
}

export default async function SettingsSectionPage({ params }: Props) {
  const key = (await params).section
  if (!(key in SECTIONS)) notFound()
  const meta = SECTIONS[key as keyof typeof SECTIONS]
  const { supabase, editor } = await requireEditorPage()
  const s = await loadSiteSettings(supabase)
  return (
    <div className="max-w-[80rem]">
      <AdminTitle title={meta.title} description={meta.description} />
      {editor.role !== 'admin' && <Notice tone="warn">신문사 정보는 발행인(관리자) 계정만 바꿀 수 있습니다. 내용 확인만 가능합니다.</Notice>}
      <div className="mt-4 first:mt-0"><SettingsForm section={key as keyof typeof SECTIONS} initial={s.site} version={s.version} canEdit={editor.role === 'admin'} /></div>
    </div>
  )
}
