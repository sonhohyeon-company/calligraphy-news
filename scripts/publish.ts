// 발행 작업 실행기 (GitHub Actions 또는 로컬 개발 서버용)
//
// 순서: 재조정 → 대기 작업 확보 → 스냅샷을 임시 폴더에 생성·검증 → 바뀐 사진만 내려받아 재검증
//      → 교체(swap) → [github] 빌드 확인·커밋·푸시(·Deploy Hook) → 운영 URL 의 release.json 확인 → DB 확정
// 어느 단계에서든 실패하면 기존 공개본을 그대로 두고 작업을 '실패'로 기록한다.
//
// 사용법: tsx scripts/publish.ts [--reason 텍스트] [--reconcile-only]

import { execFileSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { authorSchema, categorySchema, siteSchema, type Author, type Category, type PublicArticle } from '../lib/content/schema'
import { DEFAULT_SITE } from '../lib/content/site-defaults'
import type { MediaRow, MediaVariant, RevisionRow } from '../lib/admin/revision'
import { revisionToPublic } from '../lib/publishing/snapshot'
import { sniffImage } from '../lib/image/validate'

const ROOT = process.cwd()
if (!process.env.SUPABASE_SERVICE_ROLE_KEY && fs.existsSync(path.join(ROOT, '.env.local'))) process.loadEnvFile(path.join(ROOT, '.env.local'))

const MODE = process.env.PUBLISH_MODE === 'github' ? 'github' : 'local'
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || ''
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
const VERIFY_URL = (process.env.PUBLISH_VERIFY_URL || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/$/, '')
const CONTENT = path.join(ROOT, 'content/published')
const MEDIA = path.join(ROOT, 'public/media')
const RELEASE_FILE = path.join(ROOT, 'public/release.json')
const STAGE_ROOT = path.join(ROOT, '.publish-stage')
const LOCK = path.join(ROOT, '.publish.lock')
const VERIFY_TIMEOUT_MS = Number(process.env.PUBLISH_VERIFY_TIMEOUT_MS || (MODE === 'github' ? 15 * 60_000 : 60_000))
const STALE_MS = 30 * 60_000

type Job = {
  id: string
  release_id: string | null
  kind: 'article' | 'settings'
  article_id: string | null
  revision_id: string | null
  target_visibility: 'public' | 'withdrawn' | 'trashed' | null
  status: string
  planned: Planned | null
  created_at: string
  updated_at: string
}
type PlannedJob = { jobId: string; articleId: string; revisionId: string | null; target: 'public' | 'withdrawn' | 'trashed'; firstPublishedAt: string | null; modifiedAt: string | null; slug: string }
type Planned = { jobs: PlannedJob[]; settingsJobs: string[] }
type ReleaseManifest = { releaseId: string; generatedAt: string; articles: { id: string; revisionId: string }[] }

const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a)

class PublishError extends Error {}
/** 사진 게재 권한 문제: 이전 공개본을 그대로 두지 않고 발행을 멈춘다 (권리 문제는 안전한 쪽으로) */
class RightsError extends PublishError {}

function db(): SupabaseClient {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new PublishError('발행 작업 설정 오류: Supabase 주소 또는 서비스 키가 없습니다.')
  return createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await p
  if (error) throw new PublishError(`${what} 실패: ${error.message}`)
  return data as T
}

/** id 목록을 100개씩 나눠 조회한다. 한 번에 수백 개를 넘기면 GET 주소가 너무 길어(414) 발행이 통째로 실패한다 */
async function byIds<T>(sb: SupabaseClient, table: string, cols: string, ids: string[], what: string): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < ids.length; i += 100) out.push(...((await q<unknown[]>(sb.from(table).select(cols).in('id', ids.slice(i, i + 100)), what)) as T[]))
  return out
}

/** 응답 행 수 제한(기본 1000행)을 넘어도 빠짐없이 읽는다 (id 순으로 1000개씩) */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += 1000) {
    const rows = await q<T[]>(page(from, from + 999), what)
    out.push(...rows)
    if (rows.length < 1000) return out
  }
}

