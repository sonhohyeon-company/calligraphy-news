'use client'

import { useActionState, useState } from 'react'
import { signIn } from '@/app/admin/actions'

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {})
  const [show, setShow] = useState(false)
  // 로그인에 실패해도 이메일은 남긴다. 폼 작업이 끝나면 React 가 폼을 처음 값(defaultValue)으로 되돌리므로 적은 값을 처음 값으로 둔다
  const [email, setEmail] = useState('')
  return (
    <form action={action} className="mt-6 space-y-5 border-t border-line pt-5" noValidate>
      {state.error && (
        <p role="alert" className="bg-error-tint p-3 font-bold text-error">
          {state.error}
        </p>
      )}
      <div>
        <label htmlFor="email" className="label">이메일 주소</label>
        <input id="email" name="email" type="email" autoComplete="username" required className="input" defaultValue={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div>
        <label htmlFor="password" className="label">비밀번호</label>
        <input id="password" name="password" type={show ? 'text' : 'password'} autoComplete="current-password" required className="input" />
        <label className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 text-base">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="h-6 w-6" />
          비밀번호 보이기
        </label>
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary w-full">
        {pending ? '확인 중…' : '로그인'}
      </button>
    </form>
  )
}
