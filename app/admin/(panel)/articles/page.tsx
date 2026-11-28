import Link from 'next/link'
import { requireEditorPage } from '@/lib/security/auth'
import { ARTICLE_TYPES, ARTICLE_TYPE_LABEL } from '@/lib/content/schema'
import { AdminTitle } from '@/components/admin/ui'
import { ArticleTable } from '@/components/admin/ArticleTable'
import type { MediaRow } from '@/lib/admin/revision'

const PAGE = 30
type SP = Record<string, string | undefined>

export default async function AdminArticles({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const { supabase } = await requireEditorPage()
  const page = Math.max(1, Number(sp.page) || 1)
  const head = (v?: string) => {
    const q = supabase.from('admin_articles').select('id', { count: 'exact', head: true }).neq('visibility', 'trashed')
    return v ? q.eq('visibility', v) : q
  }
  const [{ data: categories }, { data: authors }, { data: settings }, ...tabCounts] = await Promise.all([
    supabase.from('categories').select('id, name').order('sort_order'),
    supabase.from('authors').select('id, public_name').order('public_name'),
    supabase.from('site_settings').select('data').eq('id', 1).single(),
    head(),
    head('public'),
    head('draft'),
    head('withdrawn'),
  ])
  const featuredId = (settings?.data as { featuredArticleId?: string })?.featuredArticleId ?? ''

  let q = supabase.from('admin_articles').select('*', { count: 'exact' }).neq('visibility', 'trashed')
  if (sp.q?.trim()) q = q.ilike('title', `%${sp.q.trim().replace(/[%_\\]/g, (c) => `\\${c}`)}%`)
  if (sp.visibility && ['draft', 'public', 'withdrawn'].includes(sp.visibility)) q = q.eq('visibility', sp.visibility)
  if (sp.type && (ARTICLE_TYPES as readonly string[]).includes(sp.type)) q = q.eq('article_type', sp.type)
  if (sp.category && /^[0-9a-f-]{36}$/.test(sp.category)) q = q.eq('category_id', sp.category)
  if (sp.author && /^[0-9a-f-]{36}$/.test(sp.author)) q = q.eq('author_id', sp.author)
  if (sp.from && /^\d{4}-\d{2}-\d{2}$/.test(sp.from)) q = q.gte('updated_at', `${sp.from}T00:00:00+09:00`)
  // 끝 날짜는 그날 전체: 다음 날 00:00(한국 시간) 전까지 (23:59:59.5 같은 시각도 빠지지 않게)
  const toEnd = sp.to && /^\d{4}-\d{2}-\d{2}$/.test(sp.to) ? Date.parse(`${sp.to}T00:00:00+09:00`) + 86400000 : NaN
  if (!isNaN(toEnd)) q = q.lt('updated_at', new Date(toEnd).toISOString())
  // 기본은 최신 순: 발행일이 최근인 기사부터, 아직 발행 안 한 초안은 맨 위(작성일 최신 순)
  const sort = sp.sort === 'updated' || sp.sort === 'title' ? sp.sort : 'newest'
  q =
    sort === 'title'
      ? q.order('title', { ascending: true })
      : sort === 'updated'
        ? q.order('updated_at', { ascending: false })
        : q.order('first_published_at', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false })
  const { data: rows, count, error } = await q.range((page - 1) * PAGE, page * PAGE - 1)
  if (error) throw error
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE))
  const catName = new Map((categories ?? []).map((c) => [c.id, c.name]))
  const mediaIds = (rows ?? []).map((a) => a.representative_media_id as string | null).filter((x): x is string => Boolean(x))
  const { data: media } = mediaIds.length ? await supabase.from('media').select('*').in('id', mediaIds) : { data: [] }
  const mediaById = new Map(((media ?? []) as MediaRow[]).map((m) => [m.id, m]))
  const link = (p: number) => `/admin/articles?${new URLSearchParams({ ...Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>, page: String(p) })}`

  const TABS = [['', '전체'], ['public', '공개 중'], ['draft', '발행 전'], ['withdrawn', '내린 기사']] as const
  const filtered = Boolean(sp.type || sp.category || sp.author || sp.from || sp.to || sort !== 'newest')
  return (
    <div>
      <AdminTitle title="기사 목록" description="제목을 누르면 바로 고칠 수 있습니다. 미리보기·복사·휴지통은 줄 끝 ‘더보기’에 있습니다.">
        <Link href="/admin/articles/new" className="btn btn-seal lg:hidden">새 기사 쓰기</Link>
      </AdminTitle>

      <div className="card mb-4">
        <nav aria-label="상태별 보기" className="flex gap-1 overflow-x-auto border-b border-line px-3">
          {TABS.map(([v, label], i) => (
            <Link
              key={v}
              href={v ? `/admin/articles?visibility=${v}` : '/admin/articles'}
              aria-current={(sp.visibility ?? '') === v ? 'page' : undefined}
              className="relative flex min-h-12 shrink-0 items-center gap-1.5 px-3 font-semibold text-muted hover:text-ink aria-[current=page]:text-ink aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-2 aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-[2px] aria-[current=page]:after:rounded-full aria-[current=page]:after:bg-indigo"
            >
              {label}
              <span className="rounded-full bg-[#eceef1] px-1.5 text-[0.8571rem] tabular-nums text-muted">{tabCounts[i]?.count ?? 0}</span>
            </Link>
          ))}
        </nav>
        <form method="get" role="search" aria-label="기사 찾기" className="p-3 md:p-4">
          {sp.visibility && <input type="hidden" name="visibility" value={sp.visibility} />}
          <label htmlFor="q" className="sr-only">제목 검색</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="pointer-events-none absolute left-3 top-1/2 size-[1.1rem] -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
              </svg>
              <input id="q" name="q" defaultValue={sp.q} className="input pl-9" placeholder="제목으로 찾기" />
            </div>
            <button type="submit" className="btn btn-primary flex-none">찾기</button>
          </div>
          <details className="mt-2" open={filtered}>
            <summary className="flex min-h-10 w-fit cursor-pointer items-center text-[0.9643rem] font-semibold text-muted hover:text-ink">자세히 찾기 · 유형, 분류, 작성자, 기간, 정렬</summary>
            <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-6">
              <div>
                <label htmlFor="type" className="label">기사 유형</label>
                <select id="type" name="type" defaultValue={sp.type ?? ''} className="input">
                  <option value="">전체</option>
                  {ARTICLE_TYPES.map((t) => <option key={t} value={t}>{ARTICLE_TYPE_LABEL[t]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="category" className="label">분류</label>
                <select id="category" name="category" defaultValue={sp.category ?? ''} className="input">
                  <option value="">전체</option>
                  {(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="author" className="label">작성자</label>
                <select id="author" name="author" defaultValue={sp.author ?? ''} className="input">
                  <option value="">전체</option>
                  {(authors ?? []).map((a) => <option key={a.id} value={a.id}>{a.public_name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="from" className="label">수정일 (부터)</label>
                <input id="from" name="from" type="date" defaultValue={sp.from} className="input" />
              </div>
              <div>
                <label htmlFor="to" className="label">수정일 (까지)</label>
                <input id="to" name="to" type="date" defaultValue={sp.to} className="input" />
              </div>
              <div>
                <label htmlFor="sort" className="label">정렬</label>
                <select id="sort" name="sort" defaultValue={sort} className="input">
                  <option value="newest">최신 순</option>
                  <option value="updated">최근 수정 순</option>
                  <option value="title">제목 가나다 순</option>
                </select>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <button type="submit" className="btn btn-sm">이 조건으로 찾기</button>
              <Link href="/admin/articles" className="btn btn-sm btn-ghost">조건 지우기</Link>
            </div>
          </details>
        </form>
      </div>

      <p className="mb-2 px-1 text-[0.9286rem] text-muted" role="status">
        <strong className="font-semibold text-ink">{count ?? 0}건</strong> · {page}/{totalPages}쪽 · {sort === 'newest' ? '최신 순 (초안 먼저)' : sort === 'updated' ? '최근 수정 순' : '제목 가나다 순'}
      </p>
      <div>
        <ArticleTable
          rows={(rows ?? []).map((a) => ({
            id: a.id,
            slug: a.slug,
            title: a.title,
            visibility: a.visibility,
            category: catName.get(a.category_id) ?? '분류 없음',
            type: ARTICLE_TYPE_LABEL[a.article_type as keyof typeof ARTICLE_TYPE_LABEL],
            updatedAt: a.updated_at,
            createdAt: a.created_at,
            publishedAt: a.first_published_at,
            job: a.last_job_status,
            featured: featuredId === a.id,
            media: a.representative_media_id ? mediaById.get(a.representative_media_id) : undefined,
          }))}
        />
      </div>
      {(rows ?? []).length === 0 && <p className="card px-5 py-8 text-center text-muted">조건에 맞는 기사가 없습니다.</p>}
      {totalPages > 1 && (
        <nav aria-label="페이지 이동" className="mt-5 flex flex-wrap justify-center gap-1.5">
          {page > 1 && <Link className="btn btn-sm btn-ghost" href={link(page - 1)}>이전</Link>}
          {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) =>
            p === page ? <span key={p} aria-current="page" className="btn btn-sm btn-primary">{p}</span> : <Link key={p} className="btn btn-sm" href={link(p)}>{p}</Link>,
          )}
          {page < totalPages && <Link className="btn btn-sm btn-ghost" href={link(page + 1)}>다음</Link>}
        </nav>
      )}
    </div>
  )
}