/** 지금 공개 중인 기사 JSON (id → 기사). 이번에 새로 만들 수 없는 기사는 이 공개본을 그대로 둔다 */
function currentPublic(): Map<string, PublicArticle> {
  const dir = path.join(CONTENT, 'articles')
  const out = new Map<string, PublicArticle>()
  if (!fs.existsSync(dir)) return out
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.json')) continue
    try {
      const a = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as PublicArticle
      if (a?.id) out.set(a.id, a)
    } catch {
      // 읽을 수 없는 파일은 건너뛴다
    }
  }
  return out
}
const mediaKeysIn = (a: PublicArticle) => [...JSON.stringify(a).matchAll(/\/media\/([a-f0-9]{64}\.(?:webp|jpg|png))/g)].map((m) => m[1]!)

// ───────── 잠금 (로컬: 파일, GitHub: workflow concurrency 그룹) ─────────
function acquireLock(): boolean {
  try {
    const fd = fs.openSync(LOCK, 'wx')
    fs.writeSync(fd, String(process.pid))
    fs.closeSync(fd)
    return true
  } catch {
    const pid = Number(fs.readFileSync(LOCK, 'utf8'))
    try {
      process.kill(pid, 0)
      return false // 실행 중인 발행 작업이 대기 작업까지 처리한다
    } catch {
      fs.rmSync(LOCK, { force: true })
      return acquireLock()
    }
  }
}

// ───────── 운영 release.json 확인 ─────────
async function fetchLiveRelease(): Promise<ReleaseManifest | null> {
  if (!VERIFY_URL) return null
  try {
    const res = await fetch(`${VERIFY_URL}/release.json?check=${Date.now()}`, { cache: 'no-store', signal: AbortSignal.timeout(10_000) })
    if (!res.ok) return null
    return (await res.json()) as ReleaseManifest
  } catch {
    return null
  }
}

async function finalize(sb: SupabaseClient, releaseId: string, planned: Planned) {
  const r = await q(sb.rpc('finalize_release', { p_release_id: releaseId, p_planned: planned }), 'DB 발행 확정')
  log('확정 완료', releaseId, r)
}

/** 배포는 됐는데 DB 확정이 안 된 작업을 운영 release.json 과 비교해 바로잡는다 (T28) */
async function reconcile(sb: SupabaseClient) {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString()
  const stuck = await q<Job[]>(
    sb.from('release_jobs').select('*').or(`status.in.(building,deploying),and(status.eq.failed,planned.not.is.null,updated_at.gte."${since}")`),
    '진행 중 작업 조회',
  )
  if (!stuck.length) return
  const live = await fetchLiveRelease()
  const byRelease = new Map<string, Job[]>()
  for (const j of stuck) if (j.release_id) byRelease.set(j.release_id, [...(byRelease.get(j.release_id) ?? []), j])
  for (const [releaseId, jobs] of byRelease) {
    if (live?.releaseId === releaseId && jobs[0]?.planned) {
      log('재조정: 운영 배포 확인됨 → DB 확정', releaseId)
      await finalize(sb, releaseId, jobs[0].planned)
    }
  }
  const now = Date.now()
  for (const j of stuck) {
    if (live?.releaseId === j.release_id || j.status === 'failed') continue
    if (now - new Date(j.updated_at).getTime() > STALE_MS) {
      await sb.from('release_jobs').update({ status: 'failed', completed_at: new Date().toISOString(), error_summary: '배포 확인 시간이 지나 실패로 처리했습니다. 기존 공개 기사는 그대로입니다. 다시 시도하세요.' }).eq('id', j.id)
    }
  }
}

