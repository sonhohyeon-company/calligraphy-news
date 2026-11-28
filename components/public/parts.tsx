import Link from 'next/link'
import { ARTICLE_TYPE_LABEL, type ArticleSummary, type Category, type PublicImage } from '@/lib/content/schema'
import { formatShortDate, toKstIso } from '@/lib/dates'
import { serializeJsonLd } from '@/lib/seo/structured-data'
import { isArtwork } from './Artwork'

export function JsonLd({ data }: { data: unknown }) {
  // serializeJsonLd 가 <, >, & 를 이스케이프하므로 script 탈출이 불가능하다
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />
}

export function Time({ iso, children }: { iso: string; children?: React.ReactNode }) {
  return <time dateTime={toKstIso(iso)}>{children ?? formatShortDate(iso)}</time>
}

/** 분야명(인주색). 분야와 기사 유형이 다를 때만 유형을 덧붙인다 */
export function Kicker({ category, type, plain = false }: { category?: Category | null; type: ArticleSummary['type']; plain?: boolean }) {
  const typeLabel = ARTICLE_TYPE_LABEL[type]
  return (
    <span className="text-[0.875rem] font-semibold text-accent">
      {category?.name ?? typeLabel}
      {category && !plain && category.name !== typeLabel && <span className="ml-2 font-normal text-muted">{typeLabel}</span>}
    </span>
  )
}

/** 사진 틀: 원본 비율 그대로, 틀보다 길면 매트색 여백 (작품을 자르지 않는다) */
export function PhotoBox({ image, ratio, size = 'thumb', className = '', priority = false, alt = '', sizes = '(max-width: 60rem) 100vw, 50rem' }: { image: PublicImage; ratio: string; size?: 'thumb' | 'body'; className?: string; priority?: boolean; /** 목록 사진은 제목 링크와 겹치므로 기본 빈 값 */ alt?: string; sizes?: string }) {
  const v = size === 'thumb' ? image.thumb : image.body
  return (
    // 비율은 CSS 변수로: 화면 폭별로 lg:aspect-[…] 같은 클래스가 덮어쓸 수 있다
    <span className={`mat flex aspect-(--photo-ratio) items-center justify-center overflow-hidden ${className}`} style={{ '--photo-ratio': ratio } as React.CSSProperties}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 사전 압축된 정적 파생 이미지 (런타임 변환 없음) */}
      <img
        src={v.src}
        srcSet={size === 'body' ? `${image.thumb.src} ${image.thumb.width}w, ${image.body.src} ${image.body.width}w` : undefined}
        sizes={size === 'body' ? sizes : undefined}
        width={v.width}
        height={v.height}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        fetchPriority={priority ? 'high' : undefined}
        decoding="async"
        className="h-full w-full object-contain"
      />
    </span>
  )
}

/** 기사 사진 틀: 현장 사진은 틀에 꽉 채우고, 작품은 자르지 않고 매트 위에 온전히 */
export function Thumb({ className = '', ...props }: React.ComponentProps<typeof PhotoBox>) {
  const { image, size = 'thumb' } = props
  // 작품이거나 세로로 긴 사진(세로 글씨 수상작 등)은 가로 틀에서 잘리면 글씨가 끊기므로 매트 위에 온전히 보인다
  const v = size === 'thumb' ? image.thumb : image.body
  const keepWhole = isArtwork(image) || v.height > v.width
  return <PhotoBox {...props} className={keepWhole ? className : `${className} [&_img]:object-cover`} />
}

/** 목록 한 줄: 사진(있으면) · 분야 · 제목 · 요약 · 날짜. 줄 전체를 누를 수 있다 */
export function ArticleRow({ a, category, showSummary = true, headingLevel = 3 }: { a: ArticleSummary; category?: Category | null; showSummary?: boolean; headingLevel?: 2 | 3 }) {
  const H = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <article className={`row-link grid gap-x-4 py-5 lg:gap-x-6 ${a.thumb ? 'grid-cols-[minmax(0,1fr)_6.5rem] md:grid-cols-[minmax(0,1fr)_10rem] lg:grid-cols-[minmax(0,1fr)_12rem]' : 'grid-cols-1'}`}>
      <div className="min-w-0">
        <p className="flex flex-wrap gap-x-2 text-[0.875rem]">
          <span className="font-semibold text-accent">{category?.name ?? ARTICLE_TYPE_LABEL[a.type]}</span>
          <span className="text-muted"><Time iso={a.publishedAt} /></span>
        </p>
        <H className="serif mt-1 text-[1.25rem] leading-[1.45] lg:text-[1.375rem]">
          <Link prefetch={false} href={`/articles/${a.slug}`} className="headline stretch">
            {a.title}
          </Link>
        </H>
        {showSummary && a.summary && <p className="mt-1.5 text-[1rem] leading-[1.7] text-muted">{a.summary.split(/(?<=[.!?])\s+/)[0]}</p>}
      </div>
      {a.thumb && <Thumb image={a.thumb} ratio="3 / 2" className="self-start" />}
    </article>
  )
}

