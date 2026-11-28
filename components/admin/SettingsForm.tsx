'use client'

import { useState, useTransition } from 'react'
import { requestSettingsRelease, saveSettings } from '@/app/admin/actions'
import { OFFLINE_SAVE } from '@/lib/admin/errors'
import type { Site } from '@/lib/content/schema'

const PAGE_LABELS: [keyof Site['pages'], string, string][] = [
  ['about', '신문 소개', '창간사·발행인 소개 (/about)'],
  ['editorialPolicy', '편집·윤리 방침', '/editorial-policy'],
  ['corrections', '정정·반론 요청 안내', '/corrections'],
  ['contact', '기사 제보 안내', '/contact'],
  ['privacy', '개인정보처리방침', '/privacy'],
  ['youthProtection', '청소년보호정책', '/youth-protection'],
]

// 신문사 정보는 주제별 화면으로 나눈다. 화면마다 자기 칸만 보이고, 저장할 때 나머지 값은 그대로 둔다.
export type SettingsSection = 'basic' | 'registration' | 'pages' | 'search'

export function SettingsForm({ initial, version, canEdit, section }: { initial: Site; version: number; canEdit: boolean; section: SettingsSection }) {
  const [site, setSite] = useState(initial)
  const [ver, setVer] = useState(version)
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [regConfirmed, setRegConfirmed] = useState(initial.registration.status === 'registered')
  // 공식 SNS 주소는 적은 그대로(빈 줄 포함) 두고 저장할 때 줄로 나눈다. 바로 나누면 Enter 로 새 줄을 못 연다
  const [sameAs, setSameAs] = useState(initial.sameAs.join('\n'))
  const [pending, start] = useTransition()
  const set = <K extends keyof Site>(k: K, v: Site[K]) => setSite((s) => ({ ...s, [k]: v }))
  const registered = site.registration.status === 'registered'

  // 저장하면 곧바로 독자 화면 반영(설정 발행)까지 요청한다. 단계가 둘이면 처음 쓰는 사람이 반영을 빠뜨린다
  const save = () =>
    start(async () => {
      if (section === 'registration' && registered && (!regConfirmed || !site.registration.number.trim() || !site.registration.registeredAt)) {
        return setMsg({ tone: 'error', text: '‘등록 완료’로 바꾸려면 등록번호·등록일을 입력하고 등록증을 직접 확인했다고 체크하세요.' })
      }
      let saved = false
      try {
        const r = await saveSettings({ ...site, sameAs: sameAs.split('\n').map((x) => x.trim()).filter(Boolean) }, ver)
        if (!r.ok) return setMsg({ tone: 'error', text: r.message })
        saved = true
        setVer(r.version)
        const p = await requestSettingsRelease(crypto.randomUUID())
        setMsg(
          !p.ok
            ? { tone: 'error', text: `저장했습니다. 독자 화면에 반영하지 못했습니다. ${p.message}` }
            : p.triggered
              ? { tone: 'ok', text: '저장했습니다. 몇 분 뒤 독자 화면에서 확인하세요.' }
              : { tone: 'error', text: `저장했습니다. 독자 화면에 반영하지 못했습니다. ${p.triggerMessage}` },
        )
      } catch {
        setMsg({ tone: 'error', text: saved ? '저장했습니다. 연결이 끊겨 독자 화면에 반영하지 못했습니다. 잠시 뒤 다시 저장하세요.' : OFFLINE_SAVE })
      }
    })

  const text = (label: string, k: keyof Site, hint?: string, type = 'text') => (
    <div>
      <label htmlFor={`s-${k}`} className="label">{label}</label>
      <input id={`s-${k}`} type={type} className="input" disabled={!canEdit} value={site[k] as string} onChange={(e) => set(k, e.target.value as never)} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  )

  return (
    <form onSubmit={(e) => { e.preventDefault(); save() }} className={section === 'search' ? 'space-y-5' : 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]'}>
      <div className={section === 'search' ? 'space-y-5' : 'card overflow-hidden'}>
      <div className={section === 'search' ? 'space-y-5' : 'space-y-6 p-5 md:p-7'}>
      {section === 'basic' && (
        <div className="space-y-5">
          {text('신문 이름 (제호)', 'name', '정식 등록 전까지는 가칭입니다. 같은 이름이 있는지는 등록 기관에서 확인하세요.')}
          {text('영문 이름', 'nameEn')}
          {text('신문 이름 아래 한 줄 문구 (표어)', 'motto')}
          {text('슬로건', 'slogan')}
          <div>
            <label htmlFor="s-description" className="label">신문 설명</label>
            <textarea id="s-description" className="input" rows={3} disabled={!canEdit} value={site.description} onChange={(e) => set('description', e.target.value)} />
            <p className="hint">검색 결과와 신문 소개에 쓰이는 한두 문장입니다.</p>
          </div>
        </div>
      )}

      {section === 'registration' && (
        <div className="space-y-5">
          <div>
            <label htmlFor="s-reg" className="label">등록 상태</label>
            <select id="s-reg" className="input" disabled={!canEdit} value={site.registration.status} onChange={(e) => set('registration', { ...site.registration, status: e.target.value as 'preparing' | 'registered' })}>
              <option value="preparing">창간 준비 중 (등록 전)</option>
              <option value="registered">등록 완료</option>
            </select>
          </div>
          {registered && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#efd9a8] bg-warn-tint/50 p-4 md:grid-cols-3">
              <div>
                <label htmlFor="s-regno" className="label">등록번호</label>
                <input id="s-regno" className="input" disabled={!canEdit} value={site.registration.number} onChange={(e) => set('registration', { ...site.registration, number: e.target.value })} placeholder="예: 경기, 아00000" />
              </div>
              <div>
                <label htmlFor="s-regdate" className="label">등록일</label>
                <input id="s-regdate" type="date" className="input" disabled={!canEdit} value={site.registration.registeredAt} onChange={(e) => set('registration', { ...site.registration, registeredAt: e.target.value })} />
              </div>
              <div>
                <label htmlFor="s-regauth" className="label">등록 관청</label>
                <input id="s-regauth" className="input" disabled={!canEdit} value={site.registration.authority} onChange={(e) => set('registration', { ...site.registration, authority: e.target.value })} />
              </div>
              <label className="flex min-h-10 items-center gap-2 font-semibold md:col-span-3">
                <input type="checkbox" className="size-[1.15rem]" disabled={!canEdit} checked={regConfirmed} onChange={(e) => setRegConfirmed(e.target.checked)} />
                등록증 원본을 직접 확인했고 위 정보가 등록증과 같습니다.
              </label>
            </div>
          )}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {text('발행인', 'publisher')}
            {text('편집인', 'editor')}
            {text('발행소 주소', 'address')}
            {text('전화', 'phone')}
            {text('업무용 이메일 (제보·정정 요청 받는 곳)', 'email', '확정 전에는 비워 두세요. 비어 있으면 화면에 주소를 표시하지 않습니다.', 'email')}
            {text('청소년보호책임자', 'youthOfficer')}
            {text('창간일', 'foundedAt', undefined, 'date')}
          </div>
        </div>
      )}

      {section === 'pages' && (
        <div className="space-y-4">
          <details className="rounded-xl bg-[#f6f7f9] px-4 py-1">
            <summary className="flex min-h-10 cursor-pointer items-center font-semibold">글 쓰는 방법 보기</summary>
            <p className="pb-3 text-[0.9643rem] leading-relaxed">
              빈 줄로 문단을 나눕니다. ‘## ’로 시작하면 소제목, ‘- ’로 시작하면 목록입니다. {'{제호} {발행인} {이메일} {연락처} {청소년보호책임자}'}는 ‘신문 이름·소개’와 ‘등록 정보’에 적은 값으로 바뀝니다.
            </p>
          </details>
          <ul className="overflow-hidden rounded-xl border border-line">
            {PAGE_LABELS.map(([k, label, where]) => (
              <li key={k} className="border-b border-line last:border-b-0">
                <details className="px-4">
                  <summary className="flex min-h-12 cursor-pointer items-center gap-3 font-semibold">
                    {label}
                    <span className="ml-auto text-[0.8571rem] font-normal text-muted">{where}</span>
                  </summary>
                  <div className="pb-4">
                    <label htmlFor={`p-${k}`} className="label">{label} <span className="font-normal text-muted">{where}</span></label>
                    <textarea id={`p-${k}`} className="input font-mono text-[0.9286rem]" rows={12} disabled={!canEdit} value={site.pages[k]} onChange={(e) => set('pages', { ...site.pages, [k]: e.target.value })} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
          <label className="flex min-h-11 items-start gap-3 pt-1 text-[0.9643rem]">
            <input type="checkbox" className="mt-0.5 size-[1.15rem] shrink-0" disabled={!canEdit} checked={site.policiesConfirmed} onChange={(e) => set('policiesConfirmed', e.target.checked)} />
            <span>
              <span className="block font-semibold">안내 문서 6개에서 ‘초안’ 표시 빼기</span>
              <span className="block text-muted">연락처와 처리 방법을 모두 확인한 뒤 선택하세요.</span>
            </span>
          </label>
        </div>
      )}

      {section === 'search' && (
        <div className="space-y-5">
          <p className="hint">구글·네이버·Bing 같은 일반 검색과 AI 검색(ChatGPT·Claude·Perplexity 검색)은 늘 허용, AI 학습용 수집은 늘 차단합니다. 운영 도메인을 연결하면 적용됩니다.</p>
          <details className="rounded-xl border border-line px-4">
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold">검색 사이트 소유권 확인 값·공식 SNS <span className="ml-1.5 font-normal text-muted">(기술 관리자용)</span></summary>
            <div className="space-y-5 pb-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <label htmlFor="v-google" className="label">Google 소유권 확인 값</label>
                  <input id="v-google" className="input" disabled={!canEdit} value={site.verification.google} onChange={(e) => set('verification', { ...site.verification, google: e.target.value.trim() })} placeholder="메타 태그 content 값" />
                </div>
                <div>
                  <label htmlFor="v-naver" className="label">네이버 소유권 확인 값</label>
                  <input id="v-naver" className="input" disabled={!canEdit} value={site.verification.naver} onChange={(e) => set('verification', { ...site.verification, naver: e.target.value.trim() })} />
                </div>
                <div>
                  <label htmlFor="v-bing" className="label">Bing 소유권 확인 값</label>
                  <input id="v-bing" className="input" disabled={!canEdit} value={site.verification.bing} onChange={(e) => set('verification', { ...site.verification, bing: e.target.value.trim() })} />
                </div>
              </div>
              <div>
                <label htmlFor="s-sameas" className="label">공식 SNS·채널 주소 (한 줄에 하나, https 만, 승인된 것만)</label>
                <textarea id="s-sameas" className="input" rows={3} disabled={!canEdit} value={sameAs} onChange={(e) => setSameAs(e.target.value)} />
              </div>
            </div>
          </details>
        </div>
      )}


      </div>
      {canEdit && (
        <div className={`sticky bottom-0 z-10 flex flex-wrap items-center gap-x-4 gap-y-2 bg-white/95 py-3 backdrop-blur-sm ${section === 'search' ? '' : 'border-t border-line px-5 md:px-7'}`}>
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? '저장하는 중…' : '저장하고 독자 화면에 반영'}
          </button>
          {msg && <p role={msg.tone === 'error' ? 'alert' : 'status'} className={`text-[0.9643rem] font-semibold leading-snug ${msg.tone === 'error' ? 'text-error' : 'text-indigo'}`}>{msg.text}</p>}
        </div>
      )}
      </div>

      {/* 독자 화면에 나오는 모습 (입력하는 대로 바뀐다) */}
      {section === 'basic' && (
        <aside aria-label="독자 화면 미리보기" className="card overflow-hidden xl:sticky xl:top-6">
          <p className="panel-head min-h-0 py-2.5 text-[0.8571rem] font-semibold text-muted">독자 화면 맨 위</p>
          <div className="px-5 py-6 text-center">
            <p className="font-brush text-[2rem] leading-none">{site.name || '신문 이름'}</p>
            <p className="mt-3 text-[0.8571rem] tracking-[0.3em] text-muted">{site.motto || '한 줄 문구'}</p>
          </div>
          <p className="border-y border-line bg-[#fafbfc] px-5 py-2.5 text-[0.8571rem] font-semibold text-muted">검색 결과에서</p>
          <div className="px-5 py-4">
            <p className="text-[1.0714rem] text-[#1a0dab]">{site.name || '신문 이름'}</p>
            <p className="mt-0.5 line-clamp-3 text-[0.9286rem] leading-relaxed text-muted">{site.description || '신문 설명이 여기에 나옵니다.'}</p>
          </div>
        </aside>
      )}
      {section === 'registration' && (
        <aside aria-label="독자 화면 미리보기" className="card overflow-hidden xl:sticky xl:top-6">
          <p className="panel-head min-h-0 py-2.5 text-[0.8571rem] font-semibold text-muted">모든 페이지 맨 아래 (판권)</p>
          <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 bg-dark px-5 py-5 text-[0.9286rem] text-white">
            {(
              [
                ['제호', site.name],
                ['등록번호', registered ? site.registration.number : '등록 전'],
                ['등록일', registered ? site.registration.registeredAt : '등록 전'],
                ['발행인', site.publisher],
                ['편집인', site.editor],
                ['청소년보호책임자', site.youthOfficer],
                ['발행소', site.address],
                ['대표 연락처', site.phone],
                ['이메일', site.email],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-on-dark-muted">{k}</dt>
                <dd className={v ? '' : 'text-on-dark-muted'}>{v || '미정'}</dd>
              </div>
            ))}
          </dl>
          <p className="px-5 py-3 text-[0.8571rem] text-muted">비워 둔 칸은 ‘미정’으로 보입니다. 확정된 값만 적으세요.</p>
        </aside>
      )}
      {section === 'pages' && (
        <aside aria-label="문서 바로 보기" className="card overflow-hidden xl:sticky xl:top-6">
          <p className="panel-head min-h-0 py-2.5 text-[0.8571rem] font-semibold text-muted">독자 화면에서 보기</p>
          <ul className="rows">
            {PAGE_LABELS.map(([k, label, where]) => (
              <li key={k}>
                <a href={where.match(/\/[a-z-]+/)?.[0] ?? '/'} target="_blank" rel="noopener" className="flex min-h-11 items-center justify-between gap-3 px-5 text-[0.9643rem] hover:bg-[#fafbfc]">
                  {label}
                  <span className="text-[0.8571rem] text-muted">{where.match(/\/[a-z-]+/)?.[0]}</span>
                </a>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </form>
  )
}