// ───────── 이미지 동기화·재검증 ─────────
async function ensureMedia(sb: SupabaseClient, v: MediaVariant) {
  if (!/^[a-f0-9]{64}\.(webp|jpg|png)$/.test(v.key)) throw new PublishError(`허용되지 않은 사진 파일 이름: ${v.key}`)
  const file = path.join(MEDIA, v.key)
  if (fs.existsSync(file)) return // 해시 파일명: 같은 파일을 다시 내려받지 않는다
  const { data, error } = await sb.storage.from('media').download(v.key)
  if (error || !data) throw new PublishError(`사진 내려받기 실패: ${v.key}`)
  const buf = Buffer.from(await data.arrayBuffer())
  if (buf.length > 3 * 1024 * 1024) throw new PublishError(`사진 파일이 너무 큽니다: ${v.key}`)
  const sha = crypto.createHash('sha256').update(buf).digest('hex')
  if (`${sha}.${v.key.split('.').pop()}` !== v.key) throw new PublishError(`사진 파일 내용이 기록과 다릅니다(해시 불일치): ${v.key}`)
  const sniffed = sniffImage(buf.subarray(0, 64))
  const expected = v.key.endsWith('.jpg') ? 'jpeg' : v.key.endsWith('.png') ? 'png' : 'webp'
  if (sniffed !== expected) throw new PublishError(`사진 형식이 확장자와 다릅니다: ${v.key}`)
  const meta = await sharp(buf).metadata() // 실제 디코딩 확인
  if (meta.width !== v.width || meta.height !== v.height) throw new PublishError(`사진 크기 기록이 실제와 다릅니다: ${v.key}`)
  if (meta.exif) throw new PublishError(`공개 사진에 촬영 정보(EXIF)가 남아 있습니다: ${v.key}`)
  fs.mkdirSync(MEDIA, { recursive: true })
  fs.writeFileSync(`${file}.tmp`, buf)
  fs.renameSync(`${file}.tmp`, file)
  log('사진 추가', v.key, `${Math.round(buf.length / 1024)}KB`)
}

