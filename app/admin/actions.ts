'use server'

// 편집국의 모든 변경 작업. Next 서버 액션은 POST 전용이며 Origin/Host 를 비교해 CSRF 를 막는다.
// 각 액션은 ① 편집인 인증·권한 확인 ② zod 입력 검증 ③ RLS 가 적용된 DB 함수 호출 순서로 동작한다.

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { getEditor, type Editor } from '@/lib/security/auth'
import { createSupabaseServer, supabaseConfigured } from '@/lib/supabase/server'
import { toActionError, type ActionError } from '@/lib/admin/errors'
import { defaultSlug, normalizeDraft, emptyEvent, InvalidInput } from '@/lib/admin/draft'
import { SLUG_RE, siteSchema } from '@/lib/content/schema'
import { PRESETS } from '@/lib/admin/presets'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import { triggerPublisher } from '@/lib/publishing/trigger'

type Ok<T = object> = { ok: true } & T
type Result<T = object> = Ok<T> | ActionError
type Sb = Awaited<ReturnType<typeof createSupabaseServer>>

async function withEditor<T>(fn: (sb: Sb, editor: Editor) => Promise<Result<T>>, opts: { admin?: boolean } = {}): Promise<Result<T>> {
  try {
    const { editor, supabase, reason } = await getEditor()
    if (reason === 'unavailable') return toActionError(new Error('fetch failed'))
    if (!editor || !supabase) return { ok: false, code: 'FORBIDDEN', message: '로그인이 필요하거나 편집 권한이 없습니다. 다시 로그인하세요.' }
    if (opts.admin && editor.role !== 'admin') return { ok: false, code: 'FORBIDDEN', message: '발행인(관리자) 권한이 필요한 작업입니다.' }
    return await fn(supabase, editor)
  } catch (e) {
    if (e instanceof InvalidInput) return { ok: false, code: 'INVALID', message: e.message }
    if (e instanceof z.ZodError) return { ok: false, code: 'INVALID', message: [...new Set(e.issues.map(issueKo))].slice(0, 3).join(' / ') }
    if (e instanceof Error && /사진|주소/.test(e.message) && !/fetch/.test(e.message)) return { ok: false, code: 'INVALID', message: e.message }
    const mapped = toActionError(e)
    if (mapped.code === 'UNKNOWN') console.error('[편집국 작업 오류]', e instanceof Error ? e.message : e) // 서버 로그 (비밀값 없음)
    return mapped
  }
}

// 입력 검증 오류를 편집인이 알아볼 수 있게: 칸 이름 + 한국어 설명
const FIELD_KO: Record<string, string> = {
  title: '제목', subtitle: '부제', summary: '요약', slug: '기사 주소', keyPoints: '핵심 내용', seoTitle: '검색 제목', seoDescription: '검색 설명',
  photos: '사진 정보', sources: '출처', event: '행사·공모전 정보', corrections: '정정 기록', tags: '주제어', originalBasis: '취재·검증 근거',
  conflictOfInterest: '이해관계 표시', internalMemo: '내부 메모', alt: '사진 설명', caption: '캡션', transcription: '석문',
}
function issueKo(i: z.core.$ZodIssue): string {
  const label = [...i.path].reverse().map(String).find((p) => FIELD_KO[p]) ?? ''
  const name = label ? `${FIELD_KO[label]}: ` : ''
  if (/[가-힣]/.test(i.message)) return `${name}${i.message}`
  if (i.code === 'too_big') return `${name}${'maximum' in i ? `${String(i.maximum)}자(개) 이하로 줄여 주세요.` : '너무 깁니다.'}`
  if (i.code === 'too_small') return `${name}내용을 입력하세요.`
  return `${name}형식이 올바르지 않습니다.`
}

function fail(e: unknown): never {
  throw e
}

// ───────── 로그인 ─────────

export async function signIn(_prev: unknown, form: FormData): Promise<{ error?: string }> {
  if (!supabaseConfigured()) return { error: '저장소(Supabase) 연결 정보가 설정되지 않았습니다. 기술 관리자에게 알려 주세요.' }
  const parsed = z.object({ email: z.email(), password: z.string().min(1).max(200) }).safeParse({ email: form.get('email'), password: form.get('password') })
  if (!parsed.success) return { error: '이메일 주소와 비밀번호를 정확히 입력하세요.' }
  const supabase = await createSupabaseServer()
  const { error } = await supabase.auth.signInWithPassword(parsed.data)
  if (error) {
    if (/invalid login|credentials/i.test(error.message)) return { error: '이메일 또는 비밀번호가 맞지 않습니다. 대소문자와 한/영 전환을 확인하세요.' }
    if (/rate|too many/i.test(error.message)) return { error: '로그인 시도가 너무 많습니다. 몇 분 뒤 다시 시도하세요.' }
    return { error: toActionError(error).message }
  }
  const { editor } = await getEditor()
  if (!editor) {
    await supabase.auth.signOut()
    return { error: '이 계정에는 편집 권한이 없습니다. 발행인에게 권한을 요청하세요.' }
  }
  redirect('/admin')
}

