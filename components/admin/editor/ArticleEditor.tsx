'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getJobStatus, requestRelease, saveDraft, updateMedia } from '@/app/admin/actions'
import { draftChecks, emptyEvent, extractKeyPoints, seoDescriptionDefault, seoTitleDefault, type Check, type Draft, type DraftPhoto } from '@/lib/admin/draft'
import type { MediaRow } from '@/lib/admin/revision'
import { ARTICLE_TYPE_LABEL, SLUG_RE, SOURCE_TYPES, SOURCE_TYPE_LABEL } from '@/lib/content/schema'
import { bodyToText, sanitizeBody } from '@/lib/content/body'
import { formatDateTime, kstDateString } from '@/lib/dates'
import { JOB_TEXT } from '../ui'
import { useSignedUrls } from '../useSignedUrls'
import { LibraryDialog, PhotoFields, photoFromMedia, type PhotoControls } from './PhotoPanel'
import { presetFor } from '@/lib/admin/presets'
import { MediaUploader, type UploaderHandle } from '../MediaUploader'
import { RichEditor, type RichEditorHandle } from './RichEditor'

export type EditorInit = {
  articleId: string
  version: number
  slugLocked: boolean
  visibility: string
  firstPublishedAt: string | null
  publishedRevisionId: string | null
  draft: Draft
  lockedCorrections: number
  categories: { id: string; name: string; slug: string }[]
  authors: { id: string; name: string }[]
  media: MediaRow[]
  siteName: string
  siteUrl: string
  otherTitles: string[]
  otherDescriptions: string[]
  activeJob: { id: string; status: string; error?: string | null } | null
  updatedAt: string
}

type SaveState = { kind: 'saved' | 'dirty' | 'saving' | 'error' | 'conflict'; at?: string; message?: string }
type Recovery = { baseVersion: number; savedAt: string; draft: Draft }

// 본문 안 사진은 본문 크기 파생본으로 (없으면 첫 파생본)
const bodyKey = (m?: MediaRow) => m?.variants.find((v) => v.name === 'body')?.key ?? m?.variants[0]?.key ?? ''

const AUTOSAVE_MS = 3000
const RETRY_MS = [5000, 15000, 30000]
const recoveryKey = (id: string) => `kcn-draft-recovery:${id}`

