import { requireEditorPage } from '@/lib/security/auth'
import { AdminTitle } from '@/components/admin/ui'
import { AuthorEditor } from '@/components/admin/SimpleEditors'
import { PublishSettingsButton } from '@/components/admin/ReleaseActions'

export const metadata = { title: '기자' }

export default async function Authors() {
  const { supabase } = await requireEditorPage()
  const { data } = await supabase.from('authors').select('*').order('public_name')
  return (
    <div className="max-w-[72rem]">
      <AdminTitle title="기자" description="기사 위에 이름이 나가는 기자입니다. 로그인 계정과는 별개이며, 확인된 경력만 적습니다." />
      <ul className="space-y-4">
        {(data ?? []).map((a) => (
          <li key={a.id} className="card overflow-hidden"><AuthorEditor initial={{ id: a.id, slug: a.slug, publicName: a.public_name, title: a.title, verifiedBio: a.verified_bio, links: a.public_links ?? [], active: a.active, linked: Boolean(a.user_id) }} /></li>
        ))}
        <li>
          <details className="card overflow-hidden">
            <summary className="flex min-h-12 cursor-pointer items-center px-5 font-semibold text-indigo">+ 새 기자 추가</summary>
            <div className="border-t border-line">
              <AuthorEditor initial={{ slug: '', publicName: '', title: '', verifiedBio: '', links: [], active: true, linked: false }} />
            </div>
          </details>
        </li>
      </ul>
      <PublishSettingsButton label="바꾼 기자 정보를 독자 화면에 반영" />
    </div>
  )
}
