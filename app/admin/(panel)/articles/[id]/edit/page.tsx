import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireEditorPage } from '@/lib/security/auth'
import { revisionToDraft, type MediaRow, type RevisionRow } from '@/lib/admin/revision'
import { seoDescriptionDefault } from '@/lib/admin/draft'
import { SITE_URL } from '@/lib/env'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import { ArticleEditor } from '@/components/admin/editor/ArticleEditor'
import { Notice } from '@/components/admin/ui'

export const metadata = { title: '기사 편집' }

export default async function EditArticle({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const { supabase } = await requireEditorPage()
  const { data: article } = await supabase.from('articles').select('*').eq('id', id).maybeSingle()
  if (!article) notFound()
  if (article.visibility === 'trashed') {
    return (
      <div className="max-w-2xl space-y-4">
        <Notice tone="warn">휴지통에 있는 기사입니다. 편집하려면 먼저 복원하세요.</Notice>
        <Link href="/admin/trash" className="btn btn-primary">휴지통으로 가기</Link>
      </div>
    )
  }
  const revIds = [article.draft_revision_id, article.published_revision_id].filter(Boolean)
  const [{ data: revs }, { data: categories }, { data: authors }, { data: settings }, { data: others }, { data: job }] = await Promise.all([
    supabase.from('article_revisions').select('*').in('id', revIds),
    supabase.from('categories').select('id, name, slug').order('sort_order'),
    supabase.from('authors').select('id, public_name, active').order('public_name'),
    supabase.from('site_settings').select('data').eq('id', 1).single(),
    supabase.from('admin_articles').select('id, published_title').neq('id', id).not('published_title', 'is', null),
    supabase.from('release_jobs').select('id, status').eq('article_id', id).in('status', ['queued', 'building', 'deploying', 'failed']).order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  const draftRev = (revs ?? []).find((r) => r.id === article.draft_revision_id) as RevisionRow | undefined
  if (!draftRev) notFound()
  const pubRev = (revs ?? []).find((r) => r.id === article.published_revision_id) as RevisionRow | undefined
  const draft = revisionToDraft(draftRev, article.slug)
  const mediaIds = [...new Set(draft.photos.map((p) => p.mediaId))]
  const { data: media } = mediaIds.length ? await supabase.from('media').select('*').in('id', mediaIds) : { data: [] }
  const siteName = ((settings?.data as { name?: string })?.name) || DEFAULT_SITE.name
  // 다른 공개 기사의 검색 설명(중복 점검용)
  const otherIds = (others ?? []).map((o) => o.id)
  const { data: otherRevs } = otherIds.length
    ? await supabase.from('articles').select('published:article_revisions!articles_published_fk(seo_description, summary, body_json)').in('id', otherIds)
    : { data: [] }
  const otherDescriptions = (otherRevs ?? [])
    .map((o) => (o as unknown as { published: { seo_description: string; summary: string; body_json: unknown } | null }).published)
    .filter((p): p is { seo_description: string; summary: string; body_json: unknown } => Boolean(p))
    .map((p) => seoDescriptionDefault({ seoDescription: p.seo_description, summary: p.summary, body: p.body_json }))

  return (
    <div>
      <ArticleEditor
        heading={article.visibility === 'draft' ? '기사 작성' : '기사 편집'}
        init={{
          articleId: article.id,
          version: article.version,
          slugLocked: article.slug_locked,
          visibility: article.visibility,
          firstPublishedAt: article.first_published_at,
          publishedRevisionId: article.published_revision_id,
          draft,
          lockedCorrections: pubRev?.corrections?.length ?? 0,
          categories: categories ?? [],
          authors: (authors ?? []).filter((a) => a.active || a.id === draft.authorId).map((a) => ({ id: a.id, name: a.public_name })),
          media: (media ?? []) as MediaRow[],
          siteName,
          siteUrl: SITE_URL,
          otherTitles: (others ?? []).map((o) => o.published_title as string),
          otherDescriptions,
          activeJob: job ?? null,
          updatedAt: draftRev.updated_at,
        }}
      />
    </div>
  )
}