export function ArticleEditor({ init, heading }: { init: EditorInit; heading: string }) {
  const router = useRouter()
  const [draft, setDraft] = useState<Draft>(init.draft)
  const [media, setMedia] = useState<Record<string, MediaRow>>(() => Object.fromEntries(init.media.map((m) => [m.id, m])))
  const [save, setSave] = useState<SaveState>({ kind: 'saved', at: init.updatedAt })
  const [recovery, setRecovery] = useState<Recovery | null>(null)
  const [restoreKey, setRestoreKey] = useState(0)
  const [showCompare, setShowCompare] = useState(false)
  const [job, setJob] = useState<{ id: string; status: string; error?: string | null } | null>(init.activeJob)
  const [jobMessage, setJobMessage] = useState('')
  const [confirm, setConfirm] = useState<null | 'public' | 'withdrawn'>(null)
  const [newCorrection, setNewCorrection] = useState({ reason: '', content: '' })

  const draftRef = useRef(draft)
  const versionRef = useRef(init.version)
  const dirtyRef = useRef(false)
  const savingRef = useRef(false)
  const composingRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryRef = useRef(0)
  const blockedRef = useRef(false) // 충돌 시 자동 저장 중단
  const dialogRef = useRef<HTMLDialogElement>(null)
  const idemRef = useRef('')
  const uploaderRef = useRef<UploaderHandle>(null)
  const bodyRef = useRef<RichEditorHandle>(null)
  const libraryRef = useRef<HTMLDialogElement>(null)

  // ───────── 저장 ─────────
  const doSave = useCallback(async function save(manual = false): Promise<boolean> {
    if (timerRef.current) clearTimeout(timerRef.current)
    if (blockedRef.current) return false
    if (composingRef.current) {
      timerRef.current = setTimeout(() => void save(manual), 800) // 한글 조합 중에는 기다린다
      return false
    }
    if (savingRef.current) {
      timerRef.current = setTimeout(() => void save(manual), 500)
      return false
    }
    if (!dirtyRef.current) return true
    savingRef.current = true
    const snapshot = draftRef.current
    setSave({ kind: 'saving' })
    let res: Awaited<ReturnType<typeof saveDraft>>
    try {
      // ProseMirror 의 attrs 는 prototype 이 없는 객체라 서버 액션으로 보낼 수 없다 → 순수 JSON 으로 복제
      res = await saveDraft(init.articleId, versionRef.current, JSON.parse(JSON.stringify(snapshot)))
    } catch {
      res = { ok: false, code: 'UNAVAILABLE', message: '인터넷 연결이 끊겼거나 서버에 닿지 않습니다.' }
    }
    savingRef.current = false
    if (res.ok) {
      versionRef.current = res.version
      retryRef.current = 0
      if (draftRef.current === snapshot) {
        dirtyRef.current = false
        try {
          sessionStorage.removeItem(recoveryKey(init.articleId))
        } catch {}
        setSave({ kind: 'saved', at: res.savedAt })
      } else {
        setSave({ kind: 'dirty' })
        timerRef.current = setTimeout(() => void save(), AUTOSAVE_MS)
      }
      return true
    }
    // 저장 실패: '저장 완료'로 표시하지 않는다. 이 창에 한해 임시 보관해 둔다.
    try {
      sessionStorage.setItem(recoveryKey(init.articleId), JSON.stringify({ baseVersion: versionRef.current, savedAt: new Date().toISOString(), draft: draftRef.current } satisfies Recovery))
    } catch {}
    if (res.code === 'CONFLICT') {
      blockedRef.current = true
      setSave({ kind: 'conflict', message: res.message })
      return false
    }
    const retryable = res.code === 'UNAVAILABLE' || res.code === 'UNKNOWN'
    if (retryable && retryRef.current < RETRY_MS.length) {
      const wait = RETRY_MS[retryRef.current++]!
      setSave({ kind: 'error', message: `${res.message} ${wait / 1000}초 뒤 다시 저장합니다.` })
      timerRef.current = setTimeout(() => void save(true), wait)
    } else {
      setSave({ kind: 'error', message: res.message })
    }
    return false
  }, [init.articleId])

  /** 지금 화면 내용이 모두 저장될 때까지 기다린다. 저장이 막히거나 실패하면 false */
  const flush = useCallback(async () => {
    for (let i = 0; i < 40; i++) {
      if (blockedRef.current) return false
      if (savingRef.current || composingRef.current) {
        await new Promise((r) => setTimeout(r, 250))
        continue
      }
      if (!dirtyRef.current) return true
      const ok = await doSave(true)
      if (!ok && !savingRef.current && !composingRef.current) return false
    }
    return !dirtyRef.current && !savingRef.current
  }, [doSave])

  const update = useCallback((patch: Partial<Draft> | ((d: Draft) => Draft)) => {
    setDraft((d) => {
      const next = typeof patch === 'function' ? patch(d) : { ...d, ...patch }
      draftRef.current = next
      return next
    })
    dirtyRef.current = true
    if (blockedRef.current) {
      // 충돌로 자동 저장이 멈춘 동안 고친 내용도 이 창에 계속 보관한다 (최신 내용 불러오기 뒤 비교·복원용)
      try {
        sessionStorage.setItem(recoveryKey(init.articleId), JSON.stringify({ baseVersion: versionRef.current, savedAt: new Date().toISOString(), draft: draftRef.current } satisfies Recovery))
      } catch {}
    }
    if (!blockedRef.current) setSave((s) => (s.kind === 'saving' ? s : { kind: 'dirty' }))
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => void doSave(), AUTOSAVE_MS)
  }, [doSave, init.articleId])

  // 이전에 저장 못 한 내용이 이 창에 남아 있는지 확인
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(recoveryKey(init.articleId))
      // 브라우저 저장소(외부 상태)를 화면에 처음 반영 — 서버 렌더와 맞추기 위해 마운트 뒤에 읽는다
      if (raw) setRecovery(JSON.parse(raw) as Recovery)
    } catch {}
  }, [init.articleId])

  // 저장되지 않은 변경이 있으면 창 닫기 경고
  useEffect(() => {
    const onUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current || savingRef.current) e.preventDefault()
    }
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void doSave(true)
      }
    }
    window.addEventListener('beforeunload', onUnload)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      window.removeEventListener('keydown', onKey)
    }
  }, [doSave])

  // ───────── 발행 작업 상태 확인 (이 화면을 보고 있을 때만) ─────────
  useEffect(() => {
    if (!job || ['verified', 'failed', 'superseded'].includes(job.status)) return
    const t = setInterval(async () => {
      const r = await getJobStatus(job.id)
      if (!r.ok) return
      setJob({ id: r.job.id, status: r.job.status, error: r.job.error_summary })
      if (['verified', 'failed', 'superseded'].includes(r.job.status)) router.refresh()
    }, 4000)
    return () => clearInterval(t)
  }, [job, router])

  // ───────── 점검 ─────────
  const rights = useMemo(() => Object.fromEntries(Object.values(media).map((m) => [m.id, { rights: m.rights_status }])), [media])
  const checks = useMemo(() => draftChecks(draft, { media: rights, otherTitles: init.otherTitles, otherDescriptions: init.otherDescriptions }), [draft, rights, init.otherTitles, init.otherDescriptions])
  const errors = checks.filter((c) => c.level === 'error')
  const warnings = checks.filter((c) => c.level === 'warn')

  const thumbKeys = draft.photos.map((p) => bodyKey(media[p.mediaId])).filter(Boolean)
  const urls = useSignedUrls(thumbKeys)
  // 사진: 올리거나 보관함에서 고르면 기사 사진 목록에 넣고, 본문 커서 자리에도 넣는다
  const [rightsMsg, setRightsMsg] = useState<Record<string, string>>({})
  const attach = (m: MediaRow, insert = true) => {
    setMedia((s) => ({ ...s, [m.id]: m }))
    if (!draftRef.current.photos.some((p) => p.mediaId === m.id)) {
      update((d) => ({ ...d, photos: [...d.photos, photoFromMedia(m)], representativeMediaId: d.representativeMediaId || m.id }))
    }
    if (insert) bodyRef.current?.insertFigure(m.id)
  }
  const setPhoto = (id: string, p: Partial<DraftPhoto>) => update((d) => ({ ...d, photos: d.photos.map((x) => (x.mediaId === id ? { ...x, ...p } : x)) }))
  const removePhoto = (id: string) =>
    confirmBrowser('이 사진을 기사에서 뺄까요? 이 기사에 적은 사진 설명·캡션·석문도 함께 지워집니다.') &&
    update((d) => ({ ...d, photos: d.photos.filter((x) => x.mediaId !== id), representativeMediaId: d.representativeMediaId === id ? (d.photos.find((x) => x.mediaId !== id)?.mediaId ?? '') : d.representativeMediaId }))
  const setRights = async (m: MediaRow, rights: MediaRow['rights_status']) => {
    setMedia((s) => ({ ...s, [m.id]: { ...m, rights_status: rights } }))
    let r: Awaited<ReturnType<typeof updateMedia>>
    try {
      r = await updateMedia(m.id, { rightsStatus: rights })
    } catch {
      r = { ok: false, code: 'UNAVAILABLE', message: '연결이 끊겨 저장하지 못했습니다. 다시 선택해 주세요.' }
    }
    setRightsMsg((s) => ({ ...s, [m.id]: r.ok ? '저장했습니다.' : r.message }))
    if (!r.ok) setMedia((s) => ({ ...s, [m.id]: m }))
  }
  const photoUrls = Object.fromEntries(draft.photos.map((p) => [p.mediaId, urls[bodyKey(media[p.mediaId])]]))
  const controls = (p: DraftPhoto): PhotoControls => {
    const m = media[p.mediaId]
    return {
      photo: p,
      media: m,
      isRep: draft.representativeMediaId === p.mediaId,
      onChange: (x) => setPhoto(p.mediaId, x),
      onRights: (r) => {
        if (m) void setRights(m, r)
      },
      rightsMsg: m ? rightsMsg[m.id] : undefined,
      onRep: () => update({ representativeMediaId: p.mediaId }),
      onRemove: () => removePhoto(p.mediaId),
    }
  }
  // 기사에 붙어 있지만 본문에 없는 사진 (예전 기사·지운 사진 칸)
  const inBody = new Set<string>()
  for (const m of JSON.stringify(draft.body).matchAll(/"mediaId":"([^"]+)"/g)) inBody.add(m[1]!)
  const isEvent = draft.type === 'contest' || draft.type === 'exhibition'
  // 필수 칸 오류는 발행을 한 번 시도한 뒤부터 빨갛게 보인다 (빈 초안에 오류부터 뜨지 않게)
  const [tried, setTried] = useState(false)
  const fieldError = (f: string) => (tried ? checks.find((c) => c.field === f && c.level === 'error')?.message : undefined)
  const isPublic = init.visibility === 'public'
  const jobRunning = job && ['queued', 'building', 'deploying'].includes(job.status)

  const openConfirm = async (target: 'public' | 'withdrawn') => {
    // 마지막 입력까지 저장된 판을 확인 창에 보여 주고 그 판을 발행한다 (저장 중 입력이 빠지지 않게)
    setJobMessage('')
    if (!(await flush())) {
      setJobMessage('아직 저장되지 않은 내용이 있어 발행 창을 열지 않았습니다. 위쪽 저장 상태를 확인한 뒤 다시 눌러 주세요.')
      return
    }
    if (target === 'public') setTried(true)
    idemRef.current = crypto.randomUUID()
    setConfirm(target)
    setTimeout(() => dialogRef.current?.showModal(), 0)
  }

  const submitRelease = async () => {
    if (!confirm || (confirm === 'public' && errors.length)) return
    const target = confirm
    dialogRef.current?.close()
    setJobMessage('발행 요청을 보내는 중…')
    let r: Awaited<ReturnType<typeof requestRelease>>
    try {
      r = await requestRelease(init.articleId, versionRef.current, target, idemRef.current)
    } catch {
      r = { ok: false, code: 'UNAVAILABLE', message: '연결이 끊겨 발행 요청을 보내지 못했습니다. 다시 눌러 주세요. (같은 요청이 두 번 들어가지 않습니다)' }
    }
    if (!r.ok) {
      setJobMessage(r.message)
      return
    }
    setJob({ id: r.jobId, status: r.status })
    setJobMessage(r.triggered ? '발행 요청을 받았습니다. 실제 주소에서 확인될 때까지 1~5분 걸릴 수 있습니다.' : `발행 요청은 저장됐지만 작업을 시작하지 못했습니다: ${r.triggerMessage}`)
  }

  const setEvent = (patch: Partial<NonNullable<Draft['event']>>) => update((d) => ({ ...d, event: { ...(d.event ?? emptyEvent()), ...patch } }))

  const category = init.categories.find((c) => c.id === draft.categoryId)
  const author = init.authors.find((x) => x.id === draft.authorId)
  const preset = presetFor(category?.slug, draft.type)
  const status = isPublic ? '공개 중' : init.visibility === 'withdrawn' ? '비공개(발행 취소됨)' : '발행 전'

  return (
    <div
      onCompositionStart={() => (composingRef.current = true)}
      onCompositionEnd={() => (composingRef.current = false)}
    >
      {/* 위에 붙는 줄: 기사 목록 · 제목 · 상태 · 저장 · 미리보기 · 발행 */}
      <div className="sticky top-14 z-20 -mx-4 -mt-5 mb-5 border-b border-line bg-white/95 px-4 py-2 backdrop-blur-sm md:-mx-7 md:px-7 lg:top-0 lg:-mt-7">
        <div className="mx-auto flex max-w-[60rem] flex-wrap items-center gap-x-3 gap-y-2 xl:max-w-none">
          <Link href="/admin/articles" className="inline-flex min-h-10 items-center gap-1 rounded-lg pr-1 text-[0.9643rem] font-semibold text-muted hover:text-ink">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg>
            기사 목록
          </Link>
          <span aria-hidden="true" className="h-5 w-px bg-line" />
          <h1 className="text-[1.0714rem] font-bold">{heading}</h1>
          <span className={`badge badge-dot ${isPublic ? 'badge-open' : 'badge-closed'}`}>{status}</span>
          <div className="order-last w-full text-[0.9286rem] sm:order-none sm:ml-auto sm:w-auto">
            <SaveIndicator save={save} onRetry={() => { blockedRef.current = false; void doSave(true) }} />
          </div>
          <div className="ml-auto flex items-center gap-2 sm:ml-0">
            <Link
              href={`/admin/articles/${init.articleId}/preview`}
              target="_blank"
              className="btn"
              onClick={(e) => {
                if (!dirtyRef.current && !savingRef.current) return // 저장할 것이 없으면 그대로 연다
                e.preventDefault()
                const url = `/admin/articles/${init.articleId}/preview`
                const w = window.open('about:blank', '_blank')
                void flush().then((ok) => {
                  if (w) w.location.href = url
                  if (!ok) setJobMessage('저장하지 못한 내용이 있어 미리보기에는 마지막으로 저장된 내용이 보입니다.')
                })
              }}
            >
              미리보기
            </Link>
            <button type="button" className="btn btn-primary min-w-28" disabled={Boolean(jobRunning) || save.kind === 'conflict'} onClick={() => void openConfirm('public')}>
              {isPublic ? '수정 내용 발행' : '기사 발행'}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[60rem] space-y-4 xl:grid xl:max-w-none xl:grid-cols-[minmax(0,1fr)_21rem] xl:items-start xl:gap-4 xl:space-y-0">
        {/* 왼쪽: 쓰기 (알림 → 지면 → 공모전 정보) */}
        <div className="min-w-0 space-y-4">
          {save.kind === 'conflict' && (
            <div role="alert" className="rounded-xl bg-error-tint p-4">
              <p className="font-bold text-error">{save.message} 자동 저장을 멈췄습니다. 내 작성 내용은 이 창에 임시 보관했습니다.</p>
              <p className="mt-1">최신 내용을 불러온 뒤, 보관한 내 내용과 비교해 필요한 부분을 옮기세요.</p>
              <button type="button" className="btn btn-primary mt-3" onClick={() => location.reload()}>최신 내용 불러오기</button>
            </div>
          )}
          {recovery && save.kind !== 'conflict' && (
            <div role="status" className="rounded-xl bg-warn-tint p-4">
              <p className="font-bold text-warn">저장하지 못한 내 작성 내용이 이 창에 보관되어 있습니다 ({formatDateTime(recovery.savedAt)}).</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn" onClick={() => setShowCompare((v) => !v)}>{showCompare ? '비교 닫기' : '지금 내용과 비교하기'}</button>
                <button type="button" className="btn btn-primary" onClick={() => {
                  if (!confirmBrowser('보관한 내용으로 바꾸고 저장할까요? 지금 화면의 내용은 바뀝니다.')) return
                  update(recovery.draft)
                  setRestoreKey((k) => k + 1) // 본문 편집기는 처음 한 번만 내용을 읽으므로 새로 그린다
                  setRecovery(null)
                }}>보관한 내용으로 바꾸기</button>
                <button type="button" className="btn btn-danger" onClick={() => {
                  try { sessionStorage.removeItem(recoveryKey(init.articleId)) } catch {}
                  setRecovery(null)
                }}>보관한 내용 버리기</button>
              </div>
              {showCompare && <Compare mine={recovery.draft} saved={draft} />}
            </div>
          )}
          {isPublic && <p className="rounded-xl border border-[#cdd4e6] bg-indigo-tint px-4 py-2.5 text-[0.9643rem] text-indigo-dark">공개 중인 기사입니다. 고친 내용은 ‘수정 내용 발행’을 눌러야 독자에게 보입니다.</p>}
            {(job || jobMessage) && (
              <div role="status" aria-live="polite" className={`rounded-xl bg-white p-4 text-[0.9375rem] shadow-[0_0_0_1px_var(--color-line)] ${job?.status === 'failed' ? 'text-error' : ''}`}>
                {job && <p className="font-bold">{JOB_TEXT[job.status] ?? job.status}{job.status === 'deploying' && ' — 실제 주소에서 확인하고 있습니다'}</p>}
                {jobMessage && job?.status !== 'verified' && <p>{jobMessage}</p>}
                {job?.status === 'verified' && (
                  <p>
                    독자 화면에 반영되었습니다. <a className="link font-bold" href={`/articles/${draft.slug}`} target="_blank" rel="noopener">실제 기사 열기</a>
                  </p>
                )}
                {job?.status === 'failed' && <p>기존 공개 기사는 그대로입니다. {job.error} <Link href="/admin/releases" className="link">발행 기록에서 다시 시도</Link></p>}
              </div>
            )}

          {/* 지면: 독자에게 보일 모습 그대로 쓴다 */}
          <div className="card px-5 py-6 md:px-10 md:py-9">
            <p className="text-[0.9375rem] font-semibold text-accent">{category?.name ?? '분류를 고르세요'}</p>
            <Field label="제목" labelHidden id="title" error={fieldError('title')}>
              <textarea
                id="title"
                rows={1}
                maxLength={200}
                value={draft.title}
                onChange={(e) => update({ title: e.target.value.replace(/\n/g, ' ') })}
                onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
                placeholder="제목을 입력하세요"
                className="mt-2 block w-full resize-none rounded-md border-0 bg-transparent p-0 font-serif text-[1.75rem] font-bold leading-[1.3] tracking-tight [field-sizing:content] placeholder:text-[#a9afb9] md:text-[2.375rem]"
              />
            </Field>
            <Field label="부제 (선택)" labelHidden id="subtitle">
              <input id="subtitle" maxLength={300} value={draft.subtitle} onChange={(e) => update({ subtitle: e.target.value })} placeholder="부제 (선택)" className="mt-3 block w-full rounded-md border-0 bg-transparent p-0 text-[1.1875rem] text-muted placeholder:text-[#a9afb9] md:text-[1.25rem]" />
            </Field>
            <div className="mt-5">
              <label htmlFor="summary" className="label">요약 <span className="font-normal text-muted">(선택 · 목록과 검색 결과에 보이는 2~3문장)</span></label>
              <textarea id="summary" maxLength={600} className="input border-transparent bg-mat" rows={2} value={draft.summary} onChange={(e) => update({ summary: e.target.value })} />
            </div>

            <section aria-label="본문" id="section-3" className="mt-8 border-t border-line pt-6">
              <span id="section-2" />
              <MediaUploader ref={uploaderRef} auto compact onUploaded={(m) => attach(m)} />
              <div className="mt-2">
                <RichEditor
                  key={restoreKey}
                  ref={bodyRef}
                  initial={draft.body}
                  onChange={(body) => update({ body })}
                  photoUrls={photoUrls}
                  onPhoto={() => uploaderRef.current?.pick()}
                  onLibrary={() => libraryRef.current?.showModal()}
                  allowedFigureIds={draft.photos.map((p) => p.mediaId)}
                  onPasteImages={(files) => uploaderRef.current?.addFiles(files)}
                />
              </div>
              {draft.photos.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-[1.0625rem] font-bold">
                    기사 사진 {draft.photos.length}장 <span className="text-[0.9375rem] font-normal text-muted">사진마다 설명과 게재 권한을 적어 주세요</span>
                  </h3>
                  <ul className="mt-3 space-y-3">
                    {draft.photos.map((p) => (
                      <li key={p.mediaId} className="grid gap-4 rounded-xl border border-line p-3 md:grid-cols-[11rem_minmax(0,1fr)] md:p-4">
                        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-mat">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {photoUrls[p.mediaId] ? <img src={photoUrls[p.mediaId]} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[0.8125rem] text-muted">불러오는 중…</span>}
                          {draft.representativeMediaId === p.mediaId && <span className="absolute left-1.5 top-1.5 rounded bg-indigo px-1.5 py-0.5 text-[0.75rem] font-bold text-white">대표 사진</span>}
                          {!inBody.has(p.mediaId) && <span className="absolute bottom-1.5 left-1.5 rounded bg-white/90 px-1.5 py-0.5 text-[0.75rem] font-semibold text-warn">본문에 없음</span>}
                        </div>
                        <div className="min-w-0">
                          <PhotoFields {...controls(p)} />
                          {!inBody.has(p.mediaId) && (
                            <button type="button" className="btn btn-sm mt-2" onClick={() => bodyRef.current?.insertFigure(p.mediaId)}>
                              본문 커서 자리에 넣기
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="hint mt-3">한글·워드에서 붙여넣으면 글꼴·색은 빠지고 문단·굵게·목록만 남습니다. 사진은 끌어다 놓거나 붙여넣어도 들어갑니다.</p>
            </section>
          </div>

          {isEvent && (
            <section aria-labelledby="section-ev-title" id="section-ev" className="card space-y-4 px-5 py-6 md:px-10 md:py-8">
              <h2 id="section-ev-title" className="card-title">{draft.type === 'contest' ? '공모전 정보 (일정표에 실립니다)' : '전시·행사 정보 (일정표에 실립니다)'}</h2>
              <p className="hint -mt-2 mb-2">포스터 사진 안의 정보도 여기에 글자로 적어 주세요. 독자와 검색엔진이 읽을 수 있습니다. 날짜는 한국 시간 기준입니다.</p>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Field label="행사(공모전) 이름" id="ev-name"><input id="ev-name" className="input" value={draft.event?.name ?? ''} onChange={(e) => setEvent({ name: e.target.value })} /></Field>
                  <Field label="주최 기관" id="ev-org"><input id="ev-org" className="input" value={draft.event?.organizer ?? ''} onChange={(e) => setEvent({ organizer: e.target.value })} /></Field>
                  <Field label={draft.type === 'contest' ? '접수 시작일' : '시작일'} id="ev-start"><input id="ev-start" type="date" className="input" value={draft.event?.startDate ?? ''} onChange={(e) => setEvent({ startDate: e.target.value })} /></Field>
                  <Field label={draft.type === 'contest' ? '접수 마감일' : '종료일'} id="ev-end"><input id="ev-end" type="date" className="input" value={draft.event?.endDate ?? ''} onChange={(e) => setEvent({ endDate: e.target.value })} /></Field>
                  <Field label="공식 안내 주소" id="ev-url"><input id="ev-url" type="url" maxLength={2000} className="input" value={draft.event?.officialUrl ?? ''} onChange={(e) => setEvent({ officialUrl: e.target.value.trim() })} onBlur={(e) => setEvent({ officialUrl: withScheme(e.target.value) })} placeholder="https://" /></Field>
                </div>
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-accent">더 적기 (마감 시각·장소·대상·문의·확인일)</summary>
                  <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field label="마감 시각 등 추가 안내" id="ev-dl"><input id="ev-dl" className="input" value={draft.event?.deadlineText ?? ''} onChange={(e) => setEvent({ deadlineText: e.target.value })} placeholder="예: 마감일 오후 6시 도착분까지" /></Field>
                    <Field label="장소 / 접수 방법" id="ev-venue"><input id="ev-venue" className="input" value={draft.event?.venue ?? ''} onChange={(e) => setEvent({ venue: e.target.value })} /></Field>
                    <Field label="참가(관람) 대상" id="ev-target"><input id="ev-target" className="input" value={draft.event?.target ?? ''} onChange={(e) => setEvent({ target: e.target.value })} /></Field>
                    <Field label="문의처" id="ev-contact"><input id="ev-contact" className="input" value={draft.event?.contact ?? ''} onChange={(e) => setEvent({ contact: e.target.value })} /></Field>
                    <Field label="정보 확인일" id="ev-checked" hint="주최 측 안내를 마지막으로 확인한 날">
                      <div className="flex gap-2">
                        <input id="ev-checked" type="date" className="input" value={draft.event?.checkedAt ?? ''} onChange={(e) => setEvent({ checkedAt: e.target.value })} />
                        <button type="button" className="btn flex-none" onClick={() => setEvent({ checkedAt: kstDateString() })}>오늘</button>
                      </div>
                    </Field>
                  </div>
                </details>
            </section>
          )}

        </div>

        {/* 오른쪽(넓은 화면): 발행(상태·점검) → 기사 정보 → 자체 기사 확인 → 필요할 때 펼치는 칸 */}
        <div className="min-w-0 space-y-4">
          <section aria-labelledby="publish-title" className="card p-4">
            <h2 id="publish-title" className="card-title">발행</h2>
            <p className="mt-1 text-[0.9286rem] text-muted">
              상태: <strong className="text-ink">{status}</strong>
              {init.firstPublishedAt && <span className="ml-3 text-muted">최초 발행 {formatDateTime(init.firstPublishedAt)}</span>}
            </p>
            <div className="mt-3 border-t border-line pt-3 text-[0.9643rem]">
              <Checks errors={errors} warnings={warnings} tried={tried} onGo={goToField} />
            </div>
            {isPublic && (
              <button type="button" className="btn btn-sm btn-danger mt-3 w-full" disabled={Boolean(jobRunning)} onClick={() => void openConfirm('withdrawn')}>독자 화면에서 내리기</button>
            )}
          </section>
          {/* 기사 정보: 분류(한 번 눌러 고르기) · 작성자 · 유형 */}
          {/* 기사 정보: 새 기사 쓰기에서 고른 형식(분류·유형)과 작성자는 여기서 바꾸지 않는다. 값이 비어 있을 때만 고르는 칸을 보인다 */}
          <section aria-labelledby="info-title" id="section-4" className="card p-4">
            <h2 id="info-title" className="card-title">기사 정보</h2>
            <dl className="mt-2 grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-[0.9643rem]">
              <dt className="text-muted">분류</dt>
              <dd id="categoryId" tabIndex={-1} className="font-semibold">
                {category ? (
                  category.name
                ) : (
                  <span className="flex flex-wrap gap-1.5">
                    {init.categories.map((c) => (
                      <button key={c.id} type="button" className="btn btn-sm" onClick={() => update({ categoryId: c.id })}>{c.name}</button>
                    ))}
                  </span>
                )}
                {fieldError('categoryId') && <span className="mt-1 block font-bold text-error">{fieldError('categoryId')}</span>}
              </dd>
              <dt className="text-muted">형식</dt>
              <dd className="font-semibold">{preset?.label ?? ARTICLE_TYPE_LABEL[draft.type]}</dd>
              <dt className="text-muted">작성자</dt>
              <dd className="font-semibold">
                {author ? (
                  author.name
                ) : (
                  <select id="authorId" aria-label="작성자" className="input" value={draft.authorId} onChange={(e) => update({ authorId: e.target.value })}>
                    <option value="">선택하세요</option>
                    {init.authors.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </select>
                )}
                {fieldError('authorId') && <span className="mt-1 block font-bold text-error">{fieldError('authorId')}</span>}
              </dd>
            </dl>
            <p className="hint mt-3">분류·형식은 ‘새 기사 쓰기’에서 고른 대로 정해집니다. 다른 형식으로 쓰려면 새 기사로 시작하세요.</p>
          </section>

          <section aria-labelledby="original-title" className="card space-y-3 p-4">
            <h2 id="original-title" className="card-title">자체 기사 확인</h2>
              <label className="flex min-h-10 items-start gap-2.5 text-[0.9643rem] font-semibold leading-snug">
                <input type="checkbox" className="mt-0.5 size-[1.15rem] shrink-0" checked={draft.isOriginal} onChange={(e) => update({ isOriginal: e.target.checked })} />
                자체 기사입니다 (직접 취재하거나 자료를 검증해 쓴 기사)
              </label>
              {draft.isOriginal && (
                <Field label="취재·검증 근거" id="originalBasis" hint="예: 11월 20일 전시장 현장 취재, 작가 전화 인터뷰. 보도자료를 그대로 옮긴 글은 자체 기사가 아닙니다." error={fieldError('originalBasis')}>
                  <textarea id="originalBasis" maxLength={1000} className="input" rows={2} value={draft.originalBasis} onChange={(e) => update({ originalBasis: e.target.value })} />
                </Field>
              )}
          </section>

          {/* 필요할 때만 펼치는 칸 */}
          <div className="card divide-y divide-line">
            <details id="sources" className="group px-4">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">출처·이해관계·내부 메모 (선택)</summary>
              <div className="space-y-4 pb-6">
                <SourcesEditor sources={draft.sources} onChange={(sources) => update({ sources })} />
            <Field label="이해관계 표시 (선택)" id="coi" hint="발행인·편집인이 관계된 단체·행사를 다룰 때 기사에 공개됩니다. 예: 발행인은 이 공모전 주최 협회의 회원입니다.">
              <input id="coi" maxLength={500} className="input" value={draft.conflictOfInterest} onChange={(e) => update({ conflictOfInterest: e.target.value })} />
            </Field>
            <Field label="내부 메모 (공개되지 않음)" id="memo">
              <textarea id="memo" maxLength={2000} className="input" rows={2} value={draft.internalMemo} onChange={(e) => update({ internalMemo: e.target.value })} />
            </Field>
              </div>
            </details>
            {(init.firstPublishedAt || draft.corrections.length > 0) && (
              <details className="group px-4" open={draft.corrections.length > init.lockedCorrections}>
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden">정정 기록{draft.corrections.length > 0 ? ` (${draft.corrections.length})` : ''}</summary>
                <div className="pb-6">
              <p className="hint -mt-2 mb-3">사실관계를 바로잡을 때만 씁니다. 정정 내역은 기사 아래에 공개되며, 이미 공개된 정정 기록은 지울 수 없습니다. 최초 발행일은 바뀌지 않습니다.</p>
              <ul className="space-y-2">
                {draft.corrections.map((c, i) => (
                  <li key={i} className="border-t border-line pt-3">
                    <p className="font-bold">{c.date} · {c.reason || '정정'}</p>
                    <p>{c.content}</p>
                    {i >= init.lockedCorrections && (
                      <button type="button" className="btn btn-sm btn-danger mt-2" onClick={() => update((d) => ({ ...d, corrections: d.corrections.filter((_, j) => j !== i) }))}>이 정정 지우기 (아직 공개 전)</button>
                    )}
                  </li>
                ))}
              </ul>
              <div className="mt-3 grid grid-cols-1 gap-3 rounded border border-line-strong bg-white p-4">
                <Field label="정정 사유" id="cr-reason"><input id="cr-reason" maxLength={300} className="input" value={newCorrection.reason} onChange={(e) => setNewCorrection((s) => ({ ...s, reason: e.target.value }))} placeholder="예: 행사 장소 정정" /></Field>
                <Field label="정정 내용" id="cr-content"><textarea id="cr-content" maxLength={2000} className="input" rows={2} value={newCorrection.content} onChange={(e) => setNewCorrection((s) => ({ ...s, content: e.target.value }))} placeholder="예: 전시 장소를 ‘A갤러리’에서 ‘B갤러리’로 바로잡습니다." /></Field>
                <button type="button" className="btn" disabled={!newCorrection.content.trim()} onClick={() => {
                  update((d) => ({ ...d, corrections: [...d.corrections, { date: kstDateString(), reason: newCorrection.reason.trim(), content: newCorrection.content.trim() }] }))
                  setNewCorrection({ reason: '', content: '' })
                }}>정정 기록 추가 (오늘 날짜)</button>
              </div>
                </div>
              </details>
            )}
            <details className="group px-4">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-semibold [&::-webkit-details-marker]:hidden" id="seo-title">검색 노출 설정 (선택, 비워 두면 자동)</summary>
              <div className="space-y-4 pb-6">
                <SeoPanel key={restoreKey} draft={draft} update={update} siteName={init.siteName} siteUrl={init.siteUrl} slugLocked={init.slugLocked} slugBusy={Boolean(jobRunning)} />
              </div>
            </details>
          </div>

        </div>
      </div>

      <LibraryDialog dialogRef={libraryRef} onPick={(m) => attach(m)} />

      <dialog ref={dialogRef} onClose={() => setConfirm(null)} className="m-auto w-[min(36rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 backdrop:bg-black/50" aria-labelledby="confirm-title">
        <div className="p-6">
          {confirm === 'public' && errors.length > 0 ? (
            <>
              <h2 id="confirm-title" className="text-[1.375rem] font-bold">발행하기 전에 채울 것이 {errors.length}가지 있습니다</h2>
              <p className="mt-1 text-muted">누르면 그 칸으로 갑니다.</p>
              <ul className="mt-4 space-y-2">
                {errors.map((c, i) => (
                  <li key={i}>
                    <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 rounded-lg bg-error-tint px-4 text-left font-semibold text-error hover:brightness-95" onClick={() => { dialogRef.current?.close(); goToField(c.field) }}>
                      {c.message}
                      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6 6 6-6 6" /></svg>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex justify-end">
                <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>닫기</button>
              </div>
            </>
          ) : (
            <>
              <h2 id="confirm-title" className="text-[1.375rem] font-bold">{confirm === 'withdrawn' ? '이 기사를 비공개로 돌릴까요?' : isPublic ? '수정한 내용을 발행할까요?' : '이 기사를 발행할까요?'}</h2>
              {confirm === 'withdrawn' ? (
                <p className="mt-3">기사 화면·검색·RSS·사이트맵에서 빠집니다. 이미 퍼진 링크나 검색엔진에 저장된 내용은 바로 사라지지 않을 수 있습니다. 나중에 다시 발행할 수 있습니다.</p>
              ) : (
                <>
                  <p className="mt-3 font-bold">{draft.title}</p>
                  <p className="mt-2 text-[0.9375rem] text-muted">발행 후 기사 주소(/articles/{draft.slug})는 바뀌지 않습니다. 1~5분 뒤 독자 화면에 보입니다.</p>
                  {warnings.length > 0 && (
                    <details className="mt-3 rounded-lg bg-warn-tint px-3">
                      <summary className="flex min-h-11 cursor-pointer items-center font-bold text-warn">확인하면 좋은 점 {warnings.length}가지 (발행은 가능)</summary>
                      <ul className="list-disc pb-3 pl-5 text-[0.9375rem]">{warnings.map((w, i) => <li key={i}>{w.message}</li>)}</ul>
                    </details>
                  )}
                </>
              )}
              <div className="mt-6 flex flex-wrap justify-end gap-2">
                <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>취소</button>
                <button type="button" className={`btn ${confirm === 'withdrawn' ? 'btn-danger' : 'btn-primary'}`} onClick={() => void submitRelease()}>
                  {confirm === 'withdrawn' ? '비공개로 돌리기' : '발행하기'}
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </div>
  )
}

/** 'www.example.kr' 처럼 앞부분을 빼고 적은 주소에 https:// 를 붙인다 */
function withScheme(v: string) {
  const t = v.trim()
  return t && !/^[a-z][a-z0-9+.-]*:/i.test(t) && /^[\w-]+(\.[\w-]+)+/.test(t) ? `https://${t}` : t
}

function confirmBrowser(msg: string) {
  return typeof window !== 'undefined' && window.confirm(msg)
}

function Field({ label, id, hint, error, labelHidden, children }: { label: string; id: string; hint?: string; error?: string; labelHidden?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={labelHidden ? 'sr-only' : 'label'}>{label}</label>
      {children}
      {hint && <p className="hint">{hint}</p>}
      {error && <p className="mt-1 font-bold text-error">{error}</p>}
    </div>
  )
}

function SaveIndicator({ save, onRetry }: { save: SaveState; onRetry: () => void }) {
  const text =
    save.kind === 'saved' ? `저장됨 · ${save.at ? formatDateTime(save.at) : ''}` :
    save.kind === 'saving' ? '저장 중…' :
    save.kind === 'dirty' ? '저장 안 된 변경 있음 (잠시 후 자동 저장)' :
    save.kind === 'conflict' ? '저장 멈춤: 다른 곳에서 수정됨' : `저장 실패: ${save.message ?? ''}`
  const cls = save.kind === 'saved' ? 'text-indigo' : save.kind === 'error' || save.kind === 'conflict' ? 'text-error' : 'text-warn'
  return (
    <div>
      <p role="status" aria-live="polite" className={`font-semibold ${cls}`}>{text}</p>
      {save.kind === 'error' && <button type="button" className="btn btn-sm mt-2" onClick={onRetry}>다시 저장하기</button>}
    </div>
  )
}

/** 점검 항목을 누르면 해당 칸으로 간다 (접힌 칸은 펼친다) */
function goToField(field: string) {
  const alias: Record<string, string> = { body: 'section-3', event: 'ev-name', sources: 'sources', representativeMediaId: 'section-2' }
  const id = field.startsWith('photo-') ? `alt-${field.slice(6)}` : alias[field] ?? field
  const el = document.getElementById(id)
  if (!el) return
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.focus({ preventScroll: true })
}

function Checks({ errors, warnings, tried, onGo }: { errors: Check[]; warnings: Check[]; tried: boolean; onGo: (field: string) => void }) {
  const item = (c: Check, i: number, tone: string) => (
    <li key={i}>
      <button type="button" className={`inline-flex min-h-9 items-center text-left underline decoration-1 underline-offset-4 hover:decoration-2 ${tone}`} onClick={() => onGo(c.field)}>
        {c.message}
      </button>
    </li>
  )
  return (
    <div id="checks" tabIndex={-1} className="outline-none">
      <p className="font-semibold">발행 전 점검</p>
      {errors.length === 0 && (
        <p className="mt-1 flex items-center gap-1.5 text-indigo">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4.5 4.5L19 7" /></svg>
          필수 항목을 모두 갖췄습니다.
        </p>
      )}
      {errors.length > 0 && (
        <>
          <p className={`text-base ${tried ? 'font-bold text-error' : 'text-muted'}`}>발행하려면 채울 것 {errors.length}가지 (누르면 그 칸으로 갑니다)</p>
          <ul className="mt-1 text-base">{errors.map((c, i) => item(c, i, tried ? 'text-error' : 'text-ink'))}</ul>
        </>
      )}
      {warnings.length > 0 && (
        <details className="mt-2 text-base">
          <summary className="flex min-h-9 cursor-pointer items-center font-semibold text-warn">권장 사항 {warnings.length}개</summary>
          <ul className="mt-1">{warnings.map((c, i) => item(c, i, 'text-ink'))}</ul>
        </details>
      )}
    </div>
  )
}

function SourcesEditor({ sources, onChange }: { sources: Draft['sources']; onChange: (s: Draft['sources']) => void }) {
  const set = (i: number, p: Partial<Draft['sources'][number]>) => onChange(sources.map((s, j) => (j === i ? { ...s, ...p } : s)))
  // 오른쪽 좁은 칸에서도 읽히도록 한 줄에 칸 하나, 칸마다 이름표를 붙인다
  return (
    <div>
      <p className="label">출처</p>
      <p className="hint mb-2">이 기사를 쓸 때 근거로 삼은 자료입니다. 기사 맨 아래 ‘출처’에 공개됩니다.</p>
      <ul className="space-y-3">
        {sources.map((s, i) => (
          <li key={i} className="space-y-2.5 rounded-lg border border-line bg-[#fafbfc] p-3">
            <p className="text-[0.8571rem] font-semibold text-muted">출처 {i + 1}</p>
            <div>
              <label htmlFor={`src-type-${i}`} className="label">자료 종류</label>
              <select id={`src-type-${i}`} aria-label={`출처 ${i + 1} 종류`} className="input" value={s.type} onChange={(e) => set(i, { type: e.target.value as (typeof SOURCE_TYPES)[number] })}>
                {SOURCE_TYPES.map((t) => <option key={t} value={t}>{SOURCE_TYPE_LABEL[t]}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`src-name-${i}`} className="label">자료 이름</label>
              <input id={`src-name-${i}`} maxLength={200} aria-label={`출처 ${i + 1} 이름`} className="input" value={s.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="예: ○○협회 공지 ‘공모전 당선작 발표’" />
            </div>
            <div>
              <label htmlFor={`src-url-${i}`} className="label">주소 <span className="font-normal text-muted">(있으면)</span></label>
              <input id={`src-url-${i}`} maxLength={2000} aria-label={`출처 ${i + 1} 주소`} className="input" value={s.url} onChange={(e) => set(i, { url: e.target.value.trim() })} onBlur={(e) => set(i, { url: withScheme(e.target.value) })} placeholder="https://" />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex min-h-9 items-center gap-2 text-[0.9286rem]"><input type="checkbox" className="size-[1.1rem]" checked={s.isPublic} onChange={(e) => set(i, { isPublic: e.target.checked })} />기사에 공개</label>
              <button type="button" className="btn btn-sm btn-ghost text-error hover:bg-error-tint" onClick={() => onChange(sources.filter((_, j) => j !== i))}>이 출처 지우기</button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-sm mt-3 w-full" onClick={() => onChange([...sources, { name: '', url: '', type: 'official', isPublic: true, checkedAt: kstDateString() }])}>+ 출처 추가</button>
    </div>
  )
}

function SeoPanel({ draft, update, siteName, siteUrl, slugLocked, slugBusy }: { draft: Draft; update: (p: Partial<Draft>) => void; siteName: string; siteUrl: string; slugLocked: boolean; slugBusy: boolean }) {
  const title = seoTitleDefault(draft, siteName)
  const desc = seoDescriptionDefault(draft)
  const [tagText, setTagText] = useState(draft.tags.join(', '))
  const [slugText, setSlugText] = useState(draft.slug)
  const slugOk = SLUG_RE.test(slugText) && slugText !== 'page' && slugText.length <= 80
  return (
    <>
      <p className="text-base text-muted">검색엔진 최적화(SEO)는 검색 결과에 기사가 잘 보이도록 정보를 정리하는 일입니다. 아래를 비워 두어도 제목·요약으로 자동 작성됩니다. 검색 순위나 노출을 보장하지는 않습니다.</p>
      <Field label="검색 제목 (비우면 ‘기사 제목 | 신문 이름’)" id="seoTitle" hint={`지금 쓰일 제목: ${title} (${title.length}자 · 한글은 30~40자 이후 잘려 보일 수 있습니다. 참고만 하세요)`}>
        <input id="seoTitle" maxLength={200} className="input" value={draft.seoTitle} onChange={(e) => update({ seoTitle: e.target.value })} placeholder={title} />
      </Field>
      <Field label="검색 설명 (비우면 요약·첫 문단에서 자동)" id="seoDescription" hint={`${desc.length}자 · 80~150자 정도가 알맞습니다.`}>
        <textarea id="seoDescription" maxLength={300} className="input" rows={3} value={draft.seoDescription} onChange={(e) => update({ seoDescription: e.target.value })} placeholder={desc} />
      </Field>
      <Field label="기사 주소 (고유 주소, slug)" id="slug" hint={slugLocked ? '이미 공개된 기사라 주소가 잠겨 있습니다. (검색엔진·공유 링크 보호)' : '영문 소문자·숫자·하이픈(-)만. 예: 2026-calligraphy-contest. 처음 공개되면 바꿀 수 없습니다.'}>
        <div className="flex items-center gap-1">
          <span className="text-base text-muted">/articles/</span>
          <input
            id="slug"
            className="input"
            maxLength={80}
            value={slugText}
            disabled={slugLocked || slugBusy}
            aria-invalid={!slugOk || undefined}
            aria-describedby="slug-msg"
            onChange={(e) => {
              const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-{2,}/g, '-')
              setSlugText(v)
              if (SLUG_RE.test(v) && v !== 'page') update({ slug: v })
            }}
          />
        </div>
        {!slugOk && <p id="slug-msg" className="mt-1 text-[0.9286rem] font-semibold text-error">주소는 영문 소문자·숫자로 시작하고 끝나야 하며, 맞는 주소가 될 때까지 이전 주소(/articles/{draft.slug})가 그대로 저장됩니다.</p>}
        {slugBusy && !slugLocked && <p className="hint">발행 작업이 진행 중이라 끝날 때까지 주소를 바꿀 수 없습니다.</p>}
      </Field>
      <div>
        <p className="label">핵심 내용 (기사 위에 공개되는 2~4줄 요약, 선택)</p>
        {draft.keyPoints.map((k, i) => (
          <div key={i} className="mb-2 flex gap-2">
            <input aria-label={`핵심 내용 ${i + 1}`} className="input" value={k} onChange={(e) => update({ keyPoints: draft.keyPoints.map((x, j) => (j === i ? e.target.value : x)) })} />
            <button type="button" className="btn btn-sm btn-danger flex-none" onClick={() => update({ keyPoints: draft.keyPoints.filter((_, j) => j !== i) })}>지우기</button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          {draft.keyPoints.length < 4 && <button type="button" className="btn btn-sm" onClick={() => update({ keyPoints: [...draft.keyPoints, ''] })}>+ 한 줄 추가</button>}
          <button type="button" className="btn btn-sm" onClick={() => update({ keyPoints: extractKeyPoints(draft.body) })}>본문 첫 문장들로 채우기</button>
        </div>
        <p className="hint">자동으로 채운 문장은 반드시 읽고 고쳐 주세요. 본문에 없는 사실을 넣지 마세요.</p>
      </div>
      <Field label="주제어 (태그, 쉼표로 구분, 최대 10개)" id="tags" hint="인물·기관·주제 중심으로 꼭 필요한 것만. 예: 공모전, 한글서예">
        <input id="tags" className="input" value={tagText} onChange={(e) => setTagText(e.target.value)} onBlur={() => update({ tags: [...new Set(tagText.split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 10) })} />
      </Field>
      <div>
        <p className="label">검색 결과 예시 (실제 표시와 다를 수 있음)</p>
        <div className="rounded border border-line p-3">
          <p className="text-[0.95rem] text-muted">{siteUrl.replace(/^https?:\/\//, '')}/articles/{draft.slug}</p>
          <p className="text-[1.25rem] text-[#1a0dab]">{title}</p>
          <p className="text-base">{desc || '(설명 없음)'}</p>
        </div>
        <p className="hint">Google·네이버 형식을 참고한 예시입니다. 실제 검색 결과와 순위는 검색 서비스가 정합니다.</p>
      </div>
    </>
  )
}

function Compare({ mine, saved }: { mine: Draft; saved: Draft }) {
  const rows: [string, string, string][] = [
    ['제목', mine.title, saved.title],
    ['부제', mine.subtitle, saved.subtitle],
    ['요약', mine.summary, saved.summary],
    ['본문', bodyToText(sanitizeBody(mine.body)).slice(0, 600), bodyToText(sanitizeBody(saved.body)).slice(0, 600)],
  ]
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="w-full min-w-[36rem] border-collapse bg-white text-base">
        <thead><tr><th className="border p-2 text-left">항목</th><th className="border p-2 text-left">보관한 내 내용</th><th className="border p-2 text-left">지금 저장된 내용</th></tr></thead>
        <tbody>
          {rows.map(([k, a, b]) => (
            <tr key={k} className={a !== b ? 'bg-warn-tint' : ''}><th className="border p-2 text-left align-top">{k}{a !== b && ' (다름)'}</th><td className="border p-2 align-top whitespace-pre-wrap">{a}</td><td className="border p-2 align-top whitespace-pre-wrap">{b}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
