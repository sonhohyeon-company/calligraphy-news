import fs from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// 로컬 Supabase(seed) 에 대한 권한·발행 상태 모델 검수. 연결 정보가 없으면 건너뛴다.
// T07 권한 · T10 중복 요청 · T20 공개 리비전 불변 · T28 순서 역전 방지
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const reachable = URL ? await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } }).then((r) => r.ok).catch(() => false) : false

const client = () => createClient(URL, KEY, { auth: { persistSession: false } })
async function signIn(email: string) {
  const c = client()
  const { error } = await c.auth.signInWithPassword({ email, password: 'local-dev-password-1' })
  if (error) throw error
  return c
}

describe.skipIf(!reachable)('DB 권한과 발행 상태 모델 (로컬 Supabase)', () => {
  let anon: SupabaseClient, outsider: SupabaseClient, editor: SupabaseClient, service: SupabaseClient
  let articleId = ''
  let version = 0

  beforeAll(async () => {
    anon = client()
    outsider = await signIn('reporter@example.com')
    editor = await signIn('editor@example.com')
    service = createClient(URL, SERVICE, { auth: { persistSession: false } })
    const { data, error } = await editor.rpc('create_article', { p_slug: `rls-${Date.now().toString(36)}` })
    if (error) throw error
    articleId = (data as { id: string }).id
    version = (data as { version: number }).version
  })

  it('anon 은 초안·사진 기록·발행 작업·설정을 읽을 수 없다', async () => {
    for (const t of ['articles', 'article_revisions', 'media', 'release_jobs', 'site_settings', 'audit_logs', 'admin_articles']) {
      const { data, error } = await anon.from(t).select('*').limit(1)
      expect(error ?? (data?.length === 0 ? 'empty' : null), t).toBeTruthy()
    }
  })

  it('anon 은 기사 함수를 실행할 수 없다', async () => {
    const { error } = await anon.rpc('create_article', { p_slug: 'anon-try' })
    expect(error).toBeTruthy()
  })

  it('anon 은 비공개 사진 저장소를 보거나 올릴 수 없다', async () => {
    const { data } = await anon.storage.from('media').list()
    expect(data ?? []).toEqual([])
    const up = await anon.storage.from('media').upload(`${'a'.repeat(64)}.webp`, new Blob(['x'], { type: 'image/webp' }))
    expect(up.error).toBeTruthy()
  })

  it('편집 권한 없는 로그인 사용자도 읽기·쓰기 불가', async () => {
    const { data } = await outsider.from('articles').select('id')
    expect(data).toEqual([])
    const { error } = await outsider.rpc('save_article_draft', { p_article_id: articleId, p_expected_version: version, p_payload: { title: 'hack' } })
    expect(error?.message).toMatch(/FORBIDDEN/)
    const up = await outsider.storage.from('media').upload(`${'b'.repeat(64)}.webp`, new Blob(['x'], { type: 'image/webp' }))
    expect(up.error).toBeTruthy()
  })

  it('편집인도 기사 표를 직접 바꾸거나 발행 확정을 실행할 수 없다', async () => {
    const { data } = await editor.from('articles').update({ visibility: 'public' }).eq('id', articleId).select('id')
    expect(data ?? []).toEqual([])
    const { error } = await editor.rpc('finalize_release', { p_release_id: 'x', p_planned: { jobs: [] } })
    expect(error).toBeTruthy()
  })

  it('편집인도 사진 파일 키·작성자 계정 연결을 직접 바꿀 수 없다 (칸 단위 권한)', async () => {
    const { data: m } = await editor.from('media').select('id, caption').limit(1).maybeSingle()
    if (m) {
      const bad = await editor.from('media').update({ variants: [] }).eq('id', m.id)
      expect(bad.error?.message).toMatch(/permission denied/)
      const ok = await editor.from('media').update({ caption: m.caption }).eq('id', m.id).select('id') // 설명 칸은 그대로 쓸 수 있다 (값은 바꾸지 않음)
      expect(ok.error).toBeNull()
    }
    const { data: au } = await editor.from('authors').select('id').limit(1).single()
    const steal = await editor.from('authors').update({ user_id: '00000000-0000-4000-8000-000000000999' }).eq('id', au!.id)
    expect(steal.error).toBeTruthy()
    const links = await editor.from('authors').update({ public_links: [{ label: 'x', url: 'javascript:alert(1)' }] }).eq('id', au!.id)
    expect(links.error).toBeTruthy()
  })

  it('저장 충돌: 오래된 버전으로 저장하면 CONFLICT', async () => {
    const ok = await editor.rpc('save_article_draft', { p_article_id: articleId, p_expected_version: version, p_payload: { title: '첫 저장', bodyText: '본문' } })
    expect(ok.error).toBeNull()
    const stale = await editor.rpc('save_article_draft', { p_article_id: articleId, p_expected_version: version, p_payload: { title: '덮어쓰기' } })
    expect(stale.error?.message).toMatch(/^CONFLICT/)
    version = (ok.data as { version: number }).version
  })

  it('발행 요청: 필수값 없으면 거부, 같은 요청 재전송은 같은 작업, 진행 중이면 BUSY', async () => {
    const incomplete = await editor.rpc('request_release', { p_article_id: articleId, p_expected_version: version, p_target: 'public', p_idempotency_key: `k-${Date.now()}-a` })
    expect(incomplete.error?.message).toBe('INCOMPLETE')

    const { data: cat } = await editor.from('categories').select('id').limit(1).single()
    const { data: au } = await editor.from('authors').select('id').limit(1).single()
    const saved = await editor.rpc('save_article_draft', {
      p_article_id: articleId,
      p_expected_version: version,
      p_payload: { title: '발행 테스트', bodyText: '본문 내용', body: { type: 'doc', content: [] }, categoryId: cat!.id, authorId: au!.id },
    })
    version = (saved.data as { version: number }).version
    const key = `k-${Date.now()}-b`
    const j1 = await editor.rpc('request_release', { p_article_id: articleId, p_expected_version: version, p_target: 'public', p_idempotency_key: key })
    const j2 = await editor.rpc('request_release', { p_article_id: articleId, p_expected_version: version, p_target: 'public', p_idempotency_key: key })
    expect(j1.error).toBeNull()
    expect((j2.data as { id: string }).id).toBe((j1.data as { id: string }).id)
    const busy = await editor.rpc('request_release', { p_article_id: articleId, p_expected_version: version, p_target: 'public', p_idempotency_key: `k-${Date.now()}-c` })
    expect(busy.error?.message).toBe('BUSY')

    // 발행 요청된 리비전은 동결: 서비스 키로도 수정 불가
    const revId = (j1.data as { revision_id: string }).revision_id
    const frozen = await service.from('article_revisions').update({ title: '몰래 수정' }).eq('id', revId)
    expect(frozen.error?.message).toMatch(/REVISION_FROZEN/)

    // 편집을 계속하면 새 리비전이 생긴다 (공개 대상 리비전은 그대로)
    const next = await editor.rpc('save_article_draft', { p_article_id: articleId, p_expected_version: version, p_payload: { title: '다음 수정', bodyText: '본문', categoryId: cat!.id, authorId: au!.id } })
    expect((next.data as { revisionId: string }).revisionId).not.toBe(revId)
    version = (next.data as { version: number }).version

    // 확정 (CI 서비스 역할)
    const jobId = (j1.data as { id: string }).id
    const at = '2026-11-26T01:00:00.000Z'
    const fin = await service.rpc('finalize_release', { p_release_id: 'r-test-1', p_planned: { jobs: [{ jobId, articleId, revisionId: revId, target: 'public', firstPublishedAt: at, modifiedAt: at }], settingsJobs: [] } })
    expect(fin.error).toBeNull()
    const { data: art } = await service.from('articles').select('*').eq('id', articleId).single()
    expect(art.visibility).toBe('public')
    expect(art.published_revision_id).toBe(revId)
    expect(art.slug_locked).toBe(true)
    expect(new Date(art.first_published_at).toISOString()).toBe(at)
  })

  it('순서 역전 방지: 더 오래된 리비전의 늦은 확정은 대체(superseded)', async () => {
    const { data: art } = await service.from('articles').select('published_revision_id').eq('id', articleId).single()
    const { data: draftRow } = await service.from('articles').select('draft_revision_id').eq('id', articleId).single()
    // 새 리비전 발행
    const kNew = `k-${Date.now()}-new`
    const newer = await editor.rpc('request_release', { p_article_id: articleId, p_expected_version: version, p_target: 'public', p_idempotency_key: kNew })
    expect(newer.error).toBeNull()
    const newerRev = (newer.data as { revision_id: string }).revision_id
    expect(newerRev).toBe(draftRow!.draft_revision_id)
    await service.rpc('finalize_release', { p_release_id: 'r-test-2', p_planned: { jobs: [{ jobId: (newer.data as { id: string }).id, articleId, revisionId: newerRev, target: 'public', firstPublishedAt: '2030-01-01T00:00:00Z', modifiedAt: '2026-11-27T00:00:00Z' }], settingsJobs: [] } })
    // 옛 리비전으로 늦게 도착한 확정 요청
    const { data: stale } = await service.from('release_jobs').insert({ kind: 'article', article_id: articleId, revision_id: art!.published_revision_id, target_visibility: 'public', idempotency_key: `k-${Date.now()}-stale`, status: 'deploying' }).select('id').single()
    const r = await service.rpc('finalize_release', { p_release_id: 'r-test-3', p_planned: { jobs: [{ jobId: stale!.id, articleId, revisionId: art!.published_revision_id, target: 'public', firstPublishedAt: '2026-11-26T00:00:00Z', modifiedAt: '2026-11-28T00:00:00Z' }], settingsJobs: [] } })
    expect(r.data).toEqual({ applied: 0, skipped: 1 })
    const { data: after } = await service.from('articles').select('published_revision_id, first_published_at').eq('id', articleId).single()
    expect(after!.published_revision_id).toBe(newerRev)
    expect(new Date(after!.first_published_at).toISOString()).toBe('2026-11-26T01:00:00.000Z') // 최초 발행일은 바뀌지 않음
    const { data: job } = await service.from('release_jobs').select('status').eq('id', stale!.id).single()
    expect(job!.status).toBe('superseded')
  })

  it('공개 기사는 바로 휴지통에 넣을 수 없다 (비공개 배포 먼저)', async () => {
    const { error } = await editor.rpc('trash_article', { p_article_id: articleId })
    expect(error?.message).toBe('PUBLIC_MUST_WITHDRAW')
    // 정리: 시험 기사가 다음 로컬 발행(개발 화면)에 섞이지 않게 내린다
    await service.from('articles').update({ visibility: 'trashed', trashed_at: new Date().toISOString(), published_revision_id: null }).eq('id', articleId)
  })

  it('영구 삭제는 휴지통 + 주소 확인 필요', async () => {
    const { data } = await editor.rpc('create_article', { p_slug: `del-${Date.now().toString(36)}` })
    const id = (data as { id: string }).id
    expect((await editor.rpc('delete_article_permanently', { p_article_id: id, p_confirm_slug: 'x' })).error?.message).toBe('NOT_TRASHED')
    await editor.rpc('trash_article', { p_article_id: id })
    expect((await editor.rpc('delete_article_permanently', { p_article_id: id, p_confirm_slug: 'wrong' })).error?.message).toBe('CONFIRM_MISMATCH')
    const { data: row } = await editor.from('articles').select('slug').eq('id', id).single()
    expect((await editor.rpc('delete_article_permanently', { p_article_id: id, p_confirm_slug: row!.slug })).error).toBeNull()
  })
})
