'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { deleteCategory, saveAuthor, saveCategory } from '@/app/admin/actions'
import { OFFLINE_ACTION, OFFLINE_SAVE } from '@/lib/admin/errors'

type Cat = { id?: string; slug: string; name: string; description: string; sortOrder: number }

export function CategoryEditor({ initial }: { initial: Cat }) {
  const router = useRouter()
  const [c, setC] = useState(initial)
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const isNew = !initial.id
  const k = initial.id ?? 'new'
  const dirty = c.name !== initial.name || c.slug !== initial.slug || c.sortOrder !== initial.sortOrder || c.description !== initial.description
  return (
    <div className="grid grid-cols-1 gap-2 px-4 py-3 md:grid-cols-[5rem_11rem_10rem_minmax(0,1fr)_auto] md:items-center">
      {isNew && <p className="font-semibold md:col-span-5">새 분야 추가</p>}
      <div><label htmlFor={`co-${k}`} className="label md:sr-only">순서</label><input id={`co-${k}`} type="number" className="input text-center tabular-nums" value={c.sortOrder} onChange={(e) => setC({ ...c, sortOrder: Number(e.target.value) })} /></div>
      <div><label htmlFor={`cn-${k}`} className="label md:sr-only">이름</label><input id={`cn-${k}`} className="input font-semibold" value={c.name} placeholder="분야 이름" onChange={(e) => setC({ ...c, name: e.target.value })} /></div>
      <div><label htmlFor={`cs-${k}`} className="label md:sr-only">주소 (영문)</label><input id={`cs-${k}`} className="input" value={c.slug} onChange={(e) => setC({ ...c, slug: e.target.value.toLowerCase() })} placeholder="예: news" /></div>
      <div><label htmlFor={`cd-${k}`} className="label md:sr-only">설명</label><input id={`cd-${k}`} className="input" value={c.description} placeholder="분야 설명 (독자 화면 분야 페이지 위)" onChange={(e) => setC({ ...c, description: e.target.value })} /></div>
      <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
        <button type="button" className={`btn btn-sm ${isNew || dirty ? 'btn-primary' : ''}`} disabled={pending || (!isNew && !dirty)} onClick={() => start(async () => {
          try {
            const r = await saveCategory(c)
            setMsg(r.ok ? '저장했습니다.' : r.message)
            if (r.ok) { router.refresh(); if (isNew) setC(initial) }
          } catch {
            setMsg(OFFLINE_SAVE)
          }
        })}>{isNew ? '추가' : '저장'}</button>
        {!isNew && <button type="button" className="btn btn-sm btn-ghost text-error hover:bg-error-tint" disabled={pending} onClick={() => {
          if (!confirm(`‘${initial.name}’ 분야를 삭제할까요?`)) return
          start(async () => {
            try {
              const r = await deleteCategory(initial.id!)
              setMsg(r.ok ? '삭제했습니다.' : r.message)
              if (r.ok) router.refresh()
            } catch {
              setMsg(OFFLINE_ACTION)
            }
          })
        }}>삭제</button>}
      </div>
      {msg && <p role="status" className="text-[0.9286rem] font-semibold text-indigo md:col-span-5">{msg}</p>}
    </div>
  )
}

type Au = { id?: string; slug: string; publicName: string; title: string; verifiedBio: string; links: { label: string; url: string }[]; active: boolean; linked: boolean }

const linksText = (links: Au['links']) => links.map((l) => `${l.label} ${l.url}`).join('\n')

