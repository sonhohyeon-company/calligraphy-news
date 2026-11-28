import 'server-only'
import type { requireEditorPage } from '@/lib/security/auth'
import type { MediaRow } from './revision'

type Sb = Awaited<ReturnType<typeof requireEditorPage>>['supabase']
export type HomeCandidate = { id: string; title: string; publishedAt: string; mediaId: string; work: string }
type Photo = { mediaId: string; transcription?: string; artworkTitle?: string }

/** 신문 1면에 고를 수 있는 공개 기사(최근 40건)와 대표 사진, 지금 고른 값 */
export async function loadHomeChoices(supabase: Sb) {
  const [{ data: settings }, { data: arts }] = await Promise.all([
    supabase.from('site_settings').select('data').eq('id', 1).single(),
    supabase.from('articles').select('id, published_revision_id, first_published_at').eq('visibility', 'public').not('published_revision_id', 'is', null).order('first_published_at', { ascending: false }).limit(40),
  ])
  const revIds = (arts ?? []).map((a) => a.published_revision_id as string)
  const { data: revs } = revIds.length ? await supabase.from('article_revisions').select('id, title, representative_media_id, photos').in('id', revIds) : { data: [] }
  const mediaIds = (revs ?? []).map((r) => r.representative_media_id as string | null).filter((x): x is string => Boolean(x))
  const { data: media } = mediaIds.length ? await supabase.from('media').select('*').in('id', mediaIds) : { data: [] }
  const list: HomeCandidate[] = (arts ?? []).flatMap((a) => {
    const r = (revs ?? []).find((x) => x.id === a.published_revision_id)
    if (!r) return []
    const photo = ((r.photos ?? []) as Photo[]).find((p) => p.mediaId === r.representative_media_id)
    const work = photo?.transcription?.trim().split('\n')[0] || photo?.artworkTitle?.trim() || ''
    return [{ id: a.id, title: r.title as string, publishedAt: a.first_published_at as string, mediaId: (r.representative_media_id as string | null) ?? '', work }]
  })
  const data = (settings?.data ?? {}) as { featuredArticleId?: string; featuredWorkId?: string }
  return { list, media: (media ?? []) as MediaRow[], initial: { featuredArticleId: data.featuredArticleId ?? '', featuredWorkId: data.featuredWorkId ?? '' } }
}