export async function signOut() {
  const supabase = await createSupabaseServer()
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/admin/login?reason=signed-out')
}

// ───────── 기사 ─────────

export async function createArticle(form: FormData) {
  const preset = PRESETS.find((p) => p.key === form.get('preset')) ?? PRESETS.find((p) => p.key === 'exhibition-news')!
  const type = preset.type
  const res = await withEditor(async (sb, editor) => {
    const { data, error } = await sb.rpc('create_article', { p_slug: defaultSlug() })
    if (error) fail(error)
    const id = (data as { id: string }).id
    // 형식(분류+유형)과 기본 작성자를 첫 저장으로 기록. 작성자: 본인과 연결된 기자 → 없으면 기자가 한 명뿐일 때 그 기자
    const [{ data: authors }, { data: cat }, { data: art }] = await Promise.all([
      sb.from('authors').select('id, user_id').eq('active', true),
      sb.from('categories').select('id').eq('slug', preset.cat).maybeSingle(),
      sb.from('articles').select('slug, version').eq('id', id).single(),
    ])
    const author = (authors ?? []).find((a) => a.user_id === editor.userId) ?? ((authors ?? []).length === 1 ? authors![0] : undefined)
    const payload = normalizeDraft({
      slug: art!.slug,
      body: { type: 'doc', content: [] },
      type,
      categoryId: cat?.id ?? '',
      authorId: author?.id ?? '',
      event: type === 'contest' || type === 'exhibition' ? emptyEvent() : null,
    })
    const { error: e2 } = await sb.rpc('save_article_draft', { p_article_id: id, p_expected_version: art!.version, p_payload: payload })
    if (e2) {
      await sb.rpc('trash_article', { p_article_id: id }) // 다시 시도할 때 빈 기사가 쌓이지 않게
      fail(e2)
    }
    return { ok: true as const, id }
  })
  if (!res.ok) redirect(`/admin/articles/new?error=${res.code === 'FORBIDDEN' ? 'forbidden' : 'failed'}`)
  redirect(`/admin/articles/${res.id}/edit`)
}

export async function saveDraft(articleId: string, expectedVersion: number, payload: unknown) {
  return withEditor(async (sb) => {
    z.uuid().parse(articleId)
    z.number().int().positive().parse(expectedVersion)
    const draft = normalizeDraft(payload)
    const { data, error } = await sb.rpc('save_article_draft', { p_article_id: articleId, p_expected_version: expectedVersion, p_payload: draft })
    if (error) fail(error)
    const r = data as { version: number; revisionId: string; savedAt: string }
    return { ok: true as const, version: r.version, revisionId: r.revisionId, savedAt: r.savedAt }
  })
}

const TARGETS = ['public', 'withdrawn', 'trashed'] as const

export async function requestRelease(articleId: string, expectedVersion: number, target: (typeof TARGETS)[number], idempotencyKey: string) {
  return withEditor(async (sb) => {
    z.uuid().parse(articleId)
    z.number().int().positive().parse(expectedVersion)
    z.enum(TARGETS).parse(target)
    z.string().min(8).max(100).parse(idempotencyKey)
    const { data, error } = await sb.rpc('request_release', {
      p_article_id: articleId,
      p_expected_version: expectedVersion,
      p_target: target,
      p_idempotency_key: idempotencyKey,
    })
    if (error) fail(error)
    const job = data as { id: string; status: string }
    const trig = await triggerPublisher(`article:${articleId}`)
    revalidatePath('/admin', 'layout')
    return { ok: true as const, jobId: job.id, status: job.status, triggered: trig.ok, triggerMessage: trig.message }
  })
}

export async function getJobStatus(jobId: string) {
  return withEditor(async (sb) => {
    z.uuid().parse(jobId)
    const { data, error } = await sb.from('release_jobs').select('id, status, error_summary, release_id, updated_at').eq('id', jobId).single()
    if (error) fail(error)
    return { ok: true as const, job: data as { id: string; status: string; error_summary: string | null; release_id: string | null; updated_at: string } }
  })
}