export function AuthorEditor({ initial }: { initial: Au }) {
  const router = useRouter()
  const [a, setA] = useState(initial)
  // 공식 링크는 적은 그대로 두고, 저장할 때 줄마다 확인한다 (틀린 줄을 말없이 지우지 않는다)
  const [links, setLinks] = useState(() => linksText(initial.links))
  const [linkToMe, setLinkToMe] = useState(false)
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const isNew = !initial.id
  const k = initial.id ?? 'new'
  return (
    <div className="grid grid-cols-1 gap-0 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
        {isNew && <p className="font-semibold md:col-span-2">새 기자 추가</p>}
        <div><label htmlFor={`an-${k}`} className="label">공개 이름</label><input id={`an-${k}`} className="input" value={a.publicName} onChange={(e) => setA({ ...a, publicName: e.target.value })} /></div>
        <div><label htmlFor={`as-${k}`} className="label">주소 (영문)</label><input id={`as-${k}`} className="input" value={a.slug} onChange={(e) => setA({ ...a, slug: e.target.value.toLowerCase() })} placeholder="예: hong-gildong" /></div>
        <div className="md:col-span-2"><label htmlFor={`at-${k}`} className="label">직함</label><input id={`at-${k}`} className="input" value={a.title} onChange={(e) => setA({ ...a, title: e.target.value })} placeholder="예: 발행인 겸 편집인" /></div>
        <div className="md:col-span-2"><label htmlFor={`ab-${k}`} className="label">확인된 소개 (공개)</label><textarea id={`ab-${k}`} className="input" rows={4} value={a.verifiedBio} onChange={(e) => setA({ ...a, verifiedBio: e.target.value })} /></div>
        <div className="md:col-span-2">
          <label htmlFor={`al-${k}`} className="label">공식 링크 <span className="font-normal text-muted">(한 줄에 ‘이름 https://주소’)</span></label>
          <textarea id={`al-${k}`} className="input" rows={2} value={links} onChange={(e) => setLinks(e.target.value)} />
        </div>
        <div className="flex flex-wrap gap-x-6 md:col-span-2">
          <label className="flex min-h-10 items-center gap-2 text-[0.9643rem]"><input type="checkbox" className="size-[1.15rem]" checked={a.active} onChange={(e) => setA({ ...a, active: e.target.checked })} />작성자 목록에 표시</label>
          {!a.linked && <label className="flex min-h-10 items-center gap-2 text-[0.9643rem]"><input type="checkbox" className="size-[1.15rem]" checked={linkToMe} onChange={(e) => setLinkToMe(e.target.checked)} />내 계정의 기본 작성자로 연결</label>}
        </div>
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => {
            const lines = links.split('\n').map((l) => l.trim()).filter(Boolean)
            const parsed = lines.map((l) => l.match(/^(.*?)\s+(https:\/\/\S+)$/))
            const bad = lines.find((_, i) => !parsed[i])
            if (bad) return setMsg(`공식 링크 ‘${bad}’ 줄을 고쳐 주세요. 한 줄에 ‘이름 https://주소’ 꼴로 적습니다.`)
            start(async () => {
              try {
                const r = await saveAuthor({ id: a.id, slug: a.slug, publicName: a.publicName, title: a.title, verifiedBio: a.verifiedBio, links: parsed.map((m) => ({ label: m![1]!.trim(), url: m![2]! })), active: a.active, linkToMe })
                setMsg(r.ok ? '저장했습니다.' : r.message)
                if (r.ok) { router.refresh(); if (isNew) { setA(initial); setLinks(linksText(initial.links)) } }
              } catch {
                setMsg(OFFLINE_SAVE)
              }
            })
          }}>{isNew ? '추가' : '저장'}</button>
          {msg && <span role="status" className="text-[0.9286rem] font-semibold text-indigo">{msg}</span>}
        </div>
      </div>
      {/* 독자 화면에 나오는 모습 (기사 아래 기자 소개) */}
      <aside aria-label="독자 화면 미리보기" className="border-t border-line bg-[#fafbfc] p-5 lg:border-l lg:border-t-0">
        <p className="text-[0.8571rem] font-semibold text-muted">기사 아래에 이렇게 나옵니다</p>
        <div className="mt-3 rounded-lg border border-line bg-white p-4">
          <p className="flex items-baseline gap-2">
            <span className="font-serif text-[1.25rem] font-bold">{a.publicName || '이름'}</span>
            <span className="text-[0.9286rem] text-muted">{a.title || '직함'}</span>
          </p>
          <p className="mt-2 line-clamp-6 text-[0.9286rem] leading-relaxed">{a.verifiedBio || '확인된 소개가 여기에 나옵니다.'}</p>
        </div>
      </aside>
    </div>
  )
}
