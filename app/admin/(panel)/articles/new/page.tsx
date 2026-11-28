import { PRESETS } from '@/lib/admin/presets'
import { AdminTitle, Notice } from '@/components/admin/ui'
import { createArticle } from '../../../actions'
import { PresetButton } from '@/components/admin/PresetButton'

// 새 기사 쓰기: 형식을 고르면 분류(메뉴)·유형·작성자가 정해진 작성 화면이 바로 열린다 (작성 화면에서는 바꾸지 않는다).
// 칸마다 독자 화면에 실리는 모습을 작은 지면 그림(유형별)으로 보여 준다
const ART: Record<string, { tags: string[]; art: React.ReactNode }> = {
  news: {
    tags: ['사진 + 본문'],
    art: (
      <>
        <rect x="14" y="14" width="80" height="52" rx="3" fill="#dfe3ea" />
        <path d="M24 56l18-18 14 12 10-8 18 14" fill="none" stroke="#b9c0cb" strokeWidth="3" strokeLinejoin="round" />
        <rect x="104" y="16" width="62" height="7" rx="2" fill="#121417" />
        <rect x="104" y="28" width="50" height="7" rx="2" fill="#121417" />
        {[44, 53, 62].map((y) => <rect key={y} x="104" y={y} width="62" height="3.5" rx="1.75" fill="#c9ced6" />)}
        {[78, 87, 96].map((y, i) => <rect key={y} x="14" y={y} width={i === 2 ? 110 : 152} height="3.5" rx="1.75" fill="#c9ced6" />)}
      </>
    ),
  },
  interview: {
    tags: ['질문·답 형식'],
    art: (
      <>
        <circle cx="30" cy="30" r="16" fill="#dfe3ea" />
        <rect x="56" y="18" width="80" height="7" rx="2" fill="#121417" />
        <rect x="56" y="31" width="54" height="4" rx="2" fill="#9aa0aa" />
        <rect x="14" y="58" width="6" height="12" rx="1" fill="#1d2847" />
        <rect x="26" y="60" width="96" height="6" rx="2" fill="#121417" />
        {[76, 85].map((y) => <rect key={y} x="26" y={y} width="140" height="3.5" rx="1.75" fill="#c9ced6" />)}
        <rect x="26" y="94" width="88" height="3.5" rx="1.75" fill="#c9ced6" />
      </>
    ),
  },
  column: {
    tags: ['필자 의견 표시'],
    art: (
      <>
        <path d="M18 34c0-10 6-16 14-18l2 5c-5 2-7 5-7 9h7v12H18zM42 34c0-10 6-16 14-18l2 5c-5 2-7 5-7 9h7v12H42z" fill="#b03621" />
        <rect x="74" y="18" width="92" height="7" rx="2" fill="#121417" />
        <rect x="74" y="31" width="70" height="7" rx="2" fill="#121417" />
        {[60, 69, 78, 87].map((y, i) => <rect key={y} x="14" y={y} width={i === 3 ? 96 : 152} height="3.5" rx="1.75" fill="#c9ced6" />)}
        <circle cx="152" cy="96" r="5" fill="#dfe3ea" />
        <rect x="118" y="94" width="26" height="3.5" rx="1.75" fill="#9aa0aa" />
      </>
    ),
  },
  contest: {
    tags: ['일정표', 'D-day'],
    art: (
      <>
        <rect x="14" y="14" width="34" height="16" rx="8" fill="#fbece9" />
        <text x="31" y="25.5" textAnchor="middle" fontSize="9" fontWeight="700" fill="#b03621" fontFamily="system-ui">D-7</text>
        <rect x="56" y="16" width="100" height="7" rx="2" fill="#121417" />
        <rect x="14" y="40" width="152" height="7" rx="2" fill="#121417" />
        {[58, 72, 86].map((y) => (
          <g key={y}>
            <rect x="14" y={y} width="152" height="11" rx="2" fill={y === 58 ? '#e9ecf4' : '#f2f4f7'} />
            <rect x="20" y={y + 4} width="26" height="3.5" rx="1.75" fill="#9aa0aa" />
            <rect x="58" y={y + 4} width={y === 58 ? 70 : 54} height="3.5" rx="1.75" fill={y === 58 ? '#1d2847' : '#c9ced6'} />
          </g>
        ))}
      </>
    ),
  },
  exhibition: {
    tags: ['일정표', '기간·장소 표'],
    art: (
      <>
        <rect x="14" y="12" width="46" height="66" rx="2" fill="#f2f4f7" stroke="#dfe3ea" />
        <path d="M24 52c8-14 18-18 26-8" fill="none" stroke="#121417" strokeWidth="5" strokeLinecap="round" />
        <rect x="22" y="22" width="30" height="4" rx="2" fill="#1d2847" />
        <rect x="70" y="16" width="96" height="7" rx="2" fill="#121417" />
        <rect x="70" y="29" width="70" height="7" rx="2" fill="#121417" />
        {[46, 58, 70].map((y) => (
          <g key={y}>
            <rect x="70" y={y} width="22" height="3.5" rx="1.75" fill="#9aa0aa" />
            <rect x="98" y={y} width="62" height="3.5" rx="1.75" fill="#c9ced6" />
          </g>
        ))}
        {[88, 97].map((y, i) => <rect key={y} x="14" y={y} width={i ? 100 : 152} height="3.5" rx="1.75" fill="#c9ced6" />)}
      </>
    ),
  },
  artwork: {
    tags: ['작품 크게', '석문'],
    art: (
      <>
        <rect x="40" y="8" width="40" height="92" rx="1" fill="#fff" stroke="#dfe3ea" />
        <path d="M60 20c-4 10 6 14 0 24s5 16 0 26" fill="none" stroke="#121417" strokeWidth="6" strokeLinecap="round" />
        <rect x="70" y="84" width="6" height="6" fill="#b03621" />
        <text x="104" y="34" fontSize="22" fill="#121417" fontFamily="'Song Myung', serif">물</text>
        <text x="104" y="60" fontSize="22" fill="#121417" fontFamily="'Song Myung', serif">결</text>
        <rect x="136" y="18" width="30" height="3.5" rx="1.75" fill="#9aa0aa" />
        <rect x="136" y="27" width="24" height="3.5" rx="1.75" fill="#c9ced6" />
        <rect x="136" y="36" width="28" height="3.5" rx="1.75" fill="#c9ced6" />
      </>
    ),
  },
}

