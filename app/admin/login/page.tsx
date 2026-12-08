import Link from 'next/link'
import { LoginForm } from '@/components/admin/LoginForm'
import { getSite } from '@/lib/content/load'
import { Masthead } from '@/components/public/SiteHeader'

const REASONS: Record<string, string> = {
  'signed-out': '로그아웃했습니다.',
  'no-role': '이 계정에는 편집 권한이 없습니다. 발행인에게 권한을 요청하세요.',
  unavailable: '저장소가 일시 중지되었습니다. 복구 후 다시 시도하세요.',
  'not-configured': '저장소(Supabase) 연결 정보가 설정되지 않았습니다. 기술 관리자에게 알려 주세요.',
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams
  const notice = reason ? REASONS[reason] : undefined
  const name = getSite().name
  return (
    // 왼쪽 먹색 판(제호·표어), 오른쪽 로그인. 휴대전화는 위아래로
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_32rem]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-dark p-12 text-white lg:flex">
        <div className="self-start [&_img]:h-auto [&_img]:w-[22rem]">
          <Masthead name={name} inverse />
        </div>
        <p aria-hidden="true" className="font-brush pointer-events-none absolute -right-6 bottom-24 text-[14rem] leading-none text-white/[0.06]">먹</p>
        <div>
          <p className="display text-[2rem] leading-snug">한 획, 한 편의 기록</p>
          <p className="mt-3 max-w-sm text-on-dark-muted">캘리그라피 소식을 쓰고 발행하는 편집국입니다.</p>
        </div>
      </aside>
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <p className="font-bold text-muted lg:hidden">{name}</p>
          <h1 className="mt-1 text-[1.75rem] font-bold tracking-tight">편집국 로그인</h1>
          {notice && (
            <p role="status" className="mt-5 rounded-lg bg-indigo-tint p-3 font-semibold text-indigo-dark">
              {notice}
            </p>
          )}
          <LoginForm />
          <details className="mt-8 border-t border-line pt-3 text-[0.9375rem] leading-relaxed text-muted">
            <summary className="flex min-h-10 cursor-pointer items-center font-semibold text-ink">로그인이 안 될 때</summary>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              <li>한/영 전환과 대문자 잠금(Caps Lock)을 확인하세요.</li>
              <li>비밀번호를 잊었다면 기술 관리자에게 재설정을 요청하세요. (편집국은 회원가입을 받지 않습니다)</li>
              <li>공용 컴퓨터에서는 작업 후 반드시 로그아웃하세요.</li>
            </ul>
          </details>
          <p className="mt-6">
            <Link href="/" className="link text-[0.9375rem]">독자 화면으로 가기</Link>
          </p>
        </div>
      </main>
    </div>
  )
}
