import type { Draft } from './draft'

// DB 행 ↔ 편집기 초안 변환 (편집 화면·미리보기·발행 스냅샷 공용)

export type MediaVariant = { name: 'thumb' | 'body' | 'large'; key: string; sha256: string; width: number; height: number; bytes: number; format: 'webp' | 'jpeg' | 'png' }
export type MediaRow = {
  id: string
  source_sha256: string
  format: string
  width: number
  height: number
  size_bytes: number
  variants: MediaVariant[]
  original_name: string
  original_bytes: number
  alt: string
  caption: string
  artwork_title: string
  artist: string
  source: string
  photographer: string
  rights_status: 'unknown' | 'permitted' | 'own' | 'public_domain'
  rights_note: string
  quality_mode: string
  created_at: string
}

export const RIGHTS_LABEL: Record<MediaRow['rights_status'], string> = {
  unknown: '확인 안 됨 (발행 불가)',
  permitted: '작가·권리자 게재 허락 받음',
  own: '신문사 자체 촬영·제작',
  public_domain: '저작권 만료·자유 이용 허락 확인',
}

export type RevisionRow = {
  id: string
  article_id: string
  version: number
  title: string
  subtitle: string
  summary: string
  key_points: string[]
  body_json: unknown
  body_text: string
  category_id: string | null
  author_id: string | null
  article_type: Draft['type']
  seo_title: string
  seo_description: string
  representative_media_id: string | null
  photos: Draft['photos']
  sources: Draft['sources']
  event: Draft['event']
  corrections: Draft['corrections']
  tags: string[]
  is_original: boolean
  original_basis: string
  conflict_of_interest: string
  internal_memo: string
  frozen_at: string | null
  created_at: string
  updated_at: string
}

export function revisionToDraft(r: RevisionRow, slug: string): Draft {
  return {
    slug,
    title: r.title,
    subtitle: r.subtitle,
    summary: r.summary,
    keyPoints: r.key_points ?? [],
    body: r.body_json ?? { type: 'doc', content: [] },
    type: r.article_type,
    categoryId: r.category_id ?? '',
    authorId: r.author_id ?? '',
    seoTitle: r.seo_title,
    seoDescription: r.seo_description,
    representativeMediaId: r.representative_media_id ?? '',
    photos: r.photos ?? [],
    sources: (r.sources ?? []).map((s) => ({ ...s, isPublic: s.isPublic ?? true, checkedAt: s.checkedAt ?? '' })),
    event: r.event ?? null,
    corrections: r.corrections ?? [],
    tags: r.tags ?? [],
    isOriginal: r.is_original,
    originalBasis: r.original_basis,
    conflictOfInterest: r.conflict_of_interest,
    internalMemo: r.internal_memo,
  }
}
