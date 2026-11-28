'use client'

import { useEffect, useState } from 'react'
import { supabaseBrowser } from '@/lib/supabase/browser'

// 비공개 Storage 의 사진을 편집인 화면에서만 보기 위한 1시간짜리 서명 URL
const cache = new Map<string, { url: string; exp: number }>()

export function useSignedUrls(keys: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const joined = [...new Set(keys)].sort().join('|')
  useEffect(() => {
    const list = joined ? joined.split('|') : []
    const now = Date.now()
    const missing = list.filter((k) => (cache.get(k)?.exp ?? 0) <= now)
    const apply = () => setUrls(Object.fromEntries(list.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)!.url])))
    if (!missing.length) return apply()
    let alive = true
    supabaseBrowser()
      .storage.from('media')
      .createSignedUrls(missing, 3600)
      .then(({ data }: { data: { path: string | null; signedUrl: string }[] | null }) => {
        for (const d of data ?? []) if (d.signedUrl && d.path) cache.set(d.path, { url: d.signedUrl, exp: now + 50 * 60 * 1000 })
        if (alive) apply()
      })
    return () => {
      alive = false
    }
  }, [joined])
  return urls
}
