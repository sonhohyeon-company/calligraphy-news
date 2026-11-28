import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'

// T28: 배포는 성공했지만 DB 확정이 안 된 작업을, 운영 release.json 과 비교해 재조정한다.
// 전제: 로컬 Supabase + 개발 서버(PUBLISH_VERIFY_URL, 기본 http://localhost:3300)
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
const SITE = process.env.PUBLISH_VERIFY_URL ?? 'http://localhost:3300'
const ok = async (u: string) => fetch(u).then((r) => r.status < 500).catch(() => false)
const reachable = URL && (await ok(`${URL}/auth/v1/health`)) && (await ok(`${SITE}/`))

describe.skipIf(!reachable)('발행 재조정', () => {
  it('운영에 이미 나간 release 는 다음 실행에서 DB 에 확정된다', { timeout: 60_000 }, async () => {
    const editor = createClient(URL, KEY, { auth: { persistSession: false } })
    await editor.auth.signInWithPassword({ email: 'editor@example.com', password: 'local-dev-password-1' })
    const service = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
    const slug = `recon-${Date.now().toString(36)}`
    const { data: created } = await editor.rpc('create_article', { p_slug: slug })
    const id = (created as { id: string }).id
    const { data: cat } = await editor.from('categories').select('id').limit(1).single()
    const { data: au } = await editor.from('authors').select('id').limit(1).single()
    const saved = await editor.rpc('save_article_draft', { p_article_id: id, p_expected_version: 1, p_payload: { title: '재조정', bodyText: '본문', categoryId: cat!.id, authorId: au!.id } })
    const { data: job } = await editor.rpc('request_release', { p_article_id: id, p_expected_version: (saved.data as { version: number }).version, p_target: 'public', p_idempotency_key: `recon-${Date.now()}` })
    const j = job as { id: string; revision_id: string }
    const releaseId = `r-recon-${Date.now()}`
    const at = new Date().toISOString()
    // 상황 재현: 배포 확인 직후 작업이 중단되어 DB 는 'deploying' 에 머묾
    await service.from('release_jobs').update({ status: 'deploying', release_id: releaseId, planned: { jobs: [{ jobId: j.id, articleId: id, revisionId: j.revision_id, target: 'public', firstPublishedAt: at, modifiedAt: at, slug }], settingsJobs: [] } }).eq('id', j.id)
    const prev = fs.existsSync('public/release.json') ? fs.readFileSync('public/release.json') : null
    fs.writeFileSync('public/release.json', JSON.stringify({ releaseId, generatedAt: at, articles: [{ id, revisionId: j.revision_id }] }))
    try {
      execFileSync('node_modules/.bin/tsx', ['scripts/publish.ts', '--reconcile-only'], { env: { ...process.env, PUBLISH_MODE: 'local', PUBLISH_VERIFY_URL: SITE }, stdio: 'pipe' })
    } finally {
      if (prev) fs.writeFileSync('public/release.json', prev)
      else fs.rmSync('public/release.json', { force: true })
    }
    const { data: after } = await service.from('release_jobs').select('status').eq('id', j.id).single()
    expect(after!.status).toBe('verified')
    const { data: art } = await service.from('articles').select('visibility, published_revision_id').eq('id', id).single()
    expect(art).toEqual({ visibility: 'public', published_revision_id: j.revision_id })
    // 정리: 테스트 기사를 DB 에서 내린다 (공개 스냅샷에는 들어가지 않았음)
    await service.from('articles').update({ visibility: 'trashed', trashed_at: at, published_revision_id: null }).eq('id', id)
  })
})
