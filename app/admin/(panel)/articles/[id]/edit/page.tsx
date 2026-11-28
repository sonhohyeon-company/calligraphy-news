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
  const [{ data: revs }, { data: categories }, { data: authors }, { data: settings }, { data: others }, { data: lastJob }, { data: lastPublic }, { data: otherRevs }] = await Promise.all([
    supabase.from('article_revisions').select('*').in('id', revIds),
    supabase.from('categories').select('id, name, slug').order('sort_order'),
    supabase.from('authors').select('id, public_name, active').order('public_name'),
    supabase.from('site_settings').select('data').eq('id', 1).single(),
    supabase.from('admin_articles').select('id, published_title').neq('id', id).not('published_title', 'is', null),
    // 가장 최근 작업 하나만 본다 (예전 실패 뒤에 성공한 발행이 있으면 실패 안내를 띄우지 않는다)
    supabase.from('release_jobs').select('id, status, error_summary').eq('article_id', id).order('created_at', { ascending: false }).limit(1).maybeSingle(),
    // 내린 기사도 독자에게 공개됐던 정정 기록은 지울 수 없게: 마지막으로 공개된 판
    article.published_revision_id || !article.first_published_at
      ? Promise.resolve({ data: null })
      : supabase.from('release_jobs').select('revision_id').eq('article_id', id).eq('status', 'verified').eq('target_visibility', 'public').order('created_at', { ascending: false }).limit(1).maybeSingle(),
    // 다른 공개 기사의 검색 설명(중복 점검용): 본문 전체 대신 필요한 칸만, id 목록 없이 바로
    supabase.from('articles').select('id, published:article_revisions!articles_published_fk(seo_description, summary)').eq('visibility', 'public').neq('id', id),
  ])
  const job = lastJob && ['queued', 'building', 'deploying', 'failed'].includes(lastJob.status) ? { id: lastJob.id, status: lastJob.status, error: lastJob.error_summary } : null
  const draftRev = (revs ?? []).find((r) => r.id === article.draft_revision_id) as RevisionRow | undefined
  if (!draftRev) notFound()
  const pubRev = (revs ?? []).find((r) => r.id === article.published_revision_id) as RevisionRow | undefined
  const draft = revisionToDraft(draftRev, article.slug)
  const mediaIds = [...new Set(draft.photos.map((p) => p.mediaId))]
  const { data: media } = mediaIds.length ? await supabase.from('media').select('*').in('id', mediaIds) : { data: [] }
  const siteName = ((settings?.data as { name?: string })?.name) || DEFAULT_SITE.name
  const otherDescriptions = (otherRevs ?? [])
    .map((o) => (o as unknown as { published: { seo_description: string; summary: string } | null }).published)
    .filter((p): p is { seo_description: string; summary: string } => Boolean(p && (p.seo_description || p.summary)))
    .map((p) => seoDescriptionDefault({ seoDescription: p.seo_description, summary: p.summary, body: null }))
  const lastPublicRevId = (lastPublic as { revision_id?: string } | null)?.revision_id
  const { data: lastPublicRev } = lastPublicRevId ? await supabase.from('article_revisions').select('corrections').eq('id', lastPublicRevId).maybeSingle() : { data: null }
  const lockedCorrections = (pubRev?.corrections ?? (lastPublicRev?.corrections as unknown[] | undefined) ?? []).length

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
          lockedCorrections,
          categories: categories ?? [],
          authors: (authors ?? []).filter((a) => a.active || a.id === draft.authorId).map((a) => ({ id: a.id, name: a.public_name })),
          media: (media ?? []) as MediaRow[],
          siteName,
          siteUrl: SITE_URL,
          otherTitles: (others ?? []).map((o) => o.published_title as string),
          otherDescriptions,
          activeJob: job,
          updatedAt: draftRev.updated_at,
        }}
      />
    </div>
  )
}
