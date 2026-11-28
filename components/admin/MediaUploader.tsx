import { useImperativeHandle, useRef, useState, type Ref } from 'react'
import { findMediaBySha, registerMedia } from '@/app/admin/actions'
import { supabaseBrowser } from '@/lib/supabase/browser'
import { VARIANT_SPECS, sha256Hex, type CompressResult } from '@/lib/image/compress'
import { runCompress } from '@/lib/image/run-compress'
import { formatBytes, validateSource } from '@/lib/image/validate'
import type { MediaRow } from '@/lib/admin/revision'

// 사진 올리기: ① 형식 확인 ② 브라우저에서 압축 ③ 압축 전후 확인 ④ 비공개 저장소에 직접 업로드 ⑤ 사진 기록 등록
// 큰 원본은 서버로 보내지 않는다. 원본은 교수님의 컴퓨터·휴대전화에 그대로 보관하세요.

type Item = {
  id: string
  file: File
  status: 'checking' | 'compressing' | 'review' | 'uploading' | 'done' | 'error'
  message?: string
  result?: CompressResult
  previewUrl?: string
  sha?: string
  qualityFirst: boolean
  includeLarge: boolean
}

export type UploaderHandle = { addFiles: (files: File[]) => void; pick: () => void }

const REUSED = '이미 올린 적이 있는 사진이라 다시 올리지 않고 그대로 첨부했습니다.'

