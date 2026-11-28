import { requireEditorPage } from '@/lib/security/auth'
import { AdminTitle } from '@/components/admin/ui'
import { CategoryEditor } from '@/components/admin/SimpleEditors'
import { PublishSettingsButton } from '@/components/admin/ReleaseActions'

export const metadata = { title: '기사 분야' }

export default async function Categories() {
  const { supabase } = await requireEditorPage()
  const { data } = await supabase.from('categories').select('*').order('sort_order')
  return (
    <div className="max-w-[72rem]">
      <AdminTitle title="기사 분야" description="독자 화면 위쪽 메뉴에 나오는 분야입니다. ‘순서’ 숫자가 작을수록 앞에 나옵니다. 기사가 있는 분야는 지울 수 없습니다." />
      <div className="card overflow-hidden">
        <div aria-hidden="true" className="hidden grid-cols-[5rem_11rem_10rem_minmax(0,1fr)_7.5rem] gap-x-2 border-b border-line bg-[#fafbfc] px-4 py-2 text-[0.8571rem] font-semibold text-muted md:grid">
          <span className="text-center">순서</span>
          <span>이름</span>
          <span>주소 (영문)</span>
          <span>설명</span>
          <span />
        </div>
        <ul className="rows">
          {(data ?? []).map((c) => (
            <li key={c.id}><CategoryEditor initial={{ id: c.id, slug: c.slug, name: c.name, description: c.description, sortOrder: c.sort_order }} /></li>
          ))}
          <li className="bg-[#fafbfc]"><CategoryEditor initial={{ slug: '', name: '', description: '', sortOrder: ((data ?? []).at(-1)?.sort_order ?? 0) + 10 }} /></li>
        </ul>
      </div>
      <PublishSettingsButton label="바꾼 분야를 독자 화면에 반영" />
    </div>
  )
}
