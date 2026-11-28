'use client'

import { useState } from 'react'

// PC 화면 / 휴대전화 화면(390px, 실제 화면 폭 기준으로 다시 배치) 미리보기 전환
export function PreviewFrameToggle({ id, children }: { id: string; children: React.ReactNode }) {
  const [mode, setMode] = useState<'pc' | 'mobile'>('pc')
  return (
    <div>
      <div role="group" aria-label="미리보기 화면 크기" className="mb-3 flex gap-2">
        <button type="button" className="btn btn-sm aria-pressed:bg-indigo aria-pressed:text-white" aria-pressed={mode === 'pc'} onClick={() => setMode('pc')}>PC 화면</button>
        <button type="button" className="btn btn-sm aria-pressed:bg-indigo aria-pressed:text-white" aria-pressed={mode === 'mobile'} onClick={() => setMode('mobile')}>휴대전화 화면</button>
      </div>
      {mode === 'pc' ? children : (
        <iframe title="휴대전화 화면 미리보기" src={`/admin/articles/${id}/preview?frame=1`} className="mx-auto block h-[52rem] w-[390px] max-w-full rounded-[1.5rem] border-[10px] border-ink bg-paper" />
      )}
    </div>
  )
}
