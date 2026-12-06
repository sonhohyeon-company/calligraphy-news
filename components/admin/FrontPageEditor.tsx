'use client'

import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import Link from 'next/link'
import { useRef, useState, useTransition } from 'react'
import { requestSettingsRelease, saveHomeSettings } from '@/app/admin/actions'
import { OFFLINE_SAVE } from '@/lib/admin/errors'
import type { HomeCandidate } from '@/lib/admin/home'
import type { MediaRow } from '@/lib/admin/revision'
import { formatDateTime } from '@/lib/dates'
import { thumbKey } from './editor/PhotoPanel'
import { useSignedUrls } from './useSignedUrls'

type Slot = 'featuredArticleId' | 'featuredWorkId'
const SLOT: Record<Slot, { name: string; auto: string; where: string }> = {
  featuredArticleId: { name: '머리기사', auto: '자동: 가장 최근에 발행한 기사', where: '1면 가운데에 큰 사진·큰 제목으로 나옵니다.' },
  featuredWorkId: { name: '이 주의 작품', auto: '자동: 석문이 적힌 가장 최근 작품', where: '1면 오른쪽에 작품 전체와 석문이 나옵니다. 사진 ‘작품 정보’에 석문이나 작품명을 적은 기사만 고를 수 있습니다.' },
}

