'use client'
import { useFormStatus } from 'react-dom'

/** 새 기사 쓰기 형식 단추: 누르면 모든 단추를 잠가 여러 번 눌러도 기사가 하나만 만들어진다 */
export function PresetButton({ value, className, children }: { value: string; className: string; children: React.ReactNode }) {
  const { pending, data } = useFormStatus()
  const mine = pending && data?.get('preset') === value
  return (
    <button type="submit" name="preset" value={value} disabled={pending} aria-busy={mine || undefined} className={`${className} disabled:cursor-wait ${pending && !mine ? 'disabled:opacity-50' : ''}`}>
      {children}
      {mine && <span role="status" className="px-5 pb-4 text-[0.9286rem] font-semibold text-indigo">작성 화면을 여는 중…</span>}
    </button>
  )
}
