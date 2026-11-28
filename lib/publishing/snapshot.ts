import { publicArticleSchema, type PublicArticle, type PublicImage } from '../content/schema'
import { bodyToText, sanitizeBody } from '../content/body'
import type { MediaRow, MediaVariant, RevisionRow } from '../admin/revision'

// 리비전(DB) → 공개 기사(스냅샷). 승인된 공개 필드만 옮긴다.
// 내부 메모, 비공개 출처, 자체 기사 근거, 작성자 계정, 권리 메모는 절대 포함하지 않는다.

export const publicMediaPath = (v: Pick<MediaVariant, 'key'>) => `/media/${v.key}`

export function toPublicImage(photo: RevisionRow['photos'][number], m: MediaRow, src: (v: MediaVariant) => string): PublicImage {
  const pick = (name: MediaVariant['name']) => m.variants.find((v) => v.name === name)
  const thumb = pick('thumb') ?? pick('body')!
  const body = pick('body') ?? thumb
  const large = pick('large')
  const conv = (v: MediaVariant) => ({ src: src(v), width: v.width, height: v.height, bytes: v.bytes })
  return {
    id: m.id,
    alt: photo.alt,
    caption: photo.caption,
    credit: photo.credit,
    artworkTitle: photo.artworkTitle,
    artist: photo.artist,
    source: photo.source,
    transcription: photo.transcription ?? '',
    scriptStyle: photo.scriptStyle ?? '',
    materials: photo.materials ?? '',
    thumb: conv(thumb),
    body: conv(body),
    ...(large ? { large: conv(large) } : {}),
  }
}

export function revisionToPublic(input: {
  articleId: string
  slug: string
  revision: RevisionRow
  media: Map<string, MediaRow>
  categorySlug: string
  authorSlug: string
  publishedAt: string
  modifiedAt: string
  src?: (v: MediaVariant) => string
  validate?: boolean
}): PublicArticle {
  const r = input.revision
  const src = input.src ?? publicMediaPath
  const photos = (r.photos ?? []).flatMap((p) => {
    const m = input.media.get(p.mediaId)
    if (!m) throw new Error(`사진 기록을 찾을 수 없습니다: ${p.mediaId}`)
    if (m.rights_status === 'unknown') throw new Error(`게재 권한이 확인되지 않은 사진: ${p.mediaId}`)
    return [toPublicImage(p, m, src)]
  })
  const body = sanitizeBody(r.body_json)
  const isEvent = r.article_type === 'contest' || r.article_type === 'exhibition'
  const out: PublicArticle = {
    id: input.articleId,
    revisionId: r.id,
    slug: input.slug,
    title: r.title.trim(),
    subtitle: r.subtitle.trim(),
    summary: r.summary.trim(),
    keyPoints: (r.key_points ?? []).map((k) => k.trim()).filter(Boolean).slice(0, 4),
    body,
    bodyText: bodyToText(body),
    categorySlug: input.categorySlug,
    type: r.article_type,
    authorSlug: input.authorSlug,
    // 시각 표기를 하나로 (UTC ‘…Z’): DB 값의 자리수·시간대 표기가 달라도 스냅샷은 같은 꼴
    publishedAt: new Date(input.publishedAt).toISOString(),
    modifiedAt: new Date(input.modifiedAt).toISOString(),
    image: photos.find((p) => p.id === r.representative_media_id) ?? null,
    photos,
    sources: (r.sources ?? []).filter((s) => s.isPublic !== false && s.name.trim()).map((s) => ({ name: s.name.trim(), url: s.url, type: s.type })),
    event:
      isEvent && r.event
        ? {
            name: r.event.name,
            organizer: r.event.organizer,
            startDate: r.event.startDate,
            endDate: r.event.endDate,
            deadlineText: r.event.deadlineText,
            venue: r.event.venue,
            target: r.event.target,
            officialUrl: r.event.officialUrl,
            contact: r.event.contact,
            checkedAt: r.event.checkedAt,
          }
        : null,
    corrections: r.corrections ?? [],
    tags: r.tags ?? [],
    isOriginal: r.is_original && r.original_basis.trim().length > 0,
    conflictOfInterest: r.conflict_of_interest.trim(),
    seoTitle: r.seo_title.trim(),
    seoDescription: r.seo_description.trim(),
  }
  return input.validate === false ? out : publicArticleSchema.parse(out)
}
