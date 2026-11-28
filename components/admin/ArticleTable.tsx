'use client'

import Link from 'next/link'
import type { MediaRow } from '@/lib/admin/revision'
import { formatDateTime } from '@/lib/dates'
import { ArticleRowActions } from './ArticleRowActions'
import { VisibilityBadge } from './ui'
import { thumbKey } from './editor/PhotoPanel'
import { useSignedUrls } from './useSignedUrls'

export type TableRow = {
  id: string
  slug: string
  title: string
  visibility: string
  category: string
  type: string
  updatedAt: string
  createdAt: string
  publishedAt: string | null
  job: string | null
  featured: boolean
  media?: MediaRow
}

// 기사 목록: 사진 · 제목(누르면 바로 편집) · 상태 · 편집 단추. 사진은 비공개 저장소라 서명 주소로 한 번에 불러온다
export function ArticleTable({ rows }: { rows: TableRow[] }) {
  const urls = useSignedUrls(rows.map((r) => thumbKey(r.media)).filter(Boolean))
  return (
    <div className="card overflow-hidden">
      {/* PC: 표 머리 (칸 이름) */}
      <div aria-hidden="true" className="hidden grid-cols-[4.5rem_minmax(0,1fr)_9.5rem_10.5rem_9.5rem] gap-x-4 border-b border-line bg-[#fafbfc] px-4 py-2 text-[0.8571rem] font-semibold text-muted lg:grid">
        <span>사진</span>
        <span>기사</span>
        <span>상태</span>
        <span>날짜</span>
        <span className="text-right">동작</span>
      </div>
      <ul className="rows">
        {rows.map((a) => {
          const url = a.media ? urls[thumbKey(a.media)] : undefined
          return (
            <li key={a.id} className="row-hover grid grid-cols-[4rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 px-4 py-3 lg:grid-cols-[4.5rem_minmax(0,1fr)_9.5rem_10.5rem_9.5rem]">
              <Link href={`/admin/articles/${a.id}/edit`} tabIndex={-1} aria-hidden="true" className="row-span-2 flex aspect-[3/2] self-start lg:self-center items-center justify-center overflow-hidden rounded-md bg-mat text-[0.75rem] text-muted lg:row-span-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : a.media ? '' : '사진 없음'}
              </Link>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-1.5 text-[0.8571rem] text-muted">
                  <span className="font-semibold text-accent">{a.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{a.type}</span>
                  {a.featured && <span className="badge badge-seal ml-1 min-h-5 px-1.5 text-[0.7857rem]">1면 머리기사</span>}
                </p>
                <h2 className="mt-0.5 text-[1.0714rem] font-semibold leading-snug">
                  <Link href={`/admin/articles/${a.id}/edit`} className="hover:underline hover:underline-offset-4">{a.title || '(제목 없음)'}</Link>
                </h2>
              </div>
              {/* 휴대전화: 상태·날짜·단추를 한 줄에 / PC: 각 칸으로 (lg:contents) */}
              <div className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 lg:contents">
                <div>
                  <VisibilityBadge visibility={a.visibility} job={a.job} />
                </div>
                <p className="text-[0.8571rem] leading-relaxed text-muted">
                  <span className="text-ink lg:block">{a.publishedAt ? `발행 ${formatDateTime(a.publishedAt)}` : `작성 ${formatDateTime(a.createdAt)}`}</span>
                  <span className="hidden lg:block">수정 {formatDateTime(a.updatedAt)}</span>
                </p>
                <div className="ml-auto lg:ml-0 lg:justify-self-end">
                  <ArticleRowActions id={a.id} slug={a.slug} visibility={a.visibility} />
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