// ───────── 스냅샷 생성 ─────────
async function buildRelease(sb: SupabaseClient, jobs: Job[], releaseId: string) {
  const now = new Date().toISOString()
  const settingsRow = await q<{ data: object }>(sb.from('site_settings').select('data').eq('id', 1).single(), '설정 조회')
  const site = siteSchema.parse({ ...DEFAULT_SITE, ...settingsRow.data })
  const catRows = await q<{ id: string; slug: string; name: string; description: string; sort_order: number }[]>(sb.from('categories').select('*').order('sort_order'), '분류 조회')
  const authorRows = await q<{ id: string; slug: string; public_name: string; title: string; verified_bio: string; public_links: unknown; active: boolean }[]>(sb.from('authors').select('*'), '작성자 조회')
  const publicRows = await allRows<{ id: string; slug: string; published_revision_id: string; first_published_at: string; public_modified_at: string | null }>(
    (from, to) => sb.from('articles').select('id, slug, published_revision_id, first_published_at, public_modified_at').eq('visibility', 'public').not('published_revision_id', 'is', null).order('id').range(from, to),
    '공개 기사 조회',
  )

  // 같은 기사에 여러 작업이 있으면 가장 최근 요청만 반영, 나머지는 대체(superseded)
  const latest = new Map<string, Job>()
  const superseded: Job[] = []
  for (const j of [...jobs].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    if (j.kind !== 'article' || !j.article_id) continue
    const prev = latest.get(j.article_id)
    if (prev) superseded.push(prev)
    latest.set(j.article_id, j)
  }

  const target = new Map(publicRows.map((a) => [a.id, { revisionId: a.published_revision_id, slug: a.slug, publishedAt: a.first_published_at, modifiedAt: a.public_modified_at ?? a.first_published_at }]))
  const plannedJobs: PlannedJob[] = []
  const jobArticleIds = [...latest.keys()]
  const jobArticles = await byIds<{ id: string; slug: string; visibility: string; published_revision_id: string | null; first_published_at: string | null; public_modified_at: string | null }>(
    sb,
    'articles',
    'id, slug, visibility, published_revision_id, first_published_at, public_modified_at',
    jobArticleIds,
    '작업 기사 조회',
  )
  const versions = new Map<string, number>()
  const verIds = [...new Set([...latest.values()].map((j) => j.revision_id).concat(jobArticles.map((a) => a.published_revision_id)).filter(Boolean) as string[])]
  for (const r of await byIds<{ id: string; version: number }>(sb, 'article_revisions', 'id, version', verIds, '리비전 조회')) versions.set(r.id, r.version)

  for (const [articleId, job] of latest) {
    const a = jobArticles.find((x) => x.id === articleId)
    if (!a) {
      superseded.push(job)
      continue
    }
    if (job.target_visibility === 'public' && job.revision_id) {
      const cur = a.published_revision_id ? versions.get(a.published_revision_id) ?? 0 : 0
      if ((versions.get(job.revision_id) ?? 0) < cur) {
        superseded.push(job) // 오래된 작업이 최신 공개 리비전을 덮어쓰지 않게
        continue
      }
      const firstPublishedAt = a.first_published_at ?? now
      const modifiedAt = a.published_revision_id === job.revision_id ? a.public_modified_at ?? firstPublishedAt : a.first_published_at ? now : firstPublishedAt
      target.set(articleId, { revisionId: job.revision_id, slug: a.slug, publishedAt: firstPublishedAt, modifiedAt })
      plannedJobs.push({ jobId: job.id, articleId, revisionId: job.revision_id, target: 'public', firstPublishedAt, modifiedAt, slug: a.slug })
    } else if (job.target_visibility === 'withdrawn' || job.target_visibility === 'trashed') {
      target.delete(articleId)
      plannedJobs.push({ jobId: job.id, articleId, revisionId: null, target: job.target_visibility, firstPublishedAt: null, modifiedAt: null, slug: a.slug })
    }
  }

  // 공개 대상 리비전·사진 일괄 조회
  const revIds = [...target.values()].map((t) => t.revisionId)
  const revs = await byIds<RevisionRow>(sb, 'article_revisions', '*', revIds, '공개 리비전 조회')
  const mediaIds = [...new Set(revs.flatMap((r) => (r.photos ?? []).map((p) => p.mediaId)))]
  const mediaRows = await byIds<MediaRow>(sb, 'media', '*', mediaIds, '사진 기록 조회')
  const media = new Map(mediaRows.map((m) => [m.id, m]))
  const catById = new Map(catRows.map((c) => [c.id, c]))
  const authorById = new Map(authorRows.map((a) => [a.id, a]))

  // 기사마다 따로 만든다. 한 기사가 검증(사진 권한 등)에 실패해도 다른 기사·설정 발행은 막지 않는다:
  //  - 이번 요청 기사: 그 작업만 '실패'로 기록하고, 지금 공개 중인 판(있으면)을 그대로 둔다
  //  - 이번 요청이 아닌 공개 기사: 지금 공개 중인 판을 그대로 둔다 (공개본 파일이 없으면 발행을 멈춘다)
  const articles: PublicArticle[] = []
  const usedKeys = new Set<string>()
  const failedJobs = new Map<string, string>()
  const published = currentPublic()
  const wasPublic = new Set(publicRows.map((a) => a.id))
  for (const [articleId, t] of target) {
    const rev = revs.find((r) => r.id === t.revisionId)
    try {
      if (!rev) throw new PublishError(`공개 리비전을 찾을 수 없습니다: ${articleId}`)
      if (!rev.frozen_at) throw new PublishError(`동결되지 않은 리비전은 공개할 수 없습니다: ${articleId}`)
      const cat = rev.category_id ? catById.get(rev.category_id) : undefined
      const author = rev.author_id ? authorById.get(rev.author_id) : undefined
      if (!cat || !author) throw new PublishError('분류 또는 작성자가 없습니다.')
      const unconfirmed = (rev.photos ?? []).filter((p) => (media.get(p.mediaId)?.rights_status ?? 'unknown') === 'unknown')
      if (unconfirmed.length) {
        throw new RightsError(`공개 기사 ‘${rev.title}’의 사진 ${unconfirmed.length}장이 게재 권한 ‘확인 안 됨’이라 발행을 멈췄습니다. 그 기사에서 사진을 빼거나 기사를 내린 뒤, 또는 권한을 확인한 뒤 다시 발행하세요.`)
      }
      let built: PublicArticle
      try {
        built = revisionToPublic({ articleId, slug: t.slug, revision: rev, media, categorySlug: cat.slug, authorSlug: author.slug, publishedAt: t.publishedAt, modifiedAt: t.modifiedAt })
      } catch (e) {
        throw new PublishError(e instanceof Error ? e.message.slice(0, 300) : String(e))
      }
      // 사진: 바뀐 파일만 내려받아 재검증
      const keys: string[] = []
      for (const p of rev.photos ?? []) for (const v of media.get(p.mediaId)?.variants ?? []) {
        await ensureMedia(sb, v)
        keys.push(v.key)
      }
      articles.push(built)
      keys.forEach((k) => usedKeys.add(k))
    } catch (e) {
      // 권리 문제는 이전 공개본(그 사진이 들어 있는 판)을 유지하지 않고 묶음 전체를 멈춘다 (발행 기록에 사유가 남는다)
      if (e instanceof RightsError) throw e
      const reason = `기사 ‘${rev?.title ?? articleId}’ 검증 실패: ${e instanceof Error ? e.message : String(e)}`
      const job = latest.get(articleId)
      const pj = job ? plannedJobs.findIndex((p) => p.jobId === job.id) : -1
      if (job && pj >= 0) {
        failedJobs.set(job.id, reason)
        plannedJobs.splice(pj, 1)
      }
      const prev = published.get(articleId)
      if (prev) {
        // 6) 공개본이 가리키는 분류·작성자 주소가 지금도 있어야 한다 (주소를 바꿨다면 기자명·분류 목록이 빠진다)
        if (!catRows.some((c) => c.slug === prev.categorySlug) || !authorRows.some((a) => a.slug === prev.authorSlug)) {
          throw new PublishError(`${reason} 이전 공개본의 분류·작성자 주소가 바뀌어 그대로 둘 수 없습니다. 이 기사를 고쳐 다시 발행하세요.`)
        }
        log('이전 공개본 유지', prev.slug, reason)
        articles.push(prev)
        mediaKeysIn(prev).forEach((k) => usedKeys.add(k))
      } else if (wasPublic.has(articleId)) {
        throw new PublishError(reason) // 공개 중인데 새로 만들 수도, 공개본을 찾을 수도 없다: 기사가 사라지지 않게 멈춘다
      }
    }
  }
  const slugs = new Set<string>()
  for (const a of articles) {
    if (slugs.has(a.slug)) throw new PublishError(`같은 주소의 공개 기사가 둘 이상입니다: ${a.slug}`)
    slugs.add(a.slug)
  }

  const categories: Category[] = catRows.map((c) => categorySchema.parse({ slug: c.slug, name: c.name, description: c.description, sortOrder: c.sort_order }))
  const usedAuthors = new Set(articles.map((a) => a.authorSlug))
  const authors: Author[] = authorRows
    .filter((a) => usedAuthors.has(a.slug))
    .map((a) => authorSchema.parse({ slug: a.slug, name: a.public_name, title: a.title, bio: a.verified_bio, links: a.public_links ?? [] }))

  const stage = path.join(STAGE_ROOT, releaseId)
  fs.rmSync(stage, { recursive: true, force: true })
  fs.mkdirSync(path.join(stage, 'articles'), { recursive: true })
  const write = (f: string, d: unknown) => fs.writeFileSync(path.join(stage, f), JSON.stringify(d, null, 2) + '\n')
  write('site.json', site)
  write('categories.json', categories)
  write('authors.json', authors)
  for (const a of articles) write(`articles/${a.slug}.json`, a)
  fs.writeFileSync(path.join(stage, '.gitkeep'), '')

  const manifest: ReleaseManifest = {
    releaseId,
    generatedAt: now,
    articles: articles.map((a) => ({ id: a.id, revisionId: a.revisionId })).sort((x, y) => x.id.localeCompare(y.id)),
  }
  const planned: Planned = { jobs: plannedJobs, settingsJobs: jobs.filter((j) => j.kind === 'settings').map((j) => j.id) }
  return { stage, manifest, planned, superseded, failedJobs, usedKeys, articleCount: articles.length }
}