// auto: 압축 후 확인 단계 없이 바로 올린다 (기사 쓰기 화면: 사진 단추 → 고르기 → 본문에 들어감)
// compact: 놓기 칸 없이 진행 상황만 작게 보인다
export function MediaUploader({ onUploaded, ref, auto = false, compact = false }: { onUploaded: (m: MediaRow, reused: boolean) => void; ref?: Ref<UploaderHandle>; auto?: boolean; compact?: boolean }) {
  const [items, setItems] = useState<Item[]>([])
  const [drag, setDrag] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const patch = (id: string, p: Partial<Item>) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...p } : it)))

  const upload = async (it: Item) => {
    if (!it.result || !it.sha) return
    patch(it.id, { status: 'uploading', message: undefined })
    try {
      const sb = supabaseBrowser()
      const variants = []
      for (const v of it.result.variants) {
        const sha = await sha256Hex(v.blob)
        const ext = v.format === 'jpeg' ? 'jpg' : v.format
        const key = `${sha}.${ext}`
        const { error } = await sb.storage.from('media').upload(key, v.blob, { contentType: v.blob.type, upsert: false, cacheControl: '31536000' })
        if (error && !/exists|duplicate/i.test(error.message)) throw new Error(/row-level|policy|Unauthorized/i.test(error.message) ? '사진을 올릴 권한이 없습니다. 다시 로그인하세요.' : '사진 업로드에 실패했습니다. 인터넷 연결을 확인하고 다시 시도하세요.')
        variants.push({ name: v.name, key, sha256: sha, width: v.width, height: v.height, bytes: v.bytes, format: v.format })
      }
      const res = await registerMedia({
        sourceSha256: it.sha,
        originalName: it.file.name.slice(0, 200),
        originalBytes: it.file.size,
        qualityMode: it.qualityFirst ? 'quality' : 'balanced',
        variants,
        meta: {},
      })
      if (!res.ok) {
        // 같은 사진을 동시에 두 번 올리면 먼저 끝난 쪽이 등록한다(고유값 충돌). 그 기록을 다시 찾아 그대로 첨부한다
        const again = res.code === 'DUPLICATE' ? await findMediaBySha(it.sha) : null
        if (again?.ok && again.media) {
          patch(it.id, { status: 'done', message: REUSED })
          return onUploaded(again.media as MediaRow, true)
        }
        throw new Error(res.message)
      }
      patch(it.id, { status: 'done', message: auto ? '올렸습니다. 사진 바로 아래 ‘사진 설명’을 적어 주세요.' : '올렸습니다. 아래 사진 목록에서 설명과 게재 권한을 입력하세요.' })
      onUploaded(res.media as MediaRow, false)
    } catch (e) {
      patch(it.id, { status: 'error', message: e instanceof Error ? e.message : '사진 업로드에 실패했습니다.' })
    }
  }
  const process = async (it: Item) => {
    try {
      const head = new Uint8Array(await it.file.slice(0, 64).arrayBuffer())
      const v = validateSource(it.file, head)
      if (!v.ok) return patch(it.id, { status: 'error', message: v.message })
      const sha = await sha256Hex(it.file)
      const existing = await findMediaBySha(sha)
      if (existing.ok && existing.media) {
        patch(it.id, { status: 'done', message: REUSED })
        return onUploaded(existing.media as MediaRow, true)
      }
      if (!existing.ok) return patch(it.id, { status: 'error', message: existing.message })
      patch(it.id, { status: 'compressing', sha })
      const result = await runCompress(it.file, { qualityFirst: it.qualityFirst, includeLarge: it.includeLarge })
      if (auto) return void upload({ ...it, sha, result })
      const body = result.variants.find((x) => x.name === 'body')!
      patch(it.id, { status: 'review', result, previewUrl: URL.createObjectURL(body.blob) })
    } catch (e) {
      patch(it.id, { status: 'error', message: e instanceof Error ? e.message : '사진을 처리하지 못했습니다.' })
    }
  }

  const addFiles = (files: FileList | File[]) => {
    const list = Array.from(files).slice(0, 10)
    const next = list.map((file) => ({ id: crypto.randomUUID(), file, status: 'checking' as const, qualityFirst: false, includeLarge: true }))
    setItems((cur) => [...cur, ...next])
    next.forEach((it) => void process(it))
  }

  // 본문에 붙여넣은 사진을 편집기에서 바로 넘겨받는다
  useImperativeHandle(ref, () => ({ addFiles, pick: () => inputRef.current?.click() }))

  const recompress = (it: Item, qualityFirst: boolean, includeLarge: boolean) => {
    if (it.previewUrl) URL.revokeObjectURL(it.previewUrl)
    const updated = { ...it, qualityFirst, includeLarge, status: 'compressing' as const, result: undefined, previewUrl: undefined }
    patch(it.id, updated)
    void (async () => {
      try {
        const result = await runCompress(it.file, { qualityFirst, includeLarge })
        patch(it.id, { status: 'review', result, previewUrl: URL.createObjectURL(result.variants.find((x) => x.name === 'body')!.blob) })
      } catch (e) {
        patch(it.id, { status: 'error', message: e instanceof Error ? e.message : '사진을 처리하지 못했습니다.' })
      }
    })()
  }



  const input = (
    <input
      ref={inputRef}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      multiple
      className="peer sr-only"
      id="photo-input"
      onChange={(e) => {
        if (e.target.files?.length) addFiles(e.target.files)
        e.target.value = ''
      }}
    />
  )
  if (compact) {
    const step = { checking: '확인하는 중', compressing: '웹용으로 줄이는 중', review: '확인 대기', uploading: '올리는 중', done: '', error: '' } as const
    return (
      <div>
        <label htmlFor="photo-input" className="sr-only">사진 파일 고르기</label>
        {input}
        {items.length > 0 && (
          <ul className="mt-2 space-y-1.5" aria-live="polite">
            {items.map((it) => (
              <li key={it.id} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-[0.9375rem] ${it.status === 'error' ? 'bg-error-tint text-error' : 'bg-mat'}`}>
                {it.status !== 'done' && it.status !== 'error' && <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-indigo border-t-transparent" />}
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-semibold">{it.file.name}</span>
                  {step[it.status] && <span className="text-muted"> · {step[it.status]}…</span>}
                  {it.message && <span role={it.status === 'error' ? 'alert' : undefined} className={it.status === 'error' ? 'font-bold' : 'font-semibold text-indigo'}> {it.message}</span>}
                </span>
                {(it.status === 'done' || it.status === 'error') && (
                  <button type="button" className="shrink-0 rounded px-2 py-1 font-semibold text-muted hover:bg-white" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>
                    닫기
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files)
        }}
        className={`flex flex-wrap items-center justify-between gap-3 border border-dashed px-5 py-4 ${drag ? 'border-indigo bg-indigo-tint' : 'border-line-strong bg-white'}`}
      >
        <div className="min-w-0">
          <p className="font-semibold">사진을 여기에 놓거나 파일을 고르세요.</p>
          <details className="text-[0.95rem] text-muted">
            <summary className="cursor-pointer">올릴 수 있는 사진</summary>
            JPG·PNG·WebP, 한 장에 15MB까지. 한 번에 10장까지 차례로 처리합니다. 아이폰 HEIC 사진은 JPEG로 바꿔 주세요.
          </details>
        </div>
        {input}
        <label htmlFor="photo-input" className="btn cursor-pointer peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-accent">
          사진 고르기
        </label>
      </div>

      {items.length > 0 && (
        <ul className="mt-4 space-y-4" aria-live="polite">
          {items.map((it) => (
            <li key={it.id} className="border border-line bg-white p-4">
              <p className="font-bold break-all">{it.file.name}</p>
              <p className="text-base text-muted">원본 {formatBytes(it.file.size)}{it.result && ` · ${it.result.sourceWidth}×${it.result.sourceHeight}px`}</p>
              {it.status === 'checking' && <p className="mt-2">파일을 확인하는 중…</p>}
              {it.status === 'compressing' && <p className="mt-2">사진을 웹용으로 줄이는 중… (큰 사진은 10초 넘게 걸릴 수 있습니다)</p>}
              {it.status === 'uploading' && <p className="mt-2">저장소에 올리는 중…</p>}
              {it.message && (
                <p className={`mt-2 font-bold ${it.status === 'error' ? 'text-error' : 'text-indigo'}`} role={it.status === 'error' ? 'alert' : undefined}>
                  {it.message}
                </p>
              )}
              {it.status === 'review' && it.result && (
                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <div className="rounded bg-[repeating-conic-gradient(#eee_0%_25%,#fff_0%_50%)] bg-[length:16px_16px] p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.previewUrl} alt="압축 결과 미리보기" className="mx-auto max-h-80 w-auto" />
                  </div>
                  <div>
                    <p className="font-bold">압축 결과를 확인하세요</p>
                    <p className="hint">글씨의 가는 획, 종이 질감, 색이 원본과 비슷한지 봐 주세요. 뭉개졌다면 ‘화질 우선’을 누르세요.</p>
                    <table className="mt-2 w-full text-base">
                      <tbody>
                        {it.result.variants.map((v) => {
                          const spec = VARIANT_SPECS.find((s) => s.name === v.name)!
                          return (
                            <tr key={v.name} className="border-b border-line">
                              <th scope="row" className="py-1 pr-2 text-left font-bold">{spec.label}</th>
                              <td className="py-1 pr-2">{v.width}×{v.height}</td>
                              <td className="py-1 pr-2">{formatBytes(v.bytes)}</td>
                              <td className="py-1 text-[0.95rem]">
                                {v.overTarget ? <span className="font-bold text-warn">목표({formatBytes(spec.target)}) 초과 — 화질 보존</span> : `${Math.round((1 - v.bytes / it.file.size) * 100)}% 줄임`}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                    <p className="mt-1 text-[0.95rem] text-muted">
                      형식 {it.result.variants[0]?.format.toUpperCase()} {it.result.hasAlpha && '· 투명 배경 있음'} · 위치정보(GPS) 등 촬영 정보는 지워집니다.
                    </p>
                    <label className="mt-3 flex min-h-11 items-center gap-2">
                      <input type="checkbox" className="h-6 w-6" checked={it.includeLarge} onChange={(e) => recompress(it, it.qualityFirst, e.target.checked)} />
                      확대 보기용 큰 사진도 만들기 (작품·포스터 글씨를 읽어야 할 때)
                    </label>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" className="btn btn-primary" onClick={() => upload(it)}>이대로 올리기</button>
                      {!it.qualityFirst && <button type="button" className="btn" onClick={() => recompress(it, true, it.includeLarge)}>화질 우선으로 다시 줄이기</button>}
                      <button type="button" className="btn btn-danger" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>취소</button>
                    </div>
                  </div>
                </div>
              )}
              {(it.status === 'done' || it.status === 'error') && (
                <button type="button" className="btn btn-sm mt-2" onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}>
                  이 알림 닫기
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
