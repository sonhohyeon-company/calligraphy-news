import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createClient } from '@supabase/supabase-js'

// T10: 배포 확인 실패 시 기존 공개본 유지 + 작업 '실패' 기록 + 관리자 재시도 가능
if (!process.env.NEXT_PUBLIC_SUPABASE_URL && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''
const reachable = URL ? await fetch(`${URL}/auth/v1/health`, { headers: { apikey: KEY } }).then((r) => r.ok).catch(() => false) : false

const hashDir = (dir: string): string => {
  if (!fs.existsSync(dir)) return 'none'
  const h = crypto.createHash('sha256')
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name)
      if (e.isDirectory()) walk(p)
      else h.update(p).update(fs.readFileSync(p))
    }
  }
  walk(dir)
  return h.digest('hex')
}

describe.skipIf(!reachable)('발행 실패 시 기존 공개본 유지', () => {
  it('운영 확인 실패 → 공개 파일 되돌림, 작업 failed, 재시도 시 queued', { timeout: 60_000 }, async () => {
    const editor = createClient(URL, KEY, { auth: { persistSession: false } })
    await editor.auth.signInWithPassword({ email: 'editor@example.com', password: 'local-dev-password-1' })
    const { data: created } = await editor.rpc('create_article', { p_slug: `fail-${Date.now().toString(36)}` })
    const id = (created as { id: string }).id
    const { data: cat } = await editor.from('categories').select('id').limit(1).single()
    const { data: au } = await editor.from('authors').select('id').limit(1).single()
    const saved = await editor.rpc('save_article_draft', {
      p_article_id: id,
      p_expected_version: 1,
      p_payload: { slug: `fail-${Date.now().toString(36)}`, title: '실패 테스트', body: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '실패 시험용 본문입니다.' }] }] }, bodyText: '실패 시험용 본문입니다.', categoryId: cat!.id, authorId: au!.id },
    })
    const version = (saved.data as { version: number }).version
    const { data: job } = await editor.rpc('request_release', { p_article_id: id, p_expected_version: version, p_target: 'public', p_idempotency_key: `fail-${Date.now()}` })

    const before = { content: hashDir('content/published'), release: fs.existsSync('public/release.json') ? fs.readFileSync('public/release.json', 'utf8') : null }
    // 발행이 실패하면 실행기는 0 이 아닌 종료 코드로 끝난다 (GitHub Actions 에 실패로 보이게)
    expect(() =>
      execFileSync('node_modules/.bin/tsx', ['scripts/publish.ts'], {
        env: { ...process.env, PUBLISH_MODE: 'local', PUBLISH_VERIFY_URL: 'http://127.0.0.1:9', PUBLISH_VERIFY_TIMEOUT_MS: '1500' },
        stdio: 'pipe',
      }),
    ).toThrow()
    expect(hashDir('content/published')).toBe(before.content)
    expect(fs.existsSync('public/release.json') ? fs.readFileSync('public/release.json', 'utf8') : null).toBe(before.release)

    const { data: after } = await editor.from('release_jobs').select('status, error_summary').eq('id', (job as { id: string }).id).single()
    expect(after!.status).toBe('failed')
    expect(after!.error_summary).toContain('기존 공개본은 유지됩니다')
    const { data: art } = await editor.from('articles').select('visibility').eq('id', id).single()
    expect(art!.visibility).toBe('draft') // 확인 전에는 공개로 표시하지 않는다

    const retry = await editor.rpc('retry_release', { p_job_id: (job as { id: string }).id })
    expect((retry.data as { status: string }).status).toBe('queued')
    // 정리: 다음 발행에 섞이지 않도록 대기 작업을 실패로 되돌리고 기사를 휴지통으로
    const service = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } })
    await service.from('release_jobs').update({ status: 'failed', error_summary: '테스트 정리' }).eq('id', (job as { id: string }).id)
    expect((await editor.rpc('trash_article', { p_article_id: id })).error).toBeNull()
  })
})