/** 임시 폴더를 공개 위치로 교체한다. 검증이 끝날 때까지 이전 공개본을 보관해 되돌릴 수 있게 한다. */
function swapIn(stage: string, manifest: ReleaseManifest, usedKeys: Set<string>) {
  const old = `${stage}.old`
  const oldRelease = fs.existsSync(RELEASE_FILE) ? fs.readFileSync(RELEASE_FILE) : null
  if (fs.existsSync(CONTENT)) fs.renameSync(CONTENT, old)
  fs.renameSync(stage, CONTENT)
  fs.writeFileSync(RELEASE_FILE, JSON.stringify(manifest, null, 2) + '\n')
  return {
    rollback() {
      fs.rmSync(CONTENT, { recursive: true, force: true })
      if (fs.existsSync(old)) fs.renameSync(old, CONTENT)
      if (oldRelease) fs.writeFileSync(RELEASE_FILE, oldRelease)
      else fs.rmSync(RELEASE_FILE, { force: true })
      log('이전 공개본으로 되돌렸습니다.')
    },
    commit() {
      fs.rmSync(old, { recursive: true, force: true })
      // 더 이상 어떤 공개 기사도 쓰지 않는 사진 파일 정리 (개발용 _samples 폴더는 건드리지 않음)
      if (fs.existsSync(MEDIA)) {
        for (const f of fs.readdirSync(MEDIA)) {
          if (/^[a-f0-9]{64}\.(webp|jpg|png)$/.test(f) && !usedKeys.has(f)) fs.rmSync(path.join(MEDIA, f))
        }
      }
    },
  }
}

