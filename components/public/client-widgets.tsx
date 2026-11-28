'use client'

import { Fragment, useEffect, useState, useSyncExternalStore } from 'react'
import { dday, scheduleList, statusLabel, type ContestStatus, type DDay, type ScheduleEntry } from '@/lib/contest'
import { formatMonthDayTime, kstDateString, kstMonthDay } from '@/lib/dates'
import type { ArticleType } from '@/lib/content/schema'

// 독자 화면의 작은 상호작용만 담당한다. 기사 내용은 모두 서버(정적 HTML)에서 렌더링된다.
// 날짜에 따라 바뀌는 값(상태·남은 날)은 빌드 시 값을 먼저 보여주고 브라우저에서 오늘(한국 시간) 기준으로 다시 계산한다.

const DAY_MS = 86400000
const KST_MS = 9 * 3600000
/** 한국 날짜가 바뀌는 자정과 탭으로 돌아올 때 다시 계산하게 알린다 (탭을 열어 둔 채 날이 바뀌어도 날짜·D-day 가 맞게) */
export function subscribeDay(notify: () => void) {
  let timer: ReturnType<typeof setTimeout>
  const arm = () => {
    timer = setTimeout(() => {
      notify()
      arm()
    }, DAY_MS - ((Date.now() + KST_MS) % DAY_MS) + 1000)
  }
  arm()
  document.addEventListener('visibilitychange', notify)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', notify)
  }
}

/** 오늘(한국 날짜). 정적 HTML·첫 화면은 빌드한 날(initial), 그 뒤 브라우저의 오늘로 */
function useToday(initial: string) {
  return useSyncExternalStore(subscribeDay, () => kstDateString(), () => initial)
}

/**
 * 일정 목록 순서·추리기: 빌드 뒤 날이 지나도(사이트는 발행할 때만 다시 만든다) 오늘 기준 상태로 다시 정렬하고,
 * upcoming 이면 끝난 일정을 빼고 limit 개를 채운다. 줄(li)은 서버가 그린 것을 그대로 쓴다.
 */
export function ScheduleOrder({ day, items, upcoming = false, limit }: { day: string; items: { e: ScheduleEntry; node: React.ReactNode }[]; upcoming?: boolean; limit?: number }) {
  const today = useToday(day)
  const list = scheduleList(items.map((x) => x.e), today, { upcoming, limit })
  if (!list.length) return <li className="py-4 text-[1rem] text-muted">다가오는 일정이 없습니다.</li>
  const node = new Map(items.map((x) => [x.e.id, x.node]))
  return list.map(({ e }) => <Fragment key={e.id}>{node.get(e.id)}</Fragment>)
}

export function ContestBadge({ start, end, type, initial }: { start: string; end: string; type: ArticleType; initial: ContestStatus }) {
  const st = useSyncExternalStore(subscribeDay, () => dday(start, end, type, kstDateString()).status, () => initial)
  return (
    <span className="status" data-status={st}>
      {statusLabel(st, type)}
    </span>
  )
}

/** 남은 날: ‘D-7’(크게) + ‘12월 7일 마감’. 숫자가 없으면 ‘오늘 마감’·‘전시 중’ 같은 말만. 공모전 남은 날은 인주색 */
export function DDayCount({ start, end, type, initial, size = 'md' }: { start: string; end: string; type: ArticleType; initial: DDay; size?: 'md' | 'lg' }) {
  const d = useDDay(start, end, type, initial)
  const done = d.status === 'closed' || d.status === 'unknown'
  return (
    <span className="flex flex-col leading-tight">
      {d.count ? (
        <span className={`whitespace-nowrap font-serif font-semibold tabular-nums tracking-tight ${type === 'contest' ? 'text-accent' : 'text-ink'} ${size === 'lg' ? 'text-[2.75rem]' : 'text-[2rem]'}`}>{d.count}</span>
      ) : (
        <span className={`whitespace-nowrap font-bold ${done ? 'text-muted' : 'text-ink'} ${size === 'lg' ? 'text-[1.5rem]' : 'text-[1.1875rem]'}`}>{d.label.split(' · ')[0]}</span>
      )}
      {/* ‘전시 중 · 12월 13일까지’ 는 두 줄로: 큰 글씨 ‘전시 중’ + 작은 글씨 날짜 */}
      {(d.count || d.label.includes(' · ')) && <span className="mt-0.5 text-[0.9375rem] text-muted">{d.count ? d.label : d.label.split(' · ').slice(1).join(' · ')}</span>}
    </span>
  )
}

function useDDay(start: string, end: string, type: ArticleType, initial: DDay) {
  const key = useSyncExternalStore(subscribeDay, () => JSON.stringify(dday(start, end, type, kstDateString())), () => JSON.stringify(initial))
  return JSON.parse(key) as DDay
}

