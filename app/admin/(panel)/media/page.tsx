import { requireEditorPage } from '@/lib/security/auth'
import type { MediaRow } from '@/lib/admin/revision'
import { allRows } from '@/lib/admin/batch'
import { AdminTitle } from '@/components/admin/ui'
import { MediaLibrary } from '@/components/admin/MediaLibrary'

export const metadata = { title: '사진 보관함' }

export default async function MediaPage({ searchParams }: { searchParams: Promise<{ q?: string; unused?: string }> }) {
  const { q, unused } = await searchParams
  const { supabase } = await requireEditorPage()
  let query = supabase.from('media').select('*').order('created_at', { ascending: false }).limit(200)
  const term = q?.trim().replace(/[%,()]/g, '')
  if (term) query = query.or(`original_name.ilike.%${term}%,caption.ilike.%${term}%,artwork_title.ilike.%${term}%,artist.ilike.%${term}%`)
  const [{ data: media }, revs] = await Promise.all([
    query,
    // ponytail: 사용처를 전체 리비전에서 세는 단순 방식(1000행씩 끝까지). 기사 수천 건이면 DB 함수로 옮긴다.
    allRows((from, to) => supabase.from('article_revisions').select('article_id, representative_media_id, photos').order('id').range(from, to)),
  ])
  const usage = new Map<string, Set<string>>()
  for (const r of revs) {
    const ids = [r.representative_media_id, ...((r.photos ?? []) as { mediaId: string }[]).map((p) => p.mediaId)].filter(Boolean) as string[]
    for (const id of ids) usage.set(id, (usage.get(id) ?? new Set()).add(r.article_id))
  }
  let rows = (media ?? []) as MediaRow[]
  if (unused === '1') rows = rows.filter((m) => !usage.has(m.id))
  const totalMb = rows.reduce((s, m) => s + m.size_bytes, 0) / 1024 / 1024
  return (
    <div>
      <AdminTitle title="사진 보관함" description="기사에 올린 사진이 모여 있습니다. 사진을 새로 올리는 것은 기사 쓰기 화면에서 합니다." />
      <form method="get" className="card mb-3 flex flex-wrap items-center gap-2 p-3" role="search">
        <label htmlFor="mq" className="sr-only">사진 찾기</label>
        <div className="relative min-w-60 flex-1">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 size-[1.1rem] -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
          </svg>
          <input id="mq" name="q" defaultValue={q} className="input pl-9" placeholder="파일 이름·캡션·작품명·작가명으로 찾기" />
        </div>
        <label className="flex min-h-10 items-center gap-2 px-1 text-[0.9643rem]"><input type="checkbox" name="unused" value="1" defaultChecked={unused === '1'} className="size-[1.15rem]" />쓰지 않은 사진만</label>
        <button type="submit" className="btn btn-primary">찾기</button>
      </form>
      <p className="mb-3 px-1 text-[0.9286rem] text-muted"><strong className="font-semibold text-ink">{rows.length}장</strong> · 웹용 파일 합계 {totalMb.toFixed(1)}MB (원본은 저장하지 않습니다)</p>
      <MediaLibrary rows={rows} usage={Object.fromEntries([...usage].map(([k, v]) => [k, v.size]))} />
    </div>
  )
}