function git(...args: string[]) {
  return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim()
}

// 발행 결과물 경로. 사진이 하나도 없으면 public/media 폴더가 저장소에서 사라질 수 있어(빈 폴더는 git 이 기록하지 않음)
// 지금 있는 경로만 git 명령에 넘긴다 (없는 경로를 넘기면 git add 가 'pathspec did not match' 로 실패한다)
const OUTPUTS = ['content/published', 'public/media', 'public/release.json']
const outputs = () => OUTPUTS.filter((p) => fs.existsSync(path.join(ROOT, p)) || git('ls-files', '--', p) !== '')

function restoreFromGit() {
  try {
    git('checkout', '--', ...outputs())
    git('clean', '-fdq', '--', ...outputs().filter((p) => !p.endsWith('.json')))
  } catch (e) {
    log('복원 경고', e)
  }
}

/** 발행 중 다른 커밋(코드 수정 등)이 먼저 올라가 push 가 거절되면, 최신 main 위로 발행 커밋을 옮겨 다시 올린다.
 *  발행 결과물은 방금 DB 에서 새로 만든 것이 가장 최신이므로 겹치면 발행 커밋 쪽(-X theirs)을 쓴다 */
function pushWithRebase() {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  for (let i = 1; ; i++) {
    try {
      git('push', 'origin', 'HEAD')
      return
    } catch (e) {
      if (i >= 3) throw e
      log(`push 거절 → 최신 ${branch} 위로 옮겨 다시 시도 (${i}/2)`)
      git('fetch', '--depth=50', 'origin', branch)
      git('rebase', '-X', 'theirs', `origin/${branch}`)
    }
  }
}

