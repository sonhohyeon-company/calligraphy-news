import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { WithRail } from '@/components/public/Rail'
import { PageTitle, PlainDoc } from '@/components/public/parts'
import { getSite } from '@/lib/content/load'
import type { Site } from '@/lib/content/schema'
import { fillPlaceholders } from '@/lib/content/site-defaults'
import { pageMetadata } from '@/lib/seo/metadata'
import { homeLd } from '@/lib/seo/structured-data'
import { JsonLd } from '@/components/public/parts'

const DOCS: Record<string, { key: keyof Site['pages']; title: string; description: string }> = {
  about: { key: 'about', title: '신문 소개', description: '캘리그라피·서예 전문 인터넷신문의 창간 취지, 편집 원칙, 발행인 소개를 안내합니다.' },
  'editorial-policy': { key: 'editorialPolicy', title: '편집·윤리 방침', description: '사실 확인과 보도 원칙, 출처·저작권 표기, 이해관계 표시 기준을 밝힙니다.' },
  corrections: { key: 'corrections', title: '정정·반론 요청', description: '기사 내용이 사실과 다를 때 정정이나 반론을 요청하는 방법과 처리 절차입니다.' },
  contact: { key: 'contact', title: '기사 제보', description: '공모전·전시·행사 소식과 기사 제보를 받는 연락 방법을 안내합니다.' },
  privacy: { key: 'privacy', title: '개인정보처리방침', description: '회원가입·댓글·추적 없이 운영하는 신문의 개인정보 처리 방침입니다.' },
  'youth-protection': { key: 'youthProtection', title: '청소년보호정책', description: '청소년에게 유해한 정보를 싣지 않기 위한 정책과 청소년보호책임자를 안내합니다.' },
}

export const dynamicParams = false
export function generateStaticParams() {
  return Object.keys(DOCS).map((doc) => ({ doc }))
}

type Props = { params: Promise<{ doc: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = DOCS[(await params).doc]
  if (!d) return {}
  return pageMetadata(getSite(), { title: d.title, description: d.description, path: `/${(await params).doc}` })
}

export default async function DocPage({ params }: Props) {
  const slug = (await params).doc
  const d = DOCS[slug]
  if (!d) notFound()
  const site = getSite()
  return (
    <WithRail>
      {slug === 'about' && <JsonLd data={homeLd(site)} />}
      <PageTitle title={d.title} />
      {!site.policiesConfirmed && (
        <p className="mt-4 rounded-md border-l-4 border-warn bg-warn-tint px-4 py-3 text-[0.9375rem] font-semibold text-warn">
          운영 확정 전 초안입니다. 연락처와 처리 방식이 확정되면 갱신됩니다.
        </p>
      )}
      <div className="pt-6">
        <PlainDoc text={fillPlaceholders(site.pages[d.key], site)} />
      </div>
      {(slug === 'contact' || slug === 'corrections') && site.email && (
        <p className="mt-6">
          <a href={`mailto:${site.email}`} className="btn btn-primary">이메일 보내기</a>
        </p>
      )}
    </WithRail>
  )
}