// 신문 1면 미리보기: 독자가 보는 1면 짜임 그대로. 직접 고르는 두 칸(머리기사·이 주의 작품)을 눌러 바로 바꾼다.
// 고르고 ‘이 기사로 바꾸기’를 누르면 저장과 독자 화면 반영까지 한 번에 한다.
export function FrontPageEditor({ list, media, initial, canEdit }: { list: HomeCandidate[]; media: MediaRow[]; initial: Record<Slot, string>; canEdit: boolean }) {
  const [v, setV] = useState(initial)
  const [slot, setSlot] = useState<Slot>('featuredArticleId')
  const [pick, setPick] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pending, start] = useTransition()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const byId = new Map(media.map((m) => [m.id, m]))
  const urls = useSignedUrls(media.map((m) => thumbKey(m)))
  const works = list.filter((a) => a.work)
  const url = (a?: HomeCandidate) => (a ? urls[thumbKey(byId.get(a.mediaId))] : undefined)
  // 지금 독자 화면에 나오는 기사 (자동이면 자동으로 정해지는 기사)
  const shown = (s: Slot) => list.find((a) => a.id === v[s]) ?? (s === 'featuredArticleId' ? list[0] : works.find((a) => a.id !== (list.find((x) => x.id === v.featuredArticleId) ?? list[0])?.id))

  const open = (s: Slot) => {
    setSlot(s)
    setPick(v[s])
    setMsg(null)
    dialogRef.current?.showModal()
  }
  const apply = () =>
    start(async () => {
      const next = { ...v, [slot]: pick }
      let saved = false
      try {
        const r = await saveHomeSettings(next)
        if (!r.ok) return setMsg({ ok: false, text: r.message })
        saved = true
        setV(next)
        dialogRef.current?.close()
        const p = await requestSettingsRelease(crypto.randomUUID())
        setMsg(!p.ok ? { ok: false, text: `저장했습니다. 독자 화면에 반영하지 못했습니다. ${p.message}` } : p.triggered ? { ok: true, text: `${SLOT[slot].name}을(를) 바꿨습니다. 몇 분 뒤 독자 화면에 보입니다.` } : { ok: false, text: `저장했습니다. 독자 화면에 반영하지 못했습니다. ${p.triggerMessage}` })
      } catch {
        setMsg({ ok: false, text: saved ? '저장했습니다. 연결이 끊겨 독자 화면에 반영하지 못했습니다. 잠시 뒤 다시 바꿔 주세요.' : OFFLINE_SAVE })
      }
    })

  const slotBox = (s: Slot, big: boolean) => {
    const a = shown(s)
    const img = url(a)
    const m = a ? byId.get(a.mediaId) : undefined
    // 독자 화면 규칙과 같게: 작품(석문·작품명)이거나 세로로 긴 사진은 자르지 않고 매트 위에 온전히
    const whole = !big || Boolean(a?.work) || (m ? m.height > m.width : false)
    return (
      <div className="flex h-full flex-col rounded-lg border-2 border-indigo bg-white p-2.5">
        <p className="flex flex-wrap items-center justify-between gap-x-1 text-[0.75rem] font-bold text-indigo">
          {SLOT[s].name}
          <span className="font-medium text-muted">{v[s] ? '직접 고름' : '자동'}</span>
        </p>
        <div className={`mt-1.5 flex items-center justify-center overflow-hidden rounded bg-mat ${big ? 'aspect-[3/2]' : 'aspect-[3/4]'}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {img ? <img src={img} alt="" className={`h-full w-full ${whole ? 'object-contain p-1' : 'object-cover'}`} /> : <span className="text-[0.75rem] text-muted">사진 없음</span>}
        </div>
        <p className={`mt-1.5 line-clamp-2 font-bold leading-snug ${big ? 'text-[0.9375rem]' : 'text-[0.8125rem]'}`}>{a?.title ?? '아직 없음'}</p>
        {canEdit && (
          <button type="button" onClick={() => open(s)} className="btn btn-primary btn-sm mt-2.5 w-full whitespace-normal py-1.5 leading-tight">
            {SLOT[s].name} 바꾸기
          </button>
        )}
      </div>
    )
  }
  const auto = (label: string, h: string) => (
    <div className={`flex items-center justify-center rounded-md border border-dashed border-[#c9ced6] bg-[#fafbfc] px-2 text-center text-[0.75rem] text-muted ${h}`}>
      {label}
      <br />
      (자동)
    </div>
  )

  const choices = slot === 'featuredArticleId' ? list.slice(0, 12) : works
  return (
    <section aria-labelledby="fp-title" className="card overflow-hidden">
      <div className="panel-head">
        <h2 id="fp-title" className="card-title">신문 1면</h2>
        <a href="/" target="_blank" rel="noopener" className="more min-h-0">
          독자 화면에서 보기<span className="sr-only"> (새 창)</span>
        </a>
      </div>
      <div className="p-4 md:p-5">
      <p className="text-[0.9643rem] text-muted">
        <span className="font-semibold text-indigo">쪽빛 테두리 칸</span>은 눌러서 직접 고르고, 점선 칸은 기사를 발행하면 자동으로 채워집니다.
      </p>

      {/* 1면 축소판 */}
      <div className="mt-3 rounded-xl border border-line bg-[#fafbfc] p-3 md:p-4">
        <p className="font-brush text-center text-[1.125rem] leading-none">{DEFAULT_SITE.name}</p>
        <div className="mt-2 border-t-2 border-ink pt-2.5">
          {/* 좁은 화면: 주요 뉴스를 위 한 줄로 올리고 직접 고르는 두 칸을 나란히 (칸이 너무 좁아지지 않게) */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1.1fr)]">
            {auto('주요 뉴스 5건', 'col-span-2 h-10 sm:col-span-1 sm:h-full')}
            {slotBox('featuredArticleId', true)}
            {slotBox('featuredWorkId', false)}
          </div>
          <div className="mt-2 grid gap-2">
            {auto('공모전·전시 일정 4건', 'h-10')}
            {auto('작품 갤러리 4점', 'h-10')}
            <div className="grid grid-cols-5 gap-1.5">{['전시·행사', '공모전', '작가 이야기', '칼럼', '교육·학술'].map((c) => <div key={c}>{auto(c, 'h-14')}</div>)}</div>
          </div>
        </div>
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`mt-3 text-[1rem] font-bold ${msg.ok ? 'text-indigo' : 'text-error'}`}>{msg.text}</p>}
      <p className="mt-3 text-[0.9286rem] text-muted">
        분야 칸의 순서는 <Link href="/admin/categories" className="link font-semibold">기사 분야</Link>에서 바꿉니다.
      </p>
      </div>

      <dialog ref={dialogRef} aria-labelledby="fp-dialog-title" className="m-auto max-h-[90dvh] w-[min(40rem,calc(100vw-2rem))] rounded-2xl bg-white p-0 backdrop:bg-black/50">
        <form method="dialog" onSubmit={(e) => { e.preventDefault(); apply() }} className="flex max-h-[90dvh] flex-col">
          <div className="border-b border-line p-5">
            <h2 id="fp-dialog-title" className="text-[1.375rem] font-bold">{SLOT[slot].name} 고르기</h2>
            <p className="mt-1 text-[0.9375rem] text-muted">{SLOT[slot].where}</p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
          <fieldset>
            <legend className="sr-only">{SLOT[slot].name} 고르기</legend>
            {[null, ...choices].map((a) => {
              const id = a?.id ?? ''
              const img = url(a ?? undefined)
              return (
                <label key={id || 'auto'} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-mat has-checked:bg-indigo-tint has-checked:shadow-[inset_0_0_0_2px_var(--color-indigo)]">
                  <input type="radio" name="fp-pick" className="size-5 shrink-0" checked={pick === id} onChange={() => setPick(id)} />
                  <span className="flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded bg-mat text-[0.75rem] text-muted">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {a ? img ? <img src={img} alt="" className="h-full w-full object-cover" /> : '사진 없음' : '자동'}
                  </span>
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug">{a ? a.title : SLOT[slot].auto}</span>
                    {a && <span className="block text-[0.875rem] text-muted">{slot === 'featuredWorkId' ? `작품 ‘${a.work}’ · ` : ''}{formatDateTime(a.publishedAt)} 발행</span>}
                  </span>
                </label>
              )
            })}
            {choices.length === 0 && <p className="p-3 text-muted">고를 수 있는 기사가 없습니다.</p>}
          </fieldset>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line p-4">
            {msg && !msg.ok && <p role="alert" className="mr-auto text-[0.9375rem] font-bold text-error">{msg.text}</p>}
            <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>취소</button>
            <button type="submit" className="btn btn-primary" disabled={pending || pick === v[slot]}>{pending ? '바꾸는 중…' : '이 기사로 바꾸기'}</button>
          </div>
        </form>
      </dialog>
    </section>
  )
}
