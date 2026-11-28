// 백업에서 복원 (빈 Supabase 프로젝트 또는 초기화한 로컬 DB 대상). 기술 관리자 전용.
// 사용법: tsx scripts/restore.ts <백업폴더 | 관리자 화면에서 받은 zip> [--yes]
// - 로그인 계정(auth)은 복원하지 않는다. 계정을 먼저 만든 뒤 profiles 를 다시 연결한다 (docs/BACKUP_RESTORE.md).
// - 작성자·감사 기록의 계정 연결(user_id, created_by 등)은 비운 채로 복원한다.
import fs from 'node:fs'
import path from 'node:path'
import { unzipSync, strFromU8 } from 'fflate'
import { createClient } from '@supabase/supabase-js'

if (!process.env.SUPABASE_SERVICE_ROLE_KEY && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Supabase 주소와 서비스 키가 필요합니다.')
const src = process.argv[2]
if (!src) throw new Error('백업 폴더 또는 zip 파일 경로를 지정하세요.')
if (!process.argv.includes('--yes')) {
  console.log(`대상: ${url}\n원본: ${src}\n같은 id 의 기록은 덮어씁니다. 진행하려면 --yes 를 붙여 다시 실행하세요.`)
  process.exit(0)
}
const sb = createClient(url, key, { auth: { persistSession: false } })

let json: string
const files = new Map<string, Uint8Array>()
if (src.endsWith('.zip')) {
  const z = unzipSync(new Uint8Array(fs.readFileSync(src)))
  json = strFromU8(z['backup.json']!)
  for (const [name, buf] of Object.entries(z)) if (name.startsWith('media/') && buf.length) files.set(name.slice(6), buf)
} else {
  json = fs.readFileSync(path.join(src, 'backup.json'), 'utf8')
  const dir = path.join(src, 'media')
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) files.set(f, new Uint8Array(fs.readFileSync(path.join(dir, f))))
}
const b = JSON.parse(json)
if (b.format !== 'calligraphy-news-backup') throw new Error('이 프로젝트의 백업 파일이 아닙니다.')

const strip = <T extends Record<string, unknown>>(rows: T[], cols: string[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !cols.includes(k))))
const nullify = <T extends Record<string, unknown>>(rows: T[], cols: string[]) => rows.map((r) => ({ ...r, ...Object.fromEntries(cols.map((c) => [c, null])) }))
async function upsert(table: string, rows: Record<string, unknown>[], onConflict = 'id') {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await sb.from(table).upsert(rows.slice(i, i + 500), { onConflict })
    if (error) throw new Error(`${table} 복원 실패: ${error.message}`)
  }
  console.log(`  ${table}: ${rows.length}건`)
}

console.log('사진 파일 올리는 중…')
for (const [name, buf] of files) {
  const type = name.endsWith('.png') ? 'image/png' : name.endsWith('.jpg') ? 'image/jpeg' : 'image/webp'
  const { error } = await sb.storage.from('media').upload(name, buf, { contentType: type, upsert: true })
  if (error) throw new Error(`사진 복원 실패: ${name} ${error.message}`)
}
console.log(`  사진 파일: ${files.size}개`)
console.log('기록 복원 중…')
// 대상에 같은 주소(slug)를 가진 다른 id 의 분류·작성자가 있으면(초기 seed 등) 쓰이지 않는 경우에만 지운다
for (const [table, rows] of [['categories', b.categories], ['authors', b.authors]] as const) {
  const slugs = (rows as { slug: string }[]).map((r) => r.slug)
  const ids = (rows as { id: string }[]).map((r) => r.id)
  const { data: clash } = await sb.from(table).select('id, slug').in('slug', slugs)
  const stale = (clash ?? []).filter((c) => !ids.includes(c.id)).map((c) => c.id)
  if (stale.length) {
    const { error } = await sb.from(table).delete().in('id', stale)
    if (error) throw new Error(`${table}: 같은 주소의 기존 항목이 기사에서 쓰이고 있어 복원할 수 없습니다. 빈 프로젝트에 복원하세요.`)
  }
}
await upsert('categories', b.categories)
await upsert('authors', nullify(b.authors, ['user_id']))
await upsert('media', nullify(b.media, ['created_by']))
// 기사 ↔ 리비전 순환 참조: 포인터를 비운 채 넣고, 리비전을 넣은 뒤 다시 연결
await upsert('articles', nullify(b.articles, ['draft_revision_id', 'published_revision_id', 'created_by']))
// 동결 리비전은 수정 금지 트리거가 있으므로 새로 넣기만 한다 (이미 있으면 건너뜀)
const existing = new Set<string>()
for (let i = 0; i < b.revisions.length; i += 500) {
  const ids = b.revisions.slice(i, i + 500).map((r: { id: string }) => r.id)
  const { data } = await sb.from('article_revisions').select('id').in('id', ids)
  for (const r of data ?? []) existing.add(r.id)
}
const fresh = nullify(b.revisions.filter((r: { id: string }) => !existing.has(r.id)), ['created_by'])
for (let i = 0; i < fresh.length; i += 500) {
  const { error } = await sb.from('article_revisions').insert(fresh.slice(i, i + 500))
  if (error) throw new Error(`article_revisions 복원 실패: ${error.message}`)
}
console.log(`  article_revisions: 새로 ${fresh.length}건 (기존 ${existing.size}건 유지)`)
for (const a of b.articles as { id: string; draft_revision_id: string; published_revision_id: string | null }[]) {
  const { error } = await sb.from('articles').update({ draft_revision_id: a.draft_revision_id, published_revision_id: a.published_revision_id }).eq('id', a.id)
  if (error) throw new Error(`기사 연결 복원 실패: ${a.id} ${error.message}`)
}
await upsert('site_settings', strip(nullify(b.settings, ['updated_by']), []))
console.log('복원 완료. 편집인 계정을 만들고 profiles 를 연결한 뒤, 편집국에서 ‘설정 공개 반영’으로 공개 스냅샷을 다시 만드세요.')
