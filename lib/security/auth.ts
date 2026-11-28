import 'server-only'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { createSupabaseServer, supabaseConfigured } from '../supabase/server'

export type Editor = { userId: string; email: string; displayName: string; role: 'editor' | 'admin' }

/** 실제 Auth 서버로 사용자 검증 + DB 에서 편집 권한 확인. 메뉴를 숨기는 것만으로 보안을 대신하지 않는다.
 *  cache: 한 요청 안에서 레이아웃·페이지가 함께 불러도 한 번만 확인한다 (요청마다 새로 확인) */
export const getEditor = cache(async (): Promise<{ editor: Editor | null; supabase: Awaited<ReturnType<typeof createSupabaseServer>> | null; reason?: string }> => {
  if (!supabaseConfigured()) return { editor: null, supabase: null, reason: 'not-configured' }
  const supabase = await createSupabaseServer()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return { editor: null, supabase, reason: error && !/session/i.test(error.message) ? 'unavailable' : 'no-session' }
  const { data: profile } = await supabase.from('profiles').select('display_name, role, active').eq('user_id', data.user.id).maybeSingle()
  if (!profile || !profile.active) return { editor: null, supabase, reason: 'no-role' }
  return {
    editor: { userId: data.user.id, email: data.user.email ?? '', displayName: profile.display_name, role: profile.role },
    supabase,
  }
})

/** 페이지용: 권한 없으면 로그인 화면으로 */
export async function requireEditorPage() {
  const { editor, supabase, reason } = await getEditor()
  if (!editor || !supabase) redirect(`/admin/login${reason && reason !== 'no-session' ? `?reason=${reason}` : ''}`)
  return { editor, supabase }
}
