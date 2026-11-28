'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { search, type SearchDoc, type SearchOptions } from '@/lib/search/search'
import { formatShortDate } from '@/lib/dates'

// 검색 화면에서만 정적 인덱스(/search-index.json)를 지연 로딩한다. 서버·DB 요청 없음.

let indexPromise: Promise<SearchDoc[]> | null = null
function loadIndex() {
  indexPromise ??= fetch('/search-index.json')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status))
      return r.json()
    })
    .catch((e) => {
      indexPromise = null // 실패는 기억하지 않는다: 다시 시도하면 새로 받는다
      throw e
    })
  return indexPromise
}

export function SearchClient({ categories }: { categories: { slug: string; name: string }[] }) {
  const params = useSearchParams()
  const router = useRouter()
  const q = params.get('q') ?? ''
  const sort = (params.get('sort') as SearchOptions['sort']) || 'relevance'
  const category = params.get('category') ?? ''
  const period = (params.get('period') as SearchOptions['period']) || 'all'
  const [docs, setDocs] = useState<SearchDoc[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [input, setInput] = useState(q)
  const [shownQ, setShownQ] = useState(q)
  if (q !== shownQ) {
    // 주소의 검색어가 바뀌면 입력칸도 맞춘다 (렌더 중 상태 조정)
    setShownQ(q)
    setInput(q)
  }
  useEffect(() => {
    loadIndex().then(setDocs, () => setError(true))
  }, [attempt])

  const results = useMemo(
    () => (docs && q ? search(docs, q, { sort, category: category || undefined, period }) : []),
    [docs, q, sort, category, period],
  )

  const update = (next: Record<string, string>) => {
    const sp = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    router.replace(`/search?${sp.toString()}`, { scroll: false })
  }

  return (
    <div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          update({ q: input.trim() })
        }}
        className="flex gap-2"
      >
        <label htmlFor="q" className="sr-only">검색어</label>
        <input id="q" name="q" type="search" value={input} onChange={(e) => setInput(e.target.value)} className="input placeholder:text-muted" placeholder="예: 공모전, 작가 이름, 전시" />
        <button type="submit" className="btn btn-primary flex-none">검색</button>
      </form>

      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label htmlFor="sort" className="label">정렬</label>
          <select id="sort" className="input" value={sort} onChange={(e) => update({ sort: e.target.value })}>
            <option value="relevance">관련도 순</option>
            <option value="latest">최신 순</option>
          </select>
        </div>
        <div>
          <label htmlFor="category" className="label">분야</label>
          <select id="category" className="input" value={category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">전체 분야</option>
            {categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="period" className="label">기간</label>
          <select id="period" className="input" value={period} onChange={(e) => update({ period: e.target.value })}>
            <option value="all">전체 기간</option>
            <option value="1m">최근 1개월</option>
            <option value="6m">최근 6개월</option>
            <option value="1y">최근 1년</option>
          </select>
        </div>
      </div>

      <div role="status" aria-live="polite" className="mt-6 text-[1.125rem] font-bold">
        {error
          ? '검색 자료를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'
          : !q
            ? '검색어를 입력해 주세요.'
            : !docs
              ? '검색 중입니다…'
              : results.length
                ? `‘${q}’ 검색 결과 ${results.length}건`
                : `‘${q}’에 맞는 기사가 없습니다. 다른 낱말이나 띄어쓰기를 바꿔 보세요.`}
      </div>
      {error && (
        <button
          type="button"
          className="btn btn-sm mt-3"
          onClick={() => {
            setError(false)
            setAttempt((n) => n + 1)
          }}
        >
          다시 시도
        </button>
      )}

      <ul className="mt-2">
        {results.map((d) => (
          <li key={d.slug} className="border-b border-line py-4">
            <p className="text-[1rem] font-bold text-accent">{d.categoryName}</p>
            <h2 className="serif mt-1 text-[1.3125rem] leading-[1.45] lg:text-[1.5rem]">
              <Link prefetch={false} href={`/articles/${d.slug}`} className="headline">{d.title}</Link>
            </h2>
            {d.summary && <p className="mt-1 line-clamp-2">{d.summary}</p>}
            <p className="mt-1 text-[0.95rem] text-muted">
              {formatShortDate(d.date)} · {d.author}
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
