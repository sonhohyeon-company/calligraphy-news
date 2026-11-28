import { useRef, useState } from 'react'
import { RIGHTS_LABEL, type MediaRow } from '@/lib/admin/revision'
import type { DraftPhoto } from '@/lib/admin/draft'
import { supabaseBrowser } from '@/lib/supabase/browser'
import { useSignedUrls } from '../useSignedUrls'

// 기사 사진: 본문 안 사진 바로 아래에서 설명·게재 권한·작품 정보를 적는다 (사진과 글이 한곳에)

export function photoFromMedia(m: MediaRow): DraftPhoto {
  return { mediaId: m.id, alt: m.alt, caption: m.caption, credit: m.photographer, artworkTitle: m.artwork_title, artist: m.artist, source: m.source, transcription: '', scriptStyle: '', materials: '' }
}

export const thumbKey = (m?: MediaRow) => m?.variants.find((v) => v.name === 'thumb')?.key ?? m?.variants[0]?.key ?? ''

export type PhotoControls = {
  photo: DraftPhoto
  media?: MediaRow
  isRep: boolean
  onChange: (p: Partial<DraftPhoto>) => void
  onRights: (r: MediaRow['rights_status']) => void
  rightsMsg?: string
  onRep: () => void
  onRemove: () => void
}

// 저장 검증(lib/admin/draft.ts photoSchema)과 같은 글자 수 제한
const PHOTO_MAX: Record<string, number> = { caption: 500, credit: 200, artworkTitle: 200, artist: 100, source: 300, scriptStyle: 100, materials: 200 }

/** 사진 한 장의 입력 칸: 필수(설명·게재 권한)는 늘 보이고, 캡션·작품 정보는 눌러서 펼친다 */
export function PhotoFields({ photo: p, media: m, isRep, onChange, onRights, rightsMsg, onRep, onRemove }: PhotoControls) {
  const id = p.mediaId
  const text = (k: keyof DraftPhoto, label: string, placeholder = '', full = false) => (
    <div className={full ? 'sm:col-span-2' : ''}>
      <label className="label" htmlFor={`${k}-${id}`}>{label}</label>
      <input id={`${k}-${id}`} className="input" maxLength={PHOTO_MAX[k]} value={p[k]} placeholder={placeholder} onChange={(e) => onChange({ [k]: e.target.value })} />
    </div>
  )
  return (
    <div className="space-y-3 text-left">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_14rem]">
        <div>
          <label className="label" htmlFor={`alt-${id}`}>사진 설명 (대체텍스트, 필수)</label>
          <input id={`alt-${id}`} className="input" maxLength={300} value={p.alt} onChange={(e) => onChange({ alt: e.target.value })} placeholder="사진에 보이는 것을 한 문장으로" />
        </div>
        {m && (
          <div>
            <label className="label" htmlFor={`rights-${id}`}>신문에 실어도 되는지 (게재 권한, 필수)</label>
            <select id={`rights-${id}`} className="input" value={m.rights_status} onChange={(e) => onRights(e.target.value as MediaRow['rights_status'])}>
              {Object.entries(RIGHTS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            {rightsMsg && <p role="status" className="mt-1 text-[0.875rem] font-semibold text-indigo">{rightsMsg}</p>}
          </div>
        )}
      </div>
      {text('caption', '캡션 (사진 아래 보이는 설명, 선택)')}
      <details open={Boolean(p.transcription || p.artworkTitle) || undefined} className="group rounded-lg bg-mat px-4">
        <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">작품 사진이면: 석문·작품명·작가</summary>
        <div className="grid gap-3 pb-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`tr-${id}`}>석문 (작품의 글씨를 활자로 옮긴 글)</label>
            <textarea id={`tr-${id}`} className="input" rows={2} maxLength={2000} value={p.transcription} onChange={(e) => onChange({ transcription: e.target.value })} placeholder="예: 봄빛" />
            <p className="hint">작가나 주최 측에 확인한 글만 적어 주세요. 비워 두면 싣지 않습니다.</p>
          </div>
          {text('artworkTitle', '작품명')}
          {text('artist', '작가명')}
          {text('scriptStyle', '서체', '예: 한글 흘림')}
          {text('materials', '재료·크기', '예: 한지에 먹, 35×135cm')}
          {text('credit', '촬영·제공', '예: 홍길동 촬영 / 주최 측 제공')}
          {text('source', '출처')}
        </div>
      </details>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn btn-sm ${isRep ? 'border-indigo bg-indigo-tint text-indigo' : ''}`} aria-pressed={isRep} onClick={onRep}>
          {isRep ? '대표 사진 (기사 맨 위·목록에 나옴)' : '대표 사진으로'}
        </button>
        <button type="button" className="btn btn-sm btn-danger" onClick={onRemove}>사진 빼기</button>
      </div>
    </div>
  )
}

/** 이미 올린 사진에서 고르기 (사진 보관함) */
export function LibraryDialog({ dialogRef, onPick }: { dialogRef: React.RefObject<HTMLDialogElement | null>; onPick: (m: MediaRow) => void }) {
  const [items, setItems] = useState<MediaRow[] | null>(null)
  const [query, setQuery] = useState('')
  const urls = useSignedUrls((items ?? []).map((m) => thumbKey(m)))
  const loaded = useRef(false)
  const load = async (q = query) => {
    let req = supabaseBrowser().from('media').select('*').order('created_at', { ascending: false }).limit(40)
    const safe = q.trim().replace(/[%,()]/g, '')
    if (safe) req = req.or(`original_name.ilike.%${safe}%,caption.ilike.%${safe}%,artwork_title.ilike.%${safe}%`)
    const { data } = await req
    setItems((data ?? []) as MediaRow[])
  }
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="lib-title"
      onToggle={(e) => {
        if ((e.target as HTMLDialogElement).open && !loaded.current) {
          loaded.current = true
          void load('')
        }
      }}
      className="m-auto max-h-[90dvh] w-[min(46rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 backdrop:bg-black/50"
    >
      <div className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-line p-5">
          <h2 id="lib-title" className="text-[1.25rem] font-bold">올린 사진에서 고르기</h2>
          <button type="button" className="btn btn-sm" onClick={() => dialogRef.current?.close()}>닫기</button>
        </div>
        <form className="flex gap-2 px-5 pt-4" onSubmit={(e) => { e.preventDefault(); void load() }}>
          <label htmlFor="lib-q" className="sr-only">사진 찾기</label>
          <input id="lib-q" className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="파일 이름·캡션·작품명" />
          <button type="submit" className="btn flex-none">찾기</button>
        </form>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {items === null ? <p className="text-muted">불러오는 중…</p> : items.length === 0 ? <p className="text-muted">사진이 없습니다.</p> : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {items.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => { onPick(m); dialogRef.current?.close() }} className="w-full overflow-hidden rounded-lg border border-line text-left hover:border-indigo hover:shadow-[0_0_0_1px_var(--color-indigo)]">
                    <span className="flex aspect-[4/3] items-center justify-center bg-mat">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {urls[thumbKey(m)] ? <img src={urls[thumbKey(m)]} alt="" className="h-full w-full object-cover" /> : null}
                    </span>
                    <span className="block truncate px-2 pt-1.5 text-[0.875rem] font-semibold">{m.artwork_title || m.caption || m.original_name || '이름 없음'}</span>
                    <span className="block px-2 pb-2 text-[0.8125rem] text-muted">{RIGHTS_LABEL[m.rights_status].split(' ')[0]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </dialog>
  )
}