export async function retryRelease(jobId: string) {
  return withEditor(async (sb) => {
    z.uuid().parse(jobId)
    const { data, error } = await sb.rpc('retry_release', { p_job_id: jobId })
    if (error) fail(error)
    const trig = await triggerPublisher(`retry:${jobId}`)
    revalidatePath('/admin/releases')
    return { ok: true as const, status: (data as { status: string }).status, triggered: trig.ok, triggerMessage: trig.message }
  })
}

/** 발행 확인(재조정)만 다시 실행: 배포는 됐는데 DB 확정이 안 된 작업을 운영 release.json 과 비교해 바로잡는다 */
export async function runReconcile() {
  return withEditor<{ message: string }>(async () => {
    const trig = await triggerPublisher('reconcile')
    return trig.ok ? { ok: true as const, message: trig.message } : { ok: false as const, code: 'TRIGGER', message: trig.message }
  })
}

export async function trashArticle(articleId: string) {
  return withEditor(async (sb) => {
    const { error } = await sb.rpc('trash_article', { p_article_id: z.uuid().parse(articleId) })
    if (error) fail(error)
    revalidatePath('/admin', 'layout')
    return { ok: true as const }
  })
}

export async function restoreArticle(articleId: string) {
  return withEditor(async (sb) => {
    const { error } = await sb.rpc('restore_article', { p_article_id: z.uuid().parse(articleId) })
    if (error) fail(error)
    revalidatePath('/admin', 'layout')
    return { ok: true as const }
  })
}

export async function deleteArticlePermanently(articleId: string, confirmSlug: string) {
  return withEditor(
    async (sb) => {
      const { error } = await sb.rpc('delete_article_permanently', { p_article_id: z.uuid().parse(articleId), p_confirm_slug: confirmSlug.trim() })
      if (error) fail(error)
      revalidatePath('/admin', 'layout')
      return { ok: true as const }
    },
    { admin: true },
  )
}

export async function duplicateArticle(articleId: string) {
  return withEditor(async (sb) => {
    const { data, error } = await sb.rpc('duplicate_article', { p_article_id: z.uuid().parse(articleId), p_new_slug: defaultSlug() })
    if (error) fail(error)
    revalidatePath('/admin/articles')
    return { ok: true as const, id: (data as { id: string }).id }
  })
}

// ───────── 사진 ─────────

