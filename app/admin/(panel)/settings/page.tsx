import { requireEditorPage } from '@/lib/security/auth'
import { loadSiteSettings } from '@/lib/admin/site-settings'
import { AdminTitle, Notice } from '@/components/admin/ui'
import { SettingsForm } from '@/components/admin/SettingsForm'

export const metadata = { title: '신문 이름·소개' }

export default async function Settings() {
  const { supabase, editor } = await requireEditorPage()
  const s = await loadSiteSettings(supabase)
  return (
    <div className="max-w-[80rem]">
      <AdminTitle title="신문 이름·소개" description="독자 화면 맨 위 제호와, 검색 결과에 나오는 신문 설명입니다." />
      {editor.role !== 'admin' && <Notice tone="warn">신문사 정보는 발행인(관리자) 계정만 바꿀 수 있습니다. 내용 확인만 가능합니다.</Notice>}
      <div className="mt-4 first:mt-0"><SettingsForm section="basic" initial={s.site} version={s.version} canEdit={editor.role === 'admin'} /></div>
    </div>
  )
}
