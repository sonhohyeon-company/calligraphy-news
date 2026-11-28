import fs from 'node:fs'
import { createClient } from '@supabase/supabase-js'

// 시험이 만든 기사(rls-·recon-·fail-·del-·편집국 흐름 시험)를 로컬 DB에서 지운다.
// 편집국 화면에 시험 기사가 쌓이지 않게 한다. 로컬(127.0.0.1/localhost) DB 에서만 동작.
export default async function cleanup() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  if (!key || !/^https?:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) return
  const db = createClient(url, key, { auth: { persistSession: false } })
  const { data } = await db.from('admin_articles').select('id, slug, title').or('slug.like.rls-%,slug.like.recon-%,slug.like.fail-%,slug.like.del-%,title.like.테스트 공모전 기사%,and(visibility.eq.draft,title.eq."")').limit(500)
  const ids = (data ?? []).map((a) => a.id)
  if (!ids.length) return
  await db.from('articles').update({ draft_revision_id: null, published_revision_id: null }).in('id', ids)
  await db.from('release_jobs').delete().in('article_id', ids)
  await db.from('articles').delete().in('id', ids)
}