export default async function NewArticle({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <div className="max-w-[80rem]">
      <AdminTitle title="새 기사 쓰기" description="어떤 기사를 쓸지 고르세요. 실릴 메뉴와 형식이 정해진 작성 화면이 바로 열립니다." />
      {/* 주소에 실린 글을 그대로 보이지 않는다: 정해진 문구만 */}
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error === 'forbidden' ? '로그인이 필요하거나 편집 권한이 없습니다. 다시 로그인하세요.' : '새 기사를 만들지 못했습니다. 잠시 뒤 다시 시도하세요.'}</Notice>
        </div>
      )}
      <form action={createArticle} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {PRESETS.map((p) => {
          const x = ART[p.type]!
          return (
            <PresetButton
              key={p.key}
              value={p.key}
              className="group card flex flex-col overflow-hidden text-left transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-indigo hover:shadow-[0_0_0_1px_var(--color-indigo),0_12px_28px_-12px_rgb(29_40_71/0.35)] focus-visible:border-indigo motion-reduce:hover:translate-y-0"
            >
              {/* 독자 화면에 실리는 모습 (장식 그림) */}
              <span aria-hidden="true" className="block border-b border-line bg-[#fafbfc] px-6 py-4 transition-colors group-hover:bg-indigo-tint/60">
                <svg viewBox="0 0 180 108" className="mx-auto block h-auto w-full max-w-[13rem]">
                  {x.art}
                </svg>
              </span>
              <span className="flex flex-1 flex-col px-5 pb-5 pt-4">
                <span className="text-[0.8571rem] font-semibold text-seal">{CAT_NAME[p.cat]} 메뉴</span>
                <span className="mt-0.5 flex items-center justify-between gap-3">
                  <span className="font-serif text-[1.375rem] font-bold tracking-tight">{p.label}</span>
                  <span className="chev text-indigo opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                </span>
                <span className="mt-1 text-[0.9286rem] leading-relaxed text-muted">{p.help}</span>
                <span className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  {x.tags.map((tag) => (
                    <span key={tag} className="badge badge-closed">{tag}</span>
                  ))}
                </span>
              </span>
            </PresetButton>
          )
        })}
      </form>
    </div>
  )
}

const CAT_NAME: Record<string, string> = { exhibitions: '전시·행사', contests: '공모전', artists: '작가 이야기', columns: '칼럼', education: '교육·학술' }
