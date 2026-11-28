// 기술 관리자용 전체 백업: DB 기록(JSON) + 압축 사진 파일 + 무결성 목록(sha256)
// 사용법: tsx scripts/backup.ts [저장폴더]   (기본: backups/YYYY-MM-DD)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

if (!process.env.SUPABASE_SERVICE_ROLE_KEY && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error('Supabase 주소와 서비스 키가 필요합니다.')
const sb = createClient(url, key, { auth: { persistSession: false } })
const out = process.argv[2] || path.join('backups', new Date().toISOString().slice(0, 10))
fs.mkdirSync(path.join(out, 'media'), { recursive: true })

const TABLES = ['site_settings', 'categories', 'authors', 'media', 'articles', 'article_revisions', 'release_jobs', 'profiles', 'audit_logs'] as const
const data: Record<string, unknown[]> = {}
for (const t of TABLES) {
  const rows: unknown[] = []
  for (let from = 0; ; from += 1000) {
    const { data: page, error } = await sb.from(t).select('*').range(from, from + 999)
    if (error) throw new Error(`${t} 읽기 실패: ${error.message}`)
    rows.push(...(page ?? []))
    if (!page || page.length < 1000) break
  }
  data[t] = rows
}
const keys = [...new Set((data.media as { variants: { key: string }[] }[]).flatMap((m) => m.variants.map((v) => v.key)))]
const checksums: Record<string, string> = {}
for (const k of keys) {
  const target = path.join(out, 'media', k)
  if (!fs.existsSync(target)) {
    const { data: blob, error } = await sb.storage.from('media').download(k)
    if (error || !blob) throw new Error(`사진 내려받기 실패: ${k}`)
    fs.writeFileSync(target, Buffer.from(await blob.arrayBuffer()))
  }
  checksums[k] = crypto.createHash('sha256').update(fs.readFileSync(target)).digest('hex')
  if (!k.startsWith(checksums[k]!)) throw new Error(`사진 파일 손상(해시 불일치): ${k}`)
}
const backup = { format: 'calligraphy-news-backup', version: 1, exportedAt: new Date().toISOString(), ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k === 'article_revisions' ? 'revisions' : k === 'site_settings' ? 'settings' : k === 'release_jobs' ? 'releaseJobs' : k, v])), checksums }
fs.writeFileSync(path.join(out, 'backup.json'), JSON.stringify(backup, null, 2))
console.log(`백업 완료: ${out} — 기사 ${data.articles!.length}건, 리비전 ${data.article_revisions!.length}개, 사진 파일 ${keys.length}개`)
