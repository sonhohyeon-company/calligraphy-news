import { describe, expect, it } from 'vitest'
import { revisionToPublic } from '@/lib/publishing/snapshot'
import { draftChecks, normalizeDraft, seoDescriptionDefault, type Draft } from '@/lib/admin/draft'
import type { MediaRow, RevisionRow } from '@/lib/admin/revision'

const MEDIA_ID = '00000000-0000-4000-8000-0000000000aa'
const media: MediaRow = {
  id: MEDIA_ID, source_sha256: 'a'.repeat(64), format: 'webp', width: 1280, height: 853, size_bytes: 300000,
  variants: [
    { name: 'thumb', key: `${'b'.repeat(64)}.webp`, sha256: 'b'.repeat(64), width: 480, height: 320, bytes: 40000, format: 'webp' },
    { name: 'body', key: `${'c'.repeat(64)}.webp`, sha256: 'c'.repeat(64), width: 1280, height: 853, bytes: 200000, format: 'webp' },
  ],
  original_name: 'IMG_0001.jpg', original_bytes: 5000000, alt: '', caption: '', artwork_title: '', artist: '', source: '', photographer: '',
  rights_status: 'permitted', rights_note: '작가에게 11/20 전화로 허락받음', quality_mode: 'balanced', created_at: '2026-11-20T00:00:00Z',
}
const rev = (o: Partial<RevisionRow> = {}): RevisionRow => ({
  id: '00000000-0000-4000-8000-0000000000bb', article_id: '00000000-0000-4000-8000-0000000000cc', version: 3,
  title: '제목', subtitle: '', summary: '요약', key_points: [], body_json: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '본문입니다.' }] }, { type: 'figure', attrs: { mediaId: MEDIA_ID } }] },
  body_text: '본문입니다.', category_id: 'x', author_id: 'y', article_type: 'news', seo_title: '', seo_description: '', representative_media_id: MEDIA_ID,
  photos: [{ mediaId: MEDIA_ID, alt: '작품 사진', caption: '캡션', credit: '촬영', artworkTitle: '', artist: '', source: '', transcription: '', scriptStyle: '', materials: '' }],
  sources: [{ name: '공개 출처', url: 'https://a.kr', type: 'official', isPublic: true, checkedAt: '' }, { name: '제보자 연락처 010-0000-0000', url: '', type: 'other', isPublic: false, checkedAt: '' }],
  event: null, corrections: [], tags: [], is_original: true, original_basis: '내부 취재 메모', conflict_of_interest: '', internal_memo: '비밀 메모',
  frozen_at: '2026-11-26T00:00:00Z', created_at: '', updated_at: '', ...o,
})
const base = { articleId: '00000000-0000-4000-8000-0000000000cc', slug: 'abc', media: new Map([[MEDIA_ID, media]]), categorySlug: 'news', authorSlug: 'newsroom', publishedAt: '2026-11-26T00:00:00Z', modifiedAt: '2026-11-26T00:00:00Z' }

// T20·T16: 공개 스냅샷에는 승인된 공개 필드만
describe('발행 스냅샷', () => {
  it('내부 메모·비공개 출처·권리 메모·자체기사 근거·원본 파일명은 공개되지 않는다', () => {
    const out = JSON.stringify(revisionToPublic({ ...base, revision: rev() }))
    for (const secret of ['비밀 메모', '010-0000-0000', '전화로 허락', '내부 취재 메모', 'IMG_0001']) expect(out).not.toContain(secret)
    expect(out).toContain('공개 출처')
    expect(out).toContain(`/media/${'c'.repeat(64)}.webp`)
  })
  it('권리 미확인 사진이 있으면 발행 실패', () => {
    expect(() => revisionToPublic({ ...base, revision: rev(), media: new Map([[MEDIA_ID, { ...media, rights_status: 'unknown' }]]) })).toThrow(/권한/)
  })
  it('공모전이 아니면 행사 정보를 싣지 않는다', () => {
    const out = revisionToPublic({ ...base, revision: rev({ event: { name: 'x', organizer: '', startDate: '', endDate: '', deadlineText: '', venue: '', target: '', officialUrl: '', contact: '', checkedAt: '' } }) })
    expect(out.event).toBeNull()
  })
})

const draft = (o: Partial<Draft> = {}): Draft => normalizeDraft({ slug: 'abc-def', title: '제목', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '스무 글자가 넘는 충분히 긴 본문 문장입니다.' }] }] }, categoryId: '00000000-0000-4000-8000-000000000001', authorId: '00000000-0000-4000-8000-000000000002', ...o })

// T21: SEO 작성 도우미·발행 전 점검
describe('초안 점검', () => {
  it('필수 오류와 권장 사항을 구분한다', () => {
    const d = draft({ title: '', photos: [{ mediaId: MEDIA_ID, alt: '', caption: '', credit: '', artworkTitle: '', artist: '', source: '', transcription: '', scriptStyle: '', materials: '' }] })
    const c = draftChecks(d, { media: { [MEDIA_ID]: { rights: 'unknown' } } })
    const errors = c.filter((x) => x.level === 'error').map((x) => x.message).join('|')
    expect(errors).toContain('제목')
    expect(errors).toContain('게재 권한')
    expect(errors).toContain('대체텍스트')
    expect(c.some((x) => x.level === 'warn' && x.message.includes('요약'))).toBe(true)
  })
  it('본문에만 있고 사진 목록에 없는 그림은 저장 시 제거', () => {
    const d = draft({ body: { type: 'doc', content: [{ type: 'figure', attrs: { mediaId: MEDIA_ID } }] } })
    expect((d.body as { content: unknown[] }).content).toEqual([])
  })
  it('검색 설명 자동 생성: 요약 → 첫 문단', () => {
    expect(seoDescriptionDefault(draft({ summary: '요약문' }))).toBe('요약문')
    expect(seoDescriptionDefault(draft())).toContain('충분히 긴 본문')
  })
  it('자체 기사 근거 없으면 오류', () => {
    expect(draftChecks(draft({ isOriginal: true, originalBasis: '' }), { media: {} }).some((x) => x.field === 'originalBasis')).toBe(true)
  })
  it('잘못된 주소(slug) 거부', () => {
    expect(() => draft({ slug: 'Bad Slug!' })).toThrow()
    expect(() => draft({ slug: 'page' })).toThrow()
  })
})