const variantSchema = z.object({
  name: z.enum(['thumb', 'body', 'large']),
  key: z.string().regex(/^[a-f0-9]{64}\.(webp|jpg|png)$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  width: z.number().int().positive().max(4000),
  height: z.number().int().positive().max(8000),
  bytes: z.number().int().positive().max(3 * 1024 * 1024),
  format: z.enum(['webp', 'jpeg', 'png']),
})

const mediaMetaSchema = z.object({
  alt: z.string().max(300).default(''),
  caption: z.string().max(500).default(''),
  artworkTitle: z.string().max(200).default(''),
  artist: z.string().max(100).default(''),
  source: z.string().max(300).default(''),
  photographer: z.string().max(100).default(''),
  rightsStatus: z.enum(['unknown', 'permitted', 'own', 'public_domain']).default('unknown'),
  rightsNote: z.string().max(500).default(''),
})

export async function findMediaBySha(sha: string) {
  return withEditor(async (sb) => {
    const { data } = await sb.from('media').select('*').eq('source_sha256', z.string().regex(/^[a-f0-9]{64}$/).parse(sha)).maybeSingle()
    return { ok: true as const, media: data }
  })
}

export async function registerMedia(input: unknown) {
  return withEditor(async (sb) => {
    const m = z
      .object({
        sourceSha256: z.string().regex(/^[a-f0-9]{64}$/),
        originalName: z.string().max(200),
        originalBytes: z.number().int().nonnegative(),
        qualityMode: z.enum(['balanced', 'quality']),
        variants: z.array(variantSchema).min(2).max(3),
        meta: mediaMetaSchema,
      })
      .parse(input)
    const body = m.variants.find((v) => v.name === 'body')
    if (!body || !m.variants.some((v) => v.name === 'thumb')) throw new Error('사진 파일 구성이 올바르지 않습니다. 다시 올려 주세요.')
    // 업로드가 실제로 끝났는지 확인 (파일 형식·디코딩 재검증은 발행 작업에서 한 번 더 한다)
    const { data: listed } = await sb.storage.from('media').list('', { search: body.sha256, limit: 5 })
    if (!listed?.some((o) => o.name === body.key)) throw new Error('사진 파일 업로드가 끝나지 않았습니다. 다시 올려 주세요.')
    const { data, error } = await sb
      .from('media')
      .insert({
        source_sha256: m.sourceSha256,
        format: body.format,
        width: body.width,
        height: body.height,
        size_bytes: m.variants.reduce((s, v) => s + v.bytes, 0),
        variants: m.variants,
        original_name: m.originalName,
        original_bytes: m.originalBytes,
        quality_mode: m.qualityMode,
        alt: m.meta.alt,
        caption: m.meta.caption,
        artwork_title: m.meta.artworkTitle,
        artist: m.meta.artist,
        source: m.meta.source,
        photographer: m.meta.photographer,
        rights_status: m.meta.rightsStatus,
        rights_note: m.meta.rightsNote,
      })
      .select('*')
      .single()
    if (error) fail(error)
    return { ok: true as const, media: data }
  })
}

// 사진 정보 일부만 고칠 때: 기본값('')이 없는 스키마로 읽어 보낸 칸만 바꾼다
// (zod 의 .partial() 은 .default('') 를 그대로 적용해, 권한만 바꿔도 설명·캡션이 빈칸으로 덮이던 문제)
const mediaPatchSchema = z
  .object({
    alt: z.string().max(300),
    caption: z.string().max(500),
    artworkTitle: z.string().max(200),
    artist: z.string().max(100),
    source: z.string().max(300),
    photographer: z.string().max(100),
    rightsStatus: z.enum(['unknown', 'permitted', 'own', 'public_domain']),
    rightsNote: z.string().max(500),
  })
  .partial()

export async function updateMedia(id: string, input: unknown) {
  return withEditor(async (sb) => {
    const m = mediaPatchSchema.parse(input)
    const patch: Record<string, string> = {}
    const map = { alt: 'alt', caption: 'caption', artworkTitle: 'artwork_title', artist: 'artist', source: 'source', photographer: 'photographer', rightsStatus: 'rights_status', rightsNote: 'rights_note' } as const
    for (const [k, col] of Object.entries(map)) {
      const v = m[k as keyof typeof m]
      if (v !== undefined) patch[col] = v
    }
    const { error } = await sb.from('media').update(patch).eq('id', z.uuid().parse(id))
    if (error) fail(error)
    return { ok: true as const }
  })
}

export async function deleteMedia(id: string) {
  return withEditor(async (sb) => {
    const { data: m } = await sb.from('media').select('variants').eq('id', z.uuid().parse(id)).single()
    const { error } = await sb.rpc('delete_media', { p_media_id: id })
    if (error) fail(error)
    // 파일 삭제는 발행인 권한(Storage 정책). 권한이 없으면 파일은 남고 DB 기록만 지워진다 (정리 안내 참조)
    // 해시 파일 이름만 지운다 (기록이 조작돼도 다른 경로의 파일을 지우지 않게)
    const keys = ((m?.variants ?? []) as { key: string }[]).map((v) => v.key).filter((k) => /^[a-f0-9]{64}\.(webp|jpg|png)$/.test(k))
    // 같은 내용으로 다시 만든 파일은 이름(해시)이 같아 다른 사진 기록과 공유될 수 있다 → 아직 쓰는 파일은 남긴다
    const unused: string[] = []
    for (const key of keys) {
      // jsonb 포함 검사는 JSON 문자열로 넘겨야 한다 (배열을 그대로 넘기면 잘못 직렬화된다). 조회가 실패하면 지우지 않는다
      const { data: others, error: lookupError } = await sb.from('media').select('id').filter('variants', 'cs', JSON.stringify([{ key }])).limit(1)
      if (!lookupError && others && others.length === 0) unused.push(key)
    }
    if (unused.length) await sb.storage.from('media').remove(unused)
    revalidatePath('/admin/media')
    return { ok: true as const }
  })
}

// ───────── 분류·작성자 ─────────

export async function saveCategory(input: unknown) {
  return withEditor(async (sb) => {
    const c = z
      .object({
        id: z.uuid().optional(),
        slug: z.string().regex(SLUG_RE, '주소는 영문 소문자·숫자·하이픈만 쓸 수 있습니다.').max(40),
        name: z.string().trim().min(1, '이름을 입력하세요.').max(40),
        description: z.string().max(300).default(''),
        sortOrder: z.number().int().default(0),
      })
      .parse(input)
    const row = { slug: c.slug, name: c.name, description: c.description, sort_order: c.sortOrder }
    const { error } = c.id ? await sb.from('categories').update(row).eq('id', c.id) : await sb.from('categories').insert(row)
    if (error) fail(error)
    revalidatePath('/admin/categories')
    return { ok: true as const }
  })
}

export async function deleteCategory(id: string) {
  return withEditor<object>(async (sb) => {
    const { count } = await sb.from('article_revisions').select('id', { count: 'exact', head: true }).eq('category_id', z.uuid().parse(id))
    if (count) return { ok: false as const, code: 'IN_USE', message: `이 분류를 쓰는 기사(수정 기록 포함)가 ${count}건 있어 삭제할 수 없습니다. 이름만 바꾸거나 기사 분류를 먼저 옮기세요.` }
    const { error } = await sb.from('categories').delete().eq('id', id)
    if (error) fail(error)
    revalidatePath('/admin/categories')
    return { ok: true as const }
  })
}

export async function saveAuthor(input: unknown) {
  return withEditor(async (sb) => {
    const a = z
      .object({
        id: z.uuid().optional(),
        slug: z.string().regex(SLUG_RE, '주소는 영문 소문자·숫자·하이픈만 쓸 수 있습니다.').max(40),
        publicName: z.string().trim().min(1, '이름을 입력하세요.').max(60),
        title: z.string().max(100).default(''),
        verifiedBio: z.string().max(2000).default(''),
        links: z.array(z.object({ label: z.string().min(1).max(60), url: z.url({ protocol: /^https$/, message: '링크는 https:// 주소여야 합니다.' }) })).max(5).default([]),
        active: z.boolean().default(true),
        linkToMe: z.boolean().default(false),
      })
      .parse(input)
    const { editor } = await getEditor()
    const row = {
      slug: a.slug,
      public_name: a.publicName,
      title: a.title,
      verified_bio: a.verifiedBio,
      public_links: a.links,
      active: a.active,
      ...(a.linkToMe ? { user_id: editor!.userId } : {}),
    }
    const { error } = a.id ? await sb.from('authors').update(row).eq('id', a.id) : await sb.from('authors').insert(row)
    if (error) fail(error)
    revalidatePath('/admin/authors')
    return { ok: true as const }
  })
}

// ───────── 신문사 설정 ─────────

export async function saveSettings(data: unknown, expectedVersion: number) {
  return withEditor<{ version: number }>(
    async (sb) => {
      const site = siteSchema.parse({ ...DEFAULT_SITE, ...(data as object) })
      const { data: rows, error } = await sb
        .from('site_settings')
        .update({ data: site, version: expectedVersion + 1, updated_at: new Date().toISOString() })
        .eq('id', 1)
        .eq('version', expectedVersion)
        .select('version')
      if (error) fail(error)
      if (!rows?.length) return { ok: false as const, code: 'CONFLICT', message: '다른 곳에서 설정이 먼저 바뀌었습니다. 페이지를 새로 고친 뒤 다시 저장하세요.' }
      revalidatePath('/admin', 'layout')
      return { ok: true as const, version: rows[0]!.version as number }
    },
    { admin: true },
  )
}

/** 신문 첫 화면 꾸미기: 머리기사·이 주의 작품 (빈 값 = 자동) */
export async function saveHomeSettings(input: unknown) {
  return withEditor<object>(
    async (sb) => {
      const id = z.uuid().or(z.literal(''))
      const h = z.object({ featuredArticleId: id, featuredWorkId: id }).parse(input)
      const { data: row, error: readError } = await sb.from('site_settings').select('data, version').eq('id', 1).single()
      if (readError || !row) fail(readError ?? new Error('NOT_FOUND'))
      const next = { ...DEFAULT_SITE, ...(row.data as object), ...h }
      // 읽은 뒤 다른 곳에서 설정이 바뀌었으면 덮어쓰지 않는다 (버전 조건)
      const { data: rows, error } = await sb.from('site_settings').update({ data: next, version: row.version + 1, updated_at: new Date().toISOString() }).eq('id', 1).eq('version', row.version).select('id')
      if (error) fail(error)
      if (!rows?.length) return { ok: false as const, code: 'CONFLICT', message: '다른 곳에서 설정이 먼저 바뀌었습니다. 페이지를 새로 고친 뒤 다시 고르세요.' }
      revalidatePath('/admin', 'layout')
      return { ok: true as const }
    },
    { admin: true },
  )
}

export async function requestSettingsRelease(idempotencyKey: string) {
  return withEditor(async (sb) => {
    const { data, error } = await sb.rpc('request_settings_release', { p_idempotency_key: z.string().min(8).max(100).parse(idempotencyKey) })
    if (error) fail(error)
    const trig = await triggerPublisher('settings')
    revalidatePath('/admin/releases')
    return { ok: true as const, jobId: (data as { id: string }).id, triggered: trig.ok, triggerMessage: trig.message }
  })
}