export function Pagination({ page, totalPages, basePath }: { page: number; totalPages: number; basePath: string }) {
  if (totalPages <= 1) return null
  const href = (p: number) => (p === 1 ? basePath : `${basePath}/page/${p}`)
  return (
    <nav aria-label="페이지 이동" className="mt-8 flex flex-wrap items-center justify-center gap-2">
      {page > 1 && (
        <Link prefetch={false} href={href(page - 1)} className="btn btn-sm" rel="prev">이전</Link>
      )}
      {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) =>
        p === page ? (
          <span key={p} aria-current="page" className="btn btn-sm border-ink bg-ink text-white">{p}</span>
        ) : (
          <Link prefetch={false} key={p} href={href(p)} className="btn btn-sm" aria-label={`${p}쪽`}>{p}</Link>
        ),
      )}
      {page < totalPages && (
        <Link prefetch={false} href={href(page + 1)} className="btn btn-sm" rel="next">다음</Link>
      )}
    </nav>
  )
}

/** 쪽 머리: 큰 제목 + 설명 */
/** 화면 머리 (분야·전체기사·검색·일정·기자·안내 문서 공용): 명조 제목 + 오른쪽 정보 + 3px 먹선 */
export function PageTitle({ title, description, meta, lead }: { title: string; description?: string; meta?: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <header className="mb-2 border-b-[3px] border-ink pb-4 pt-8 lg:pt-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          {lead}
          <div className="min-w-0">
            <h1 className="display text-[2rem] leading-[1.2] md:text-[2.5rem]">{title}</h1>
            {description && <p className="mt-1.5 max-w-[40rem] text-[1rem] leading-[1.65] text-muted">{description}</p>}
          </div>
        </div>
        {meta && <div className="flex flex-wrap items-center gap-3">{meta}</div>}
      </div>
    </header>
  )
}

/** 기자 인장: 성(姓) 한 글자를 붉은 낙관처럼. 바이라인·기자 소개에 쓰는 이 신문의 표식 (글자 하나에 붓 글꼴을 받지 않도록 제목 명조) */
export function Seal({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  const cls = { sm: 'size-8 text-[1.0625rem] border-[1.5px]', md: 'size-12 text-[1.5rem] border-2', lg: 'size-16 text-[2rem] border-2' }[size]
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-[5px] border-accent font-serif font-bold leading-none text-accent ${cls}`}>
      {name.trim().slice(0, 1)}
    </span>
  )
}

/** 운영 설정의 안내 문서(평문) 렌더: '## ' 소제목, '- ' 목록, 빈 줄 문단 */
export function PlainDoc({ text }: { text: string }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  return (
    <div className="prose-ko">
      {blocks.flatMap((b, i) => {
        const lines = b.split('\n')
        const out: React.ReactNode[] = []
        let list: string[] = []
        const flush = () => {
          if (list.length) out.push(<ul key={`${i}-ul-${out.length}`}>{list.map((l, j) => <li key={j}>{l}</li>)}</ul>)
          list = []
        }
        let para: string[] = []
        const flushPara = () => {
          if (para.length) out.push(<p key={`${i}-p-${out.length}`}>{para.join(' ')}</p>)
          para = []
        }
        for (const line of lines) {
          if (line.startsWith('## ')) {
            flushPara()
            flush()
            out.push(<h2 key={`${i}-h-${out.length}`}>{line.slice(3)}</h2>)
          } else if (line.startsWith('- ')) {
            flushPara()
            list.push(line.slice(2))
          } else {
            flush()
            para.push(line)
          }
        }
        flushPara()
        flush()
        return out
      })}
    </div>
  )
}
