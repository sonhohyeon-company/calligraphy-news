import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// 관리자 경로에서만 실행: 세션 쿠키 갱신 + 비로그인 시 로그인 화면으로 이동 (낙관적 검사).
// 실제 권한 검증은 각 페이지·서버 액션·DB RLS 에서 다시 한다. 독자 페이지에서는 실행되지 않는다.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) return response
  const supabase = createServerClient(url, key, {
    cookieOptions: { secure: process.env.NODE_ENV === 'production', sameSite: 'lax' }, // 운영(https)에서는 Secure 쿠키
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })
  const { data } = await supabase.auth.getClaims().catch(() => ({ data: null }))
  const isLogin = request.nextUrl.pathname.startsWith('/admin/login')
  if (!data?.claims && !isLogin) {
    const to = request.nextUrl.clone()
    to.pathname = '/admin/login'
    to.search = ''
    return NextResponse.redirect(to)
  }
  return response
}

export const config = { matcher: ['/admin/:path*'] }
