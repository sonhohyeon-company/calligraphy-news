import { requireEditorPage } from '@/lib/security/auth'
import { formatDateTime } from '@/lib/dates'
import { AdminTitle } from '@/components/admin/ui'
import { TrashActions } from '@/components/admin/TrashActions'

export const metadata = { title: '휴지통' }

export default async function Trash() {
  const { supabase, editor } = await requireEditorPage()
  const { data } = await supabase.from('admin_articles').select('id, slug, title, trashed_at, first_published_at').eq('visibility', 'trashed').order('trashed_at', { ascending: false })
  return (
    <div>
      <AdminTitle title="휴지통" description="지운 기사가 모여 있습니다. ‘복원’을 누르면 기사 목록으로 돌아갑니다." />
      <p className="mb-4 max-w-[60rem] rounded-xl border border-line bg-white px-4 py-3 text-[0.9643rem] leading-relaxed text-muted">
        휴지통의 기사는 독자에게 보이지 않습니다. ‘복원’하면 초안으로 돌아가며 자동으로 다시 발행되지 않습니다. 영구 삭제는 되돌릴 수 없습니다.
      </p>
      {(data ?? []).length === 0 ? (
        <p className="card px-5 py-10 text-center text-muted">휴지통이 비어 있습니다.</p>
      ) : (
        <ul className="card rows overflow-hidden">
          {(data ?? []).map((a) => (
            <li key={a.id} className="grid gap-x-4 gap-y-2 px-5 py-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
              <div className="min-w-0">
                <p className="font-semibold">{a.title || '(제목 없음)'}</p>
                <p className="text-[0.8571rem] text-muted">
                  휴지통 이동 {a.trashed_at ? formatDateTime(a.trashed_at) : ''}{a.first_published_at && ` · 과거 최초 발행 ${formatDateTime(a.first_published_at)}`}
                </p>
              </div>
              <TrashActions id={a.id} slug={a.slug} title={a.title || '(제목 없음)'} canDelete={editor.role === 'admin'} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
