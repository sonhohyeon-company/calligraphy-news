'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { deleteMedia, updateMedia } from '@/app/admin/actions'
import { OFFLINE_ACTION, OFFLINE_SAVE } from '@/lib/admin/errors'
import { RIGHTS_LABEL, type MediaRow } from '@/lib/admin/revision'
import { formatBytes } from '@/lib/image/validate'
import { MediaUploader } from './MediaUploader'
import { thumbKey } from './editor/PhotoPanel'
import { useSignedUrls } from './useSignedUrls'

export function MediaLibrary({ rows, usage }: { rows: MediaRow[]; usage: Record<string, number> }) {
  const router = useRouter()
  const urls = useSignedUrls(rows.map((m) => thumbKey(m)))
  return (
    <div className="space-y-4">
      <details className="card">
        <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">새 사진 올리기 <span className="ml-1.5 font-normal text-muted">(기사에 붙이지 않고 보관만)</span></summary>
        <div className="border-t border-line p-4">
          <MediaUploader onUploaded={() => router.refresh()} />
        </div>
      </details>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
        {rows.map((m) => (
          <MediaCard key={m.id} m={m} url={urls[thumbKey(m)]} used={usage[m.id] ?? 0} />
        ))}
      </ul>
    </div>
  )
}

function MediaCard({ m, url, used }: { m: MediaRow; url?: string; used: number }) {
  const router = useRouter()
  const [f, setF] = useState({
    alt: m.alt,
    caption: m.caption,
    artworkTitle: m.artwork_title,
    artist: m.artist,
    photographer: m.photographer,
    source: m.source,
    rightsStatus: m.rights_status,
    rightsNote: m.rights_note,
  })
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const field = (k: keyof typeof f, label: string) => (
    <div>
      <label htmlFor={`${k}-${m.id}`} className="label">
        {label}
      </label>
      <input id={`${k}-${m.id}`} className="input" value={f[k]} onChange={(e) => setF((x) => ({ ...x, [k]: e.target.value }))} />
    </div>
  )
  const dialogRef = useRef<HTMLDialogElement>(null)
  const name = m.artwork_title || m.caption || m.original_name || '이름 없음'
  const rightsOk = f.rightsStatus !== 'unknown'
  return (
    <li className="card flex flex-col overflow-hidden">
      <button type="button" onClick={() => dialogRef.current?.showModal()} className="group relative block aspect-[4/3] w-full overflow-hidden bg-mat" aria-label={`${name} 설명·사용 허락 고치기`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url ? <img src={url} alt="" className="absolute inset-0 h-full w-full object-contain p-2 transition-transform group-hover:scale-[1.03]" /> : <span className="text-[0.8571rem] text-muted">불러오는 중</span>}
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-3">
        <p className="truncate text-[0.9643rem] font-semibold" title={name}>{name}</p>
        <p className="text-[0.8571rem] text-muted tabular-nums">
          {m.width}×{m.height} · {formatBytes(m.size_bytes)}
        </p>
        <p className="flex flex-wrap gap-1">
          <span className={`badge ${used ? 'badge-open' : 'badge-closed'}`}>{used ? `기사 ${used}건` : '미사용'}</span>
          {!f.alt && <span className="badge badge-closed">기본 설명 없음</span>}
          {!rightsOk && <span className="badge badge-seal">권한 미확인</span>}
        </p>
        <button type="button" className="btn btn-sm mt-auto w-full" onClick={() => dialogRef.current?.showModal()}>
          설명·사용 허락 고치기
        </button>
      </div>

      <dialog ref={dialogRef} aria-label={`${name} 고치기`} className="m-auto max-h-[90dvh] w-[min(44rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 backdrop:bg-black/50">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <p className="min-w-0 truncate font-bold">{name}</p>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => dialogRef.current?.close()}>닫기</button>
        </div>
        <div className="grid gap-5 p-5 md:grid-cols-[12rem_minmax(0,1fr)]">
          <div>
            <div className="flex aspect-square items-center justify-center rounded-lg bg-mat p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {url && <img src={url} alt={m.alt} className="max-h-full max-w-full object-contain" />}
            </div>
            <p className="mt-2 break-all text-[0.8571rem] text-muted">
              {m.original_name}
              <br />
              {m.width}×{m.height} · {formatBytes(m.size_bytes)} · {m.variants.length}종
              <br />
              {used ? `기사 ${used}건에서 사용 중` : '어느 기사에도 쓰지 않음'}
            </p>
          </div>
          <div className="space-y-3">
            {field('alt', '기본 사진 설명 (대체텍스트)')}
            {field('caption', '기본 캡션')}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {field('artworkTitle', '작품명')}
              {field('artist', '작가명')}
              {field('photographer', '촬영·제공')}
              {field('source', '출처')}
            </div>
            <div>
              <label htmlFor={`r-${m.id}`} className="label">게재 권한</label>
              <select id={`r-${m.id}`} className="input" value={f.rightsStatus} onChange={(e) => setF((x) => ({ ...x, rightsStatus: e.target.value as MediaRow['rights_status'] }))}>
                {Object.entries(RIGHTS_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            {field('rightsNote', '권리 확인 메모 (공개 안 됨: 누구에게 언제 허락받았는지)')}
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3">
          {used === 0 ? (
            <button
              type="button"
              className="btn btn-sm btn-ghost text-error hover:bg-error-tint"
              disabled={pending}
              onClick={() => {
                if (!confirm('이 사진을 보관함에서 지울까요? 되돌릴 수 없습니다.')) return
                start(async () => {
                  try {
                    const r = await deleteMedia(m.id)
                    setMsg(r.ok ? '지웠습니다.' : r.message)
                    if (r.ok) {
                      dialogRef.current?.close()
                      router.refresh()
                    }
                  } catch {
                    setMsg(OFFLINE_ACTION)
                  }
                })
              }}
            >
              사진 지우기
            </button>
          ) : (
            <span />
          )}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {msg && <span role="status" className="text-[0.9286rem] font-semibold text-indigo">{msg}</span>}
            <button
              type="button"
              className="btn btn-primary"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  try {
                    const r = await updateMedia(m.id, f)
                    setMsg(r.ok ? '저장했습니다. 이미 쓴 기사의 사진 설명은 각 기사에서 따로 고칩니다.' : r.message)
                  } catch {
                    setMsg(OFFLINE_SAVE)
                  }
                })
              }
            >
              저장
            </button>
          </div>
        </div>
      </dialog>
    </li>
  )
}