async function deploy(releaseId: string) {
  if (MODE !== 'github') return // 로컬: 개발 서버가 교체된 파일을 바로 제공
  log('빌드 확인 중')
  execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, CONTENT_DIR: 'content/published' } })
  git('add', '-A', '--', ...outputs())
  const status = git('status', '--porcelain', '--', ...outputs())
  if (!status) log('바뀐 파일 없음 (release.json 만 갱신)')
  git('commit', '-m', `publish: ${releaseId}`, '--allow-empty')
  pushWithRebase()
  const hook = process.env.VERCEL_DEPLOY_HOOK_URL
  if (process.env.DEPLOY_MODE === 'hook') {
    if (!hook) throw new PublishError('DEPLOY_MODE=hook 인데 VERCEL_DEPLOY_HOOK_URL 이 없습니다.')
    const res = await fetch(hook, { method: 'POST', signal: AbortSignal.timeout(20_000) })
    if (!res.ok) throw new PublishError(`Vercel 배포 요청 실패 (응답 ${res.status})`)
  }
}

async function verify(manifest: ReleaseManifest, planned: Planned) {
  if (!VERIFY_URL) throw new PublishError('배포 확인 주소(PUBLISH_VERIFY_URL 또는 NEXT_PUBLIC_SITE_URL)가 없어 발행 완료를 확인할 수 없습니다.')
  const deadline = Date.now() + VERIFY_TIMEOUT_MS
  let live: ReleaseManifest | null = null
  while (Date.now() < deadline) {
    live = await fetchLiveRelease()
    if (live?.releaseId === manifest.releaseId) break
    await new Promise((r) => setTimeout(r, MODE === 'github' ? 15_000 : 1_000))
  }
  if (live?.releaseId !== manifest.releaseId) throw new PublishError(`운영 주소에서 새 배포(${manifest.releaseId})를 확인하지 못했습니다. 기존 공개본은 유지됩니다.`)
  const bad = await checkArticleUrls(planned, deadline)
  if (bad) throw new PublishError(`기사 주소 확인 실패: ${bad}`)
  log('운영 주소 확인 완료', manifest.releaseId)
}

/** 발행한 기사 주소가 기대한 응답(공개 200 / 내림 404·410)을 주는지 확인. 실패하면 설명 문자열 */
async function checkArticleUrls(planned: Planned, deadline: number): Promise<string | null> {
  // CDN·개발 서버 캐시가 갱신될 시간을 주기 위해 기한까지 다시 확인한다.
  for (const j of planned.jobs) {
    let status = 0
    for (;;) {
      status = await fetch(`${VERIFY_URL}/articles/${j.slug}?check=${Date.now()}`, { cache: 'no-store', redirect: 'manual', signal: AbortSignal.timeout(20_000) })
        .then((r) => r.status)
        .catch(() => 0)
      if (j.target === 'public' ? status === 200 : status === 404 || status === 410) break
      if (Date.now() >= deadline) return `/articles/${j.slug} 응답 ${status}`
      await new Promise((r) => setTimeout(r, MODE === 'github' ? 10_000 : 1_000))
    }
  }
  return null
}

function newReleaseId() {
  const t = new Date(Date.now() + 9 * 3600_000).toISOString().replace(/[-:T]/g, '').slice(0, 14)
  return `r${t}-${crypto.randomBytes(2).toString('hex')}`
}

