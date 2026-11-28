import Link from 'next/link'
import { ARTICLE_TYPE_LABEL, SOURCE_TYPE_LABEL, type ArticleSummary, type Author, type Category, type PublicArticle } from '@/lib/content/schema'
import { collectFigureIds, sanitizeBody } from '@/lib/content/body'
import { contestStatus, dday } from '@/lib/contest'
import { formatDateTime, formatPlainDate } from '@/lib/dates'
import { absoluteUrl } from '@/lib/env'
import { ArticleBody } from './ArticleBody'
import { ZoomFigure } from './ZoomFigure'
import { ContestBadge, DDayCount, ShareButton } from './client-widgets'
import { Seal, Time } from './parts'

// 기사 상세 (공개 페이지와 관리자 미리보기 공용 = 미리보기는 실제 독자 화면).
// 가운데 760px 읽기 열: 분야 → 제목 → 부제 → 기자·입력/수정 → 요약 → 대표 사진 → 본문(도입 두 문단 뒤 ‘핵심 내용’)
// → 공모전 안내 → 사진 → 이해관계 → 출처 → 정정 → 공유 → 관련 기사 → 목록

type Props = {
  article: PublicArticle
  author: Author | null
  category: Category | null
  related: ArticleSummary[]
  categories: Category[]
}

