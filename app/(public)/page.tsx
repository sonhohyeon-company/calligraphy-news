import type { Metadata } from 'next'
import Link from 'next/link'
// 붓 글꼴(Song Myung)은 1면 ‘이 주의 작품’ 석문에만 쓴다: 이 화면에서만 불러온다
import '@fontsource/song-myung/400.css'
import { featuredArticle, getArticles, getAuthors, getCategories, getSite, getSummaries } from '@/lib/content/load'
import { scheduleEntries } from '@/lib/contest'
import { homeLd } from '@/lib/seo/structured-data'
import { pageMetadata } from '@/lib/seo/metadata'
import { ScheduleBoard } from '@/components/public/ScheduleBoard'
import { WhenLabel } from '@/components/public/client-widgets'
import { isArtwork } from '@/components/public/Artwork'
import { JsonLd, Kicker, Thumb, Time } from '@/components/public/parts'
import { ARTICLE_TYPE_LABEL } from '@/lib/content/schema'

export function generateMetadata(): Metadata {
  const site = getSite()
  return { ...pageMetadata(site, { title: site.name, path: '/' }), title: { absolute: `${site.name} | ${site.motto}` } }
}

function SecHead({ id, title, more, className = '' }: { id: string; title: string; more?: { href: string; label: string }; className?: string }) {
  return (
    <div className={`sec-head ${className}`}>
      <h2 id={id} className="sec-title">
        {title}
      </h2>
      {more && (
        <Link prefetch={false} href={more.href} className="more" aria-label={more.label}>
          전체 보기
        </Link>
      )}
    </div>
  )
}

/** 첫 문장만 (홈은 한 문장 설명) */
const firstSentence = (t: string) => t.split(/(?<=[.!?])\s+/)[0]!