async function main() {
  // '배포 상태 다시 확인'(reconcile) 도 대기 작업이 있으면 함께 발행한다: 같은 동시 실행 그룹에서 대기 중인 발행 실행을
  // 대신하게 되므로, 확인만 하고 끝내면 대기 작업이 다음 요청까지 묶인다
  const reconcileOnly = process.argv.includes('--reconcile-only')
  if (MODE === 'local' && process.env.NODE_ENV === 'production') throw new PublishError('로컬 발행 모드는 운영 환경에서 쓸 수 없습니다.')
  if (MODE === 'local' && !acquireLock()) {
    log('다른 발행 작업이 실행 중입니다. 그 작업이 대기 목록을 이어서 처리합니다.')
    return
  }
  const sb = db()
  try {
    await reconcile(sb)
    if (reconcileOnly) return
    for (let round = 0; round < 10; round++) {
      const queued = await q<Job[]>(sb.from('release_jobs').select('*').eq('status', 'queued').order('created_at'), '대기 작업 조회')
      if (!queued.length) break
      const releaseId = newReleaseId()
      const claimed = await q<Job[]>(
        sb.from('release_jobs').update({ status: 'building', started_at: new Date().toISOString(), release_id: releaseId, error_summary: null, planned: null }).in('id', queued.map((j) => j.id)).eq('status', 'queued').select('*'),
        '작업 확보',
      )
      if (!claimed.length) continue
      const ids = claimed.map((j) => j.id)
      log(`발행 시작 ${releaseId}: 작업 ${ids.length}건`)
      let swap: ReturnType<typeof swapIn> | null = null
      let pushed = false
      try {
        const { stage, manifest, planned, superseded, failedJobs, usedKeys, articleCount } = await buildRelease(sb, claimed, releaseId)
        if (superseded.length) {
          await sb.from('release_jobs').update({ status: 'superseded', completed_at: new Date().toISOString(), error_summary: '같은 기사의 더 최근 요청으로 대체되었습니다.' }).in('id', superseded.map((j) => j.id))
        }
        for (const [jobId, message] of failedJobs) {
          await sb.from('release_jobs').update({ status: 'failed', completed_at: new Date().toISOString(), error_summary: `${message} 지금 공개 중인 판은 그대로입니다.` }).eq('id', jobId)
          process.exitCode = 1
        }
        const activeIds = ids.filter((id) => !superseded.some((s) => s.id === id) && !failedJobs.has(id))
        if (!activeIds.length) {
          log('발행할 작업이 남지 않았습니다 (모두 대체 또는 실패).')
          continue
        }
        await q(sb.from('release_jobs').update({ status: 'deploying', planned }).in('id', activeIds).select('id'), '작업 상태 갱신')
        swap = swapIn(stage, manifest, usedKeys)
        log(`스냅샷 교체: 공개 기사 ${articleCount}건`)
        if (MODE === 'github') {
          swap.commit() // 커밋 전에 쓰지 않는 사진 정리 (실패 시 git 으로 되돌림)
          await deploy(releaseId)
          pushed = true
        }
        await verify(manifest, planned)
        await finalize(sb, releaseId, planned)
        if (MODE !== 'github') swap.commit() // 로컬: DB 확정까지 끝난 뒤에 이전 공개본 백업을 지운다
      } catch (e) {
        let message = e instanceof PublishError ? e.message : `예상하지 못한 오류: ${e instanceof Error ? e.message.slice(0, 300) : String(e)}`
        // 이미 푸시했다면 새 배포가 운영에 반영됐을 수 있다 (다음 실행의 재조정이 실제 상태를 확인한다)
        if (pushed) message = message.replace(' 기존 공개본은 유지됩니다.', '') + ' 새 배포가 이미 반영됐을 수 있어, 다음 발행 때 실제 상태를 자동으로 확인합니다.'
        log('발행 실패', message)
        process.exitCode = 1
        // 운영에 나가기 전이면 공개 파일을 되돌린다. 이미 푸시했다면 다음 실행의 재조정이 실제 배포 여부를 확인한다.
        if (swap && !pushed) {
          if (MODE === 'github') restoreFromGit()
          else swap.rollback()
        }
        await sb.from('release_jobs').update({ status: 'failed', completed_at: new Date().toISOString(), error_summary: message }).in('id', ids).not('status', 'in', '(superseded,failed)')
        // 실패한 묶음의 상태가 확정되지 않았으니 다음 묶음을 만들지 않는다
        // (예: 내리기가 운영에 반영됐는데 DB 확정만 실패한 경우, 다음 묶음이 그 기사를 다시 공개하지 않게)
        break
      }
    }
  } finally {
    if (MODE === 'local') fs.rmSync(LOCK, { force: true })
    fs.rmSync(STAGE_ROOT, { recursive: true, force: true })
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  if (MODE === 'local') fs.rmSync(LOCK, { force: true })
  process.exit(1)
})
