'use client'
import { createBrowserClient } from '@supabase/ssr'

// 관리자 화면에서만 사용 (사진 업로드·미리보기 서명 URL). 독자 화면에서는 import 하지 않는다.
let client: ReturnType<typeof createBrowserClient> | null = null
export function supabaseBrowser() {
  client ??= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: { secure: process.env.NODE_ENV === 'production', sameSite: 'lax' }, // 운영(https)에서는 Secure 쿠키
  })
  return client
}
