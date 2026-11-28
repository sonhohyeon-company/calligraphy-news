import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { WithRail } from '@/components/public/Rail'
import { ArticleRow, JsonLd, PageTitle, Seal } from '@/components/public/parts'
import { getAuthor, getAuthors, getCategories, getSite, getSummaries } from '@/lib/content/load'
import { absoluteUrl } from '@/lib/env'
import { pageMetadata } from '@/lib/seo/metadata'
import { truncateText } from '@/lib/content/body'
import { personLd } from '@/lib/seo/structured-data'

export const dynamicParams = false
export function generateStaticParams() {
  return getAuthors().map((a) => ({ slug: a.slug }))
}

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = getAuthor((await params).slug)
  if (!a) return {}
  return pageMetadata(getSite(), { title: `${a.name} ${a.title}`.trim(), description: a.bio ? truncateText(a.bio, 150) : `${getSite().name} ${a.name}${a.title ? ` ${a.title}` : ''}가 쓴 기사를 최신순으로 모았습니다.`, path: `/authors/${a.slug}` })
}

export default async function AuthorPage({ params }: Props) {
  const author = getAuthor((await params).slug)
  if (!author) notFound()
  const articles = getSummaries().filter((a) => a.authorSlug === author.slug)
  const catBySlug = new Map(getCategories().map((c) => [c.slug, c]))
  return (
    <WithRail>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ProfilePage',
          url: absoluteUrl(`/authors/${author.slug}`),
          mainEntity: personLd(author),
        }}
      />
      <PageTitle title={author.name} description={author.title} lead={<Seal name={author.name} size="lg" />} />
      {author.bio && <p className="mt-5 max-w-[42rem] whitespace-pre-line text-[1.0625rem] leading-[1.8]">{author.bio}</p>}
      {author.links.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
          {author.links.map((l) => (
            <li key={l.url}><a href={l.url} className="more text-ink" rel="noopener noreferrer me">{l.label}</a></li>
          ))}
        </ul>
      )}
      <section className="mt-10" aria-labelledby="author-articles">
        <h2 id="author-articles" className="sec-head sec-title">쓴 기사 <span className="ml-1 font-sans text-[1rem] font-semibold text-muted">{articles.length}건</span></h2>
        <div className="rule-list">
        {articles.map((a) => <ArticleRow key={a.id} a={a} category={catBySlug.get(a.categorySlug)} />)}
        </div>
      </section>
    </WithRail>
  )
}
