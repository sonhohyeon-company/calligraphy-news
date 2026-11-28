import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireEditorPage } from '@/lib/security/auth'
import type { MediaRow, RevisionRow } from '@/lib/admin/revision'
import { revisionToPublic } from '@/lib/publishing/snapshot'
import { siteSchema, type Category } from '@/lib/content/schema'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import { ArticleView } from '@/components/public/ArticleView'
import { SiteFooter, SiteHeader } from '@/components/public/SiteChrome'
import { PreviewFrameToggle } from '@/components/admin/PreviewFrameToggle'

export const metadata = { title: '미리보기' }

// 인증된 편집인 전용 미리보기: 독자 화면과 같은 컴포넌트로 아직 공개되지 않은 초안을 보여준다 (noindex, 캐시 금지)
export default async function Preview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ frame?: string }> }) {
  const { id } = await params
  const { frame } = await searchParams
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const { supabase } = await requireEditorPage()
  const { data: article } = await supabase.from('articles').select('*').eq('id', id).maybeSingle()
  if (!article) notFound()
  const { data: rev } = await supabase.from('article_revisions').select('*').eq('id', article.draft_revision_id).single()
  const revision = rev as RevisionRow
  const [{ data: cats }, { data: author }, { data: settings }] = await Promise.all([
    supabase.from('categories').select('id, slug, name, description, sort_order').order('sort_order'),
    revision.author_id ? supabase.from('authors').select('*').eq('id', revision.author_id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from('site_settings').select('data').eq('id', 1).single(),
  ])
  const mediaIds = (revision.photos ?? []).map((p) => p.mediaId)
  const { data: media } = mediaIds.length ? await supabase.from('media').select('*').in('id', mediaIds) : { data: [] }
  const keys = (media ?? []).flatMap((m) => (m as MediaRow).variants.map((v) => v.key))
  const { data: signed } = keys.length ? await supabase.storage.from('media').createSignedUrls(keys, 3600) : { data: [] }
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]))
  const categories: Category[] = (cats ?? []).map((c) => ({ slug: c.slug, name: c.name, description: c.description, sortOrder: c.sort_order }))
  const category = (cats ?? []).find((c) => c.id === revision.category_id)
  const site = siteSchema.catch(DEFAULT_SITE).parse({ ...DEFAULT_SITE, ...(settings?.data as object) })
  const now = new Date().toISOString()
  let problem = ''
  let view: ReturnType<typeof revisionToPublic> | null = null
  try {
    view = revisionToPublic({
      articleId: article.id,
      slug: article.slug,
      revision: { ...revision, photos: (revision.photos ?? []).filter((p) => media?.some((m) => m.id === p.mediaId)) },
      media: new Map((media ?? []).map((m) => [m.id, { ...(m as MediaRow), rights_status: (m as MediaRow).rights_status === 'unknown' ? 'permitted' : (m as MediaRow).rights_status }])),
      categorySlug: category?.slug ?? 'uncategorized',
      authorSlug: author?.slug ?? 'unknown',
      publishedAt: article.first_published_at ?? now,
      modifiedAt: now,
      src: (v) => urlFor.get(v.key) ?? '',
      validate: false,
    })
  } catch (e) {
    problem = e instanceof Error ? e.message : '미리보기를 만들 수 없습니다.'
  }

  const body = view ? (
    <>
      <SiteHeader site={site} categories={categories} />
      <main className="mx-auto max-w-[75rem] px-4 pt-6 sm:px-6 sm:pt-8">
        <ArticleView
          article={{ ...view, title: view.title || '(제목 없음)' }}
          author={author ? { slug: author.slug, name: author.public_name, title: author.title, bio: author.verified_bio, links: author.public_links } : null}
          category={category ? { slug: category.slug, name: category.name, description: category.description, sortOrder: category.sort_order } : null}
          related={[]}
          categories={categories}
        />
      </main>
      <SiteFooter site={site} />
    </>
  ) : (
    <p className="p-6 font-bold text-error">{problem}</p>
  )

  if (frame === '1') return <div className="fixed inset-0 z-50 overflow-auto bg-paper">{body}</div>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-warn-tint p-3">
        <p className="font-bold text-warn">미리보기 — 아직 공개되지 않은 화면입니다. 관련 기사 목록은 발행 후 채워집니다.</p>
        <Link href={`/admin/articles/${id}/edit`} className="btn btn-sm">편집으로 돌아가기</Link>
      </div>
      <PreviewFrameToggle id={id}>
        <div className="overflow-hidden rounded border border-line bg-paper">{body}</div>
      </PreviewFrameToggle>
    </div>
  )
}