/** 일정 날짜 타일 [12월 / 07] + 그 날짜가 무엇인지(‘D-3 · 접수 시작’, ‘D-10 · 마감’, ‘D-15 · 개막’, ‘전시 중 · 종료일’). 부모 grid 의 두 칸을 쓴다 */
export function ScheduleTile({ start, end, type, initial }: { start: string; end: string; type: ArticleType; initial: DDay }) {
  const d = useDDay(start, end, type, initial)
  const opening = d.status === 'upcoming' || (type !== 'contest' && d.label === '오늘 개막')
  const ymd = opening ? start || end : end || start // lib/contest shownDate 와 같은 날짜 (목록 정렬 기준)
  const label = d.count
    ? `${d.count} · ${type !== 'contest' ? '개막' : opening ? '접수 시작' : '마감'}`
    : d.status === 'open' && type !== 'contest' && end && !opening ? '전시 중 · 종료일' : d.label
  // 남은 날(D-n)은 인주색 둥근 표, 전시 중은 회색 표, 끝난 일정은 글자만
  const done = d.status === 'closed' || d.status === 'unknown'
  const tone = done ? 'text-muted' : d.count ? 'rounded-full bg-accent-tint px-2.5 text-accent' : 'rounded-full bg-mat px-2.5 text-ink'
  return (
    <>
      <span className="row-span-2 flex flex-col justify-center leading-none">
        {ymd ? (
          <time dateTime={ymd}>
            <span className="block text-[0.8125rem] font-medium text-muted">{+ymd.slice(5, 7)}월</span>
            <span className="mt-1 block font-serif text-[2.25rem] font-medium tabular-nums tracking-tight">{ymd.slice(8, 10)}</span>
          </time>
        ) : (
          <span className="text-[0.9375rem] text-muted">미정</span>
        )}
      </span>
      <span className="self-end">
        <span className={`inline-block py-0.5 text-[0.8125rem] font-semibold leading-snug ${tone}`}>{label}</span>
      </span>
    </>
  )
}

/** 일정 목록 필터: JS가 없으면 전체 목록이 그대로 보인다. 날짜 미정 일정이 있으면 ‘일정 미정’ 단추도 */
export function ContestFilter({ targetId, undated = false }: { targetId: string; undated?: boolean }) {
  const [filter, setFilter] = useState<'all' | ContestStatus>('all')
  // 자정이 지나 상태(배지)가 바뀌면 고른 거르기를 다시 적용한다
  const today = useSyncExternalStore(subscribeDay, () => kstDateString(), () => '')
  useEffect(() => {
    const list = document.getElementById(targetId)
    if (!list) return
    list.querySelectorAll<HTMLElement>('[data-contest-item]').forEach((li) => {
      const st = li.querySelector('[data-status]')?.getAttribute('data-status')
      li.hidden = filter !== 'all' && st !== filter
    })
  }, [filter, targetId, today])
  const opts: { key: 'all' | ContestStatus; label: string }[] = [
    { key: 'all', label: '전체' },
    { key: 'open', label: '접수·전시 중' },
    { key: 'upcoming', label: '예정' },
    { key: 'closed', label: '종료' },
    ...(undated ? [{ key: 'unknown' as const, label: '일정 미정' }] : []),
  ]
  return (
    <div role="group" aria-label="일정 상태로 거르기" className="my-5 flex flex-wrap gap-2">
      {opts.map((o) => (
        <button key={o.key} type="button" aria-pressed={filter === o.key} onClick={() => setFilter(o.key)} className="btn btn-sm rounded-full aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function ShareButton({ url, title }: { url: string; title: string }) {
  const [message, setMessage] = useState('')
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setMessage('기사 주소를 복사했습니다.')
    } catch {
      setMessage(`주소를 직접 복사해 주세요: ${url}`)
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={share} className="btn btn-sm">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" /></svg>
        기사 공유하기
      </button>
      <p role="status" aria-live="polite" className="text-[0.875rem] text-muted">
        {message}
      </p>
    </div>
  )
}

/** 최신 기사 시각: 오늘(한국 시간) 기사는 ‘14:20’, 그 전은 ‘11.26’(읽기 프로그램에는 ‘11월 26일’) */
export function WhenLabel({ iso }: { iso: string }) {
  const [m, d] = kstMonthDay(iso)
  const day = `${m}.${d.padStart(2, '0')}`
  const t = useSyncExternalStore(subscribeDay, () => (kstDateString(iso) === kstDateString() ? formatMonthDayTime(iso).split(' ')[1]! : day), () => day)
  return t === day ? (
    <>
      <span aria-hidden="true">{day}</span>
      <span className="sr-only">{m}월 {d}일</span>
    </>
  ) : (
    t
  )
}