export function ArticleView({ article: a, author, category, related }: Props) {
  const inline = new Set(collectFigureIds(sanitizeBody(a.body)))
  const extraPhotos = a.photos.filter((p) => p.id !== a.image?.id && !inline.has(p.id))
  const modified = new Date(a.modifiedAt).getTime() - new Date(a.publishedAt).getTime() > 60_000
  const typeLabel = ARTICLE_TYPE_LABEL[a.type]
  const tall = a.image && a.image.body.height > a.image.body.width

  const exhibition = a.type === 'exhibition'
  const keyPoints = a.keyPoints.length > 0 && (
    <section aria-labelledby="key-points" className="my-8 max-w-[42rem] border-y border-ink py-4">
      <h2 id="key-points" className="!mt-0 text-[0.9375rem] font-bold text-accent">핵심 내용</h2>
      <ul className="mt-2 space-y-1.5 text-[1.0625rem] font-medium leading-[1.65]">
        {a.keyPoints.map((k, i) => (
          <li key={i} className="flex gap-2.5 before:mt-[0.62em] before:size-[5px] before:shrink-0 before:bg-accent before:content-['']">{k}</li>
        ))}
      </ul>
    </section>
  )

  return (
    <article className="mx-auto max-w-[47.5rem] pt-8 md:pt-10 lg:pt-14" aria-labelledby="article-title">
      {a.isSample && (
        <p className="mb-6 bg-accent-tint px-4 py-3 font-semibold text-accent">이 기사는 화면 확인을 위한 개발용 샘플입니다. 실제 사실이 아닙니다.</p>
      )}
      <header>
        <p className="flex flex-wrap items-center gap-x-3 text-[0.9375rem] font-semibold">
          {category ? (
            <Link prefetch={false} href={`/category/${category.slug}`} className="inline-flex min-h-11 items-center text-accent hover:underline">
              {category.name}
            </Link>
          ) : null}
          {category?.name !== typeLabel && <span className="font-normal text-muted">{typeLabel}</span>}
        </p>
        <h1 id="article-title" className="display mt-1 text-[1.875rem] leading-[1.3] md:text-[2.25rem] lg:text-[2.5rem] lg:leading-[1.25]">
          {a.title}
        </h1>
        {(a.subtitle || a.summary) && <p className="mt-4 text-[1.0625rem] leading-[1.7] text-muted md:text-[1.1875rem]">{a.subtitle || a.summary}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line pt-4 text-[0.9375rem]">
          {author && (
            <span className="flex items-center gap-2.5">
              <Seal name={author.name} size="sm" />
              <span className="leading-tight">
                <Link prefetch={false} href={`/authors/${author.slug}`} rel="author" className="font-bold hover:underline">
                  {author.name}
                </Link>
                {author.title && author.title !== author.name && <span className="block text-[0.875rem] text-muted">{author.title}</span>}
              </span>
            </span>
          )}
          <span className="flex flex-wrap gap-x-3 text-[0.875rem] text-muted sm:ml-auto">
            <span>
              입력 <Time iso={a.publishedAt}>{formatDateTime(a.publishedAt)}</Time>
            </span>
            {modified && (
              <span>
                수정 <Time iso={a.modifiedAt}>{formatDateTime(a.modifiedAt)}</Time>
              </span>
            )}
          </span>
        </div>
        {a.type === 'column' && <p className="mt-3 text-[0.9375rem] text-muted">이 글은 필자의 의견이며 신문사의 공식 입장과 다를 수 있습니다.</p>}
      </header>


      {a.image && (
        <ZoomFigure image={a.image} priority sizes="(max-width: 48rem) 100vw, 56rem" maxHeight={tall ? 'max-h-[min(70svh,40rem)]' : 'max-h-[min(78svh,46rem)]'} />
      )}

      <div className="mt-8 border-t border-line pt-8">
        {/* 공모전 등: 도입 두 문단 뒤에 핵심 내용 → 안내 표 (마감 정보를 일찍).
            전시: 작품 감상을 끊지 않게 핵심 내용은 본문 앞, 관람 안내 표는 본문 뒤 */}
        {exhibition && keyPoints}
        <ArticleBody body={a.body} photos={a.photos} skipFigureIds={a.image ? [a.image.id] : []} inset={!exhibition && (keyPoints || a.event) ? <>{keyPoints}{a.event && <EventTable article={a} />}</> : undefined} />
        {exhibition && a.event && <EventTable article={a} />}
      </div>

      {extraPhotos.length > 0 && (
        <section aria-labelledby="photos" className="mt-10">
          <h2 id="photos" className="border-t border-line pt-4 text-[1.25rem] font-bold">사진</h2>
          {extraPhotos.map((p) => (
            <ZoomFigure key={p.id} image={p} />
          ))}
        </section>
      )}

      {/* 기사 끝: 이해관계·출처·정정 (작은 글씨, 가는 괘선) → 기자 → 공유·목록 */}
      <footer className="mt-12 space-y-5 border-t border-line pt-6 text-[0.9375rem] leading-[1.7]">
        {a.conflictOfInterest && (
          <p className="rounded-md bg-mat px-4 py-3">
            <strong className="mr-1.5">이해관계 표시</strong>
            {a.conflictOfInterest}
          </p>
        )}
        {a.sources.length > 0 && (
          <section aria-labelledby="sources" className="grid gap-x-6 sm:grid-cols-[5rem_minmax(0,1fr)]">
            <h2 id="sources" className="font-bold">출처</h2>
            <ul className="space-y-0.5">
              {a.sources.map((s, i) => (
                <li key={i}>
                  <span className="text-muted">{SOURCE_TYPE_LABEL[s.type]}</span>{' '}
                  {s.url ? <a href={s.url} className="link" rel="noopener noreferrer">{s.name}</a> : s.name}
                </li>
              ))}
            </ul>
          </section>
        )}
        {a.corrections.length > 0 && (
          <section aria-labelledby="corrections" className="grid gap-x-6 border-t border-line pt-5 sm:grid-cols-[5rem_minmax(0,1fr)]">
            <h2 id="corrections" className="font-bold text-accent">정정</h2>
            <ul className="space-y-2">
              {a.corrections.map((c, i) => (
                <li key={i}>
                  <p>
                    <time dateTime={c.date} className="font-semibold">{formatPlainDate(c.date)}</time>
                    {c.reason && <span className="ml-2 text-muted">{c.reason}</span>}
                  </p>
                  <p className="mt-0.5">{c.content}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </footer>

      {author && (
        <section aria-labelledby="byline-card" className="mt-8 flex gap-4 border-t-2 border-b border-t-ink border-b-line py-5">
          <Seal name={author.name} size="md" />
          <div className="min-w-0">
            <h2 id="byline-card" className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-serif text-[1.25rem] font-bold">{author.name}</span>
              {author.title && author.title !== author.name && <span className="text-[0.875rem] text-muted">{author.title}</span>}
            </h2>
            {author.bio && <p className="mt-1.5 line-clamp-3 text-[0.9375rem] leading-[1.7] text-muted">{author.bio}</p>}
            <Link prefetch={false} href={`/authors/${author.slug}`} className="more mt-1 min-h-10 text-ink">
              {author.name}의 다른 기사
            </Link>
          </div>
        </section>
      )}

      <div className="no-print mt-6 flex flex-wrap items-center justify-between gap-3">
        <ShareButton url={absoluteUrl(`/articles/${a.slug}`)} title={a.title} />
        <Link prefetch={false} href={category ? `/category/${category.slug}` : '/articles'} className="btn btn-sm">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
          {category ? `${category.name} 목록` : '전체 기사 목록'}
        </Link>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="mt-14 mb-4">
          <h2 id="related" className="sec-title block border-t border-ink pt-3.5">관련 기사</h2>
          <ul className="rule-list mt-1">
            {related.map((r) => (
              <li key={r.id} className="row-link flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
                <Link prefetch={false} href={`/articles/${r.slug}`} className="headline stretch serif text-[1.125rem] leading-normal">
                  {r.title}
                </Link>
                <span className="flex-none text-[1rem] text-muted"><Time iso={r.publishedAt} /></span>
              </li>
            ))}
          </ul>
        </section>
      )}

    </article>
  )
}

function EventTable({ article: a }: { article: PublicArticle }) {
  const e = a.event!
  const isContest = a.type === 'contest'
  // 필수 항목은 값이 없어도 자리를 지키고 ‘미발표’로 적는다
  const rows: [string, React.ReactNode][] = [
    [isContest ? '공모전명' : '행사명', e.name || '미발표'],
    ['주최', e.organizer || '미발표'],
    // 휴대전화에서는 끝 날짜를 다음 줄에 (날짜 중간에서 끊기지 않게). 글자를 아주 키우면 그 안에서도 줄바꿈
    [isContest ? '접수 기간' : '기간', e.startDate || e.endDate ? <>{e.startDate ? formatPlainDate(e.startDate) : '미발표'} ~ <span className="block sm:inline">{e.endDate ? formatPlainDate(e.endDate) : '미발표'}</span></> : '미발표'],
    [isContest ? '마감 안내' : '일정 안내', e.deadlineText],
    [isContest ? '제출 방법·장소' : '장소', e.venue],
    [isContest ? '응모 대상' : '관람 대상', e.target || '미발표'],
    ['문의', e.contact],
    ['원문 공고', e.officialUrl ? <a href={e.officialUrl} className="link break-all" rel="noopener noreferrer">{e.officialUrl}</a> : '미발표'],
    ['확인일', e.checkedAt ? `${formatPlainDate(e.checkedAt)} 기준` : ''],
  ]
  return (
    <section aria-labelledby="event-info" className="my-10">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-ink pb-3">
        <h2 id="event-info" className="sec-title">{isContest ? '공모전 안내' : '행사 안내'}</h2>
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <ContestBadge start={e.startDate} end={e.endDate} type={a.type} initial={contestStatus(e.startDate, e.endDate)} />
          {(e.startDate || e.endDate) && <DDayCount start={e.startDate} end={e.endDate} type={a.type} initial={dday(e.startDate, e.endDate, a.type)} />}
        </div>
      </div>
      <table className="w-full table-fixed border-collapse text-[1.0625rem]">
        <tbody>
          {rows
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <tr key={k} className="border-b border-line">
                <th scope="row" className="w-[5.25rem] min-w-0 bg-stone p-3 text-left align-top font-bold md:w-[9.125rem]">{k}</th>
                <td className="min-w-0 p-3 align-top text-[1.125rem] leading-[1.625rem]">{v}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <p className="mt-3 text-[1rem] text-muted">이 신문은 접수를 대행하지 않습니다. 정확한 내용은 주최 기관의 원문 공고를 확인하세요.</p>
    </section>
  )
}
