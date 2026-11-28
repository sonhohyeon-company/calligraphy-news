import 'server-only'
import { siteSchema } from '@/lib/content/schema'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import type { requireEditorPage } from '@/lib/security/auth'

type Sb = Awaited<ReturnType<typeof requireEditorPage>>['supabase']

/** 편집국 설정 화면용: 저장된 설정 + 기본값 */
export async function loadSiteSettings(supabase: Sb) {
  const { data } = await supabase.from('site_settings').select('data, version').eq('id', 1).single()
  const saved = (data?.data ?? {}) as { pages?: object }
  const site = siteSchema.catch(DEFAULT_SITE).parse({ ...DEFAULT_SITE, ...saved, pages: { ...DEFAULT_SITE.pages, ...(saved.pages ?? {}) } })
  return { site, version: (data?.version as number) ?? 1 }
}