// 홈 1면 (디자인 v9, 신문식) — 위: 주요 뉴스 | 머리기사 | 이 주의 작품 (단 사이 괘선)
// → 공모전·전시 일정 띠 → 작품 갤러리(먹색 띠, 캘리그라피가 주인공) → 분야별 1면(분야마다 사진 기사 + 제목)
export default function HomePage() {
  const site = getSite()
  const categories = getCategories()
  const catBySlug = new Map(categories.map((c) => [c.slug, c]))
  const articles = getArticles()
  const summaries = getSummaries()
  const featured = featuredArticle()
  const shown = new Set<string>(featured ? [featured.id] : [])
  const take = <T extends { id: string }>(list: T[], n: number) => {
    const out = list.filter((a) => !shown.has(a.id)).slice(0, n)
    out.forEach((a) => shown.add(a.id))
    return out
  }

  // 이 주의 작품: 편집국 ‘신문 첫 화면 꾸미기’에서 고른 작품 → 없으면 석문이 있는 최신 작품 사진
  const workArticle =
    articles.find((a) => a.id === site.featuredWorkId && a.id !== featured?.id && a.image && isArtwork(a.image)) ??
    articles.find((a) => a.id !== featured?.id && a.image && a.image.transcription)
  if (workArticle) shown.add(workArticle.id)
  const related = featured ? take(summaries.filter((a) => a.categorySlug === featured.categorySlug), 2) : []
  const top = take(summaries, 5)
  // 1면 오른쪽 아래: 칼럼 (이 주의 작품 아래 빈 자리를 채우고, 신문의 ‘의견’ 자리를 만든다)
  const opinion = take(summaries.filter((a) => a.categorySlug === 'columns'), 2)
  const authorName = new Map(getAuthors().map((x) => [x.slug, x.name] as const))
  // 날짜가 있고 끝나지 않은 일정. 4개만 보이고, 빌드 뒤 끝난 일정은 브라우저에서 빼고 다음 일정으로 채운다
  const schedule = scheduleEntries(articles, { upcoming: true })
  // 작품 갤러리: 작품 사진이 실린 기사 (이 주의 작품 제외)
  const gallery = articles.filter((a) => a.id !== workArticle?.id && a.image && isArtwork(a.image)).slice(0, 4)
  // 분야별 칸은 분야 안내가 목적이라 위에 나온 기사도 다시 보여 준다 (머리기사·이 주의 작품만 뺌)
  const sections = categories
    .map((c) => ({ c, list: summaries.filter((a) => a.categorySlug === c.slug && a.id !== featured?.id && a.id !== workArticle?.id).slice(0, 3) }))
    .filter((x) => x.list.length > 0)
  const lead = featured?.image
  const work = workArticle?.image
  const workText = work?.transcription.trim() ?? ''
  const shortText = Boolean(workText) && workText.length <= 4 && !workText.includes('\n')
  const wide = Boolean(work && work.body.width > work.body.height * 1.2)
  // 1면 윗단 칸: 빈 칸(주요 뉴스·오른쪽 칸)은 빼고 짠다 (머리기사가 좁은 칸에 들어가지 않게)
  const hasTop = top.length > 0
  const hasSide = Boolean(workArticle && work) || opinion.length > 0
  const tracks = hasTop ? (hasSide ? 'lg:grid-cols-[17rem_minmax(0,1fr)_19rem]' : 'lg:grid-cols-[17rem_minmax(0,1fr)]') : hasSide ? 'lg:grid-cols-[minmax(0,1fr)_19rem]' : ''
  // 머리기사 사진 너비(px, sizes 용): 80rem(1200px) 지면에서 옆 칸(17rem·19rem)과 간격(3rem)을 뺀 값. 휴대전화는 화면 너비
  const leadSizes = `(min-width: 1024px) ${1200 - (hasTop ? 300 : 0) - (hasSide ? 330 : 0)}px, calc(100vw - 38px)`

  return (
    <>
      <JsonLd data={homeLd(site)} />
      <h1 className="sr-only">{site.name} 첫 화면</h1>

      {/* 1. 1면 윗단: 주요 뉴스 | 머리기사 | 이 주의 작품. 문서 순서는 머리기사가 먼저(휴대전화·읽기 프로그램), PC 에서는 가운데 칸 */}
      <div className={`col-rules grid gap-10 pt-6 ${tracks} lg:gap-x-12 lg:gap-y-6 lg:pt-8`}>
        {/* 머리기사 */}
        <section aria-labelledby="lead-title" className={hasTop ? 'col-rule lg:col-start-2 lg:row-start-1' : 'lg:col-start-1 lg:row-start-1'}>
          {featured ? (
            <article className="row-link">
              {lead && <Thumb image={lead} ratio="3 / 2" size="body" priority alt={lead.alt} sizes={leadSizes} className="w-full" />}
              <div className="mt-4">
                <Kicker category={catBySlug.get(featured.categorySlug)} type={featured.type} plain />
                <h2 id="lead-title" className="display mt-1.5 text-[1.875rem] leading-[1.28] md:text-[2.25rem] lg:text-[2.5rem] lg:leading-[1.25]">
                  <Link prefetch={false} href={`/articles/${featured.slug}`} className="headline stretch">
                    {featured.title}
                  </Link>
                </h2>
                {(featured.subtitle || featured.summary) && <p className="mt-3 text-[1.0625rem] leading-[1.75] text-muted">{featured.subtitle || firstSentence(featured.summary)}</p>}
              </div>
            </article>
          ) : (
            <div>
              <p id="lead-title" className="display text-[2.25rem] leading-[1.3]">아직 발행된 기사가 없습니다.</p>
              <p className="mt-3 text-[1.0625rem] text-muted">{site.name}은 창간을 준비하고 있습니다. 첫 기사가 발행되면 이곳에 실립니다.</p>
            </div>
          )}
          {related.length > 0 && (
            <ul className="mt-4 border-t border-line">
              {related.map((a) => (
                <li key={a.id} className="row-link flex gap-2 border-b border-line py-2.5 before:mt-[0.7em] before:size-1.5 before:shrink-0 before:bg-accent before:content-['']">
                  <h3 className="serif text-[1.0625rem] leading-[1.5]">
                    <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">
                      {a.title}
                    </Link>
                  </h3>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 주요 뉴스 */}
        {hasTop && (
          <section aria-labelledby="top-title" className="lg:col-start-1 lg:row-start-1">
            <SecHead id="top-title" title="주요 뉴스" more={{ href: '/articles', label: '전체기사 보기' }} />
            <ol>
              {top.map((a, i) => (
                <li key={a.id} className="row-link border-b border-line py-3.5 first:pt-1">
                  <p className="flex items-center gap-2 text-[0.8125rem]">
                    <span className="font-semibold text-accent">{catBySlug.get(a.categorySlug)?.name ?? ARTICLE_TYPE_LABEL[a.type]}</span>
                    <Time iso={a.publishedAt}>
                      <span className="text-muted tabular-nums"><WhenLabel iso={a.publishedAt} /></span>
                    </Time>
                  </p>
                  <h3 className={`serif mt-1 leading-[1.5] ${i === 0 ? 'text-[1.1875rem]' : 'text-[1.0625rem]'}`}>
                    <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">
                      {a.title}
                    </Link>
                  </h3>
                  {i === 0 && a.summary && <p className="mt-1.5 text-[0.9375rem] leading-[1.65] text-muted">{firstSentence(a.summary)}</p>}
                </li>
              ))}
            </ol>
          </section>
        )}

        {hasSide && (
        <div className="col-rule space-y-10 lg:row-start-1">
        {/* 이 주의 작품: 작품 전체 + 붓 글꼴 석문 */}
        {workArticle && work && (
          <section aria-labelledby="work-title" className="row-link">
            <SecHead id="work-title" title="이 주의 작품" />
            {/* 세로 작품은 옆에 세로 석문, 가로 작품은 작품을 칸 너비로 크게 + 아래 석문 */}
            <div className={`flex items-center justify-center bg-mat px-4 py-6 ${wide ? 'flex-col gap-4' : 'gap-5'}`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 사전 압축된 정적 파생 이미지 */}
              <img
                src={work.body.src}
                srcSet={`${work.thumb.src} ${work.thumb.width}w, ${work.body.src} ${work.body.width}w`}
                sizes="(max-width: 64rem) 90vw, 20rem"
                width={work.body.width}
                height={work.body.height}
                alt={work.alt}
                fetchPriority="low"
                decoding="async"
                className={`h-auto w-auto bg-white p-2 shadow-[0_0_0_1px_var(--color-line)] ${wide ? 'max-h-[15rem] max-w-full' : `max-h-[21rem] ${shortText ? 'max-w-[62%]' : 'max-w-full'}`}`}
              />
              {shortText && (
                <p className={`font-brush leading-none ${wide ? 'text-[2.5rem] tracking-[0.15em]' : 'text-[3.5rem] tracking-[0.1em] [writing-mode:vertical-rl]'}`}>
                  <span className="sr-only">석문: </span>
                  {workText}
                </p>
              )}
            </div>
            {workText && !shortText && <p className="font-brush mt-3 whitespace-pre-line text-[1.375rem] leading-[1.6]">{workText}</p>}
            <dl className="mt-3 grid grid-cols-[3.25rem_minmax(0,1fr)] gap-y-0.5 text-[0.9375rem]">
              {[['작품명', work.artworkTitle], ['작가', work.artist], ['서체', work.scriptStyle]].filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <h3 className="serif mt-3 border-t border-line pt-3 text-[1rem] leading-[1.5]">
              <Link prefetch={false} href={`/articles/${workArticle.slug}`} className="headline stretch">
                {workArticle.title}
              </Link>
            </h3>
          </section>
        )}
        {opinion.length > 0 && (
          <section aria-label="1면 칼럼">
            <SecHead id="opinion-title" title="칼럼" more={{ href: '/category/columns', label: '칼럼 전체 보기' }} />
            <ul className="rule-list">
              {opinion.map((a) => (
                <li key={a.id} className="row-link py-3 first:pt-1">
                  <h3 className="serif text-[1.0625rem] leading-[1.5]">
                    <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">
                      {a.title}
                    </Link>
                  </h3>
                  <p className="mt-1 text-[0.875rem] text-muted">{authorName.get(a.authorSlug) ?? ''}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
        </div>
        )}
      </div>

      {/* 2. 공모전·전시 일정 띠 */}
      {schedule.length > 0 && (
        <section aria-labelledby="schedule-title" className="mt-12 lg:mt-14">
          <SecHead id="schedule-title" title="공모전·전시 일정" more={{ href: '/contests', label: '공모전·전시 일정 전체 보기' }} />
          <ScheduleBoard entries={schedule} limit={4} strip />
        </section>
      )}

      {/* 3. 작품 갤러리: 먹색 띠에 작품들을 흰 매트로 (캘리그라피가 주인공인 줄) */}
      {gallery.length > 0 && (
        <section aria-labelledby="gallery-title" className="bleed mt-12 bg-dark py-10 text-white lg:mt-14 lg:py-12">
          <div className="wrap">
            <div className="sec-head border-white/80">
              <h2 id="gallery-title" className="sec-title">작품 갤러리</h2>
              <span className="text-[0.875rem] text-on-dark-muted">기사에 실린 작품</span>
            </div>
            <ul className="-mx-5 flex snap-x gap-5 overflow-x-auto scroll-px-5 px-5 pb-2 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 lg:gap-6">
              {gallery.map((a) => (
                <li key={a.id} className="row-link w-[62%] shrink-0 snap-start md:w-auto">
                  <div className="flex aspect-[4/5] items-center justify-center bg-[#26292e] p-5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 사전 압축된 정적 파생 이미지 */}
                    <img src={a.image!.thumb.src} width={a.image!.thumb.width} height={a.image!.thumb.height} alt={a.image!.alt} loading="lazy" decoding="async" className="max-h-full w-auto max-w-full bg-white object-contain p-1.5" />
                  </div>
                  <p className="display mt-3 text-[1.125rem] leading-snug">{a.image!.artworkTitle || a.image!.transcription.split('\n')[0]}</p>
                  <h3 className="mt-1 text-[0.875rem] leading-[1.5] text-on-dark-muted">
                    <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">
                      {a.image!.artist ? `${a.image!.artist} · ` : ''}
                      {a.title}
                    </Link>
                  </h3>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* 4. 분야별 1면: 분야마다 사진 기사 하나 + 제목 둘 (단 사이 괘선) */}
      {sections.length > 0 && (
        <div className="col-rules col-rules-5 mt-12 grid gap-10 md:grid-cols-2 lg:mt-14 lg:grid-cols-5 lg:gap-x-12 lg:gap-y-6">
          {sections.map(({ c, list }) => (
            <section key={c.slug} aria-labelledby={`sec-${c.slug}`}>
              <SecHead id={`sec-${c.slug}`} title={c.name} more={{ href: `/category/${c.slug}`, label: `${c.name} 전체 보기` }} />
              <ul>
                {list.map((a, i) => (
                  <li key={a.id} className={`row-link ${i === 0 ? 'pb-3' : 'border-t border-line py-2.5'}`}>
                    {i === 0 && a.thumb && <Thumb image={a.thumb} ratio="3 / 2" className="mb-2.5 w-full" />}
                    <h3 className={`serif leading-[1.5] ${i === 0 ? 'text-[1.0625rem]' : 'text-[0.9688rem] font-medium'}`}>
                      <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">
                        {a.title}
                      </Link>
                    </h3>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
