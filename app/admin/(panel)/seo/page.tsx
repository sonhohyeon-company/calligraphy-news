import Link from 'next/link'
import { requireEditorPage } from '@/lib/security/auth'
import { seoDescriptionDefault, seoTitleDefault } from '@/lib/admin/draft'
import { countInternalLinks, sanitizeBody } from '@/lib/content/body'
import type { RevisionRow } from '@/lib/admin/revision'
import { siteSchema } from '@/lib/content/schema'
import { DEFAULT_SITE } from '@/lib/content/site-defaults'
import { indexingAllowed, SITE_URL, SITE_URL_CONFIGURED } from '@/lib/env'
import { AI_SEARCH_BOTS, AI_TRAINING_BOTS } from '@/lib/seo/robots'
import { AdminTitle, Notice } from '@/components/admin/ui'
import { SettingsForm } from '@/components/admin/SettingsForm'
import { loadSiteSettings } from '@/lib/admin/site-settings'

export const metadata = { title: '검색 노출(SEO)' }

export default async function SeoPage() {
  const { supabase, editor } = await requireEditorPage()
  const settingsForm = await loadSiteSettings(supabase)
  const [{ data: arts }, { data: settings }] = await Promise.all([
    supabase.from('articles').select('id, slug, published_revision_id').eq('visibility', 'public'),
    supabase.from('site_settings').select('data').eq('id', 1).single(),
  ])
  const site = siteSchema.catch(DEFAULT_SITE).parse({ ...DEFAULT_SITE, ...(settings?.data as object) })
  const ids = (arts ?? []).map((a) => a.published_revision_id).filter(Boolean)
  const { data: revs } = ids.length ? await supabase.from('article_revisions').select('*').in('id', ids) : { data: [] }
  const rows = (arts ?? []).map((a) => {
    const r = (revs ?? []).find((x) => x.id === a.published_revision_id) as RevisionRow
    const d = { seoTitle: r.seo_title, title: r.title, seoDescription: r.seo_description, summary: r.summary, body: r.body_json }
    return { a, r, title: seoTitleDefault(d, site.name), desc: seoDescriptionDefault(d) }
  })
  const issues = (x: (typeof rows)[number]) => {
    const out: string[] = []
    if (!x.r.summary.trim()) out.push('요약 없음')
    if (rows.filter((y) => y.title === x.title).length > 1) out.push('다른 기사와 검색 제목이 같음')
    if (rows.filter((y) => y.desc === x.desc).length > 1) out.push('다른 기사와 검색 설명이 같음')
    if (x.desc.length < 40) out.push('검색 설명이 짧음')
    if ((x.r.photos ?? []).some((p) => !p.alt.trim())) out.push('사진 설명(대체텍스트) 빠짐')
    if (!(x.r.sources ?? []).some((s) => s.isPublic !== false)) out.push('공개 출처 없음')
    if (countInternalLinks(sanitizeBody(x.r.body_json)) === 0) out.push('내부 링크 없음')
    if (!x.r.representative_media_id) out.push('대표 사진 없음')
    return out
  }
  const verify = [
    ['Google Search Console', site.verification.google, 'https://search.google.com/search-console'],
    ['네이버 서치어드바이저', site.verification.naver, 'https://searchadvisor.naver.com/'],
    ['Bing Webmaster Tools', site.verification.bing, 'https://www.bing.com/webmasters'],
  ] as const
  return (
    <div className="space-y-5">
      <AdminTitle title="검색 노출" description="구글·네이버 등 검색에 신문이 잘 나오도록 하는 설정과 점검표입니다." />
      <Notice tone={indexingAllowed() ? 'ok' : 'warn'}>
        {indexingAllowed()
          ? `검색 수집 허용 중: ${SITE_URL}`
          : SITE_URL_CONFIGURED
            ? '운영 도메인은 설정됐지만 색인 허용(SITE_INDEXING=allow)이 꺼져 있어 모든 페이지가 noindex 입니다. 발행인이 승인한 뒤 기술 관리자가 켭니다.'
            : '운영 도메인이 아직 정해지지 않아 검색 수집을 막아 두었습니다 (창간 준비 상태).'}
      </Notice>

      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section aria-labelledby="seo-set" className="card overflow-hidden">
          <div className="panel-head"><h2 id="seo-set" className="card-title">검색 설정</h2></div>
          <div className="p-5">
            <SettingsForm section="search" initial={settingsForm.site} version={settingsForm.version} canEdit={editor.role === 'admin'} />
          </div>
        </section>

        <div className="space-y-5">
          <section aria-labelledby="seo-tools" className="card overflow-hidden">
            <div className="panel-head"><h2 id="seo-tools" className="card-title">검색 도구 연결</h2></div>
            <ul className="rows">
              {verify.map(([name, token, url]) => (
                <li key={name} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className={`badge badge-dot ${token ? 'badge-open' : 'badge-closed'}`}>{token ? '확인 값 입력됨' : '미연결'}</span>
                  <strong className="font-semibold">{name}</strong>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="more ml-auto min-h-0">열기<span className="sr-only"> (새 창)</span></a>
                </li>
              ))}
            </ul>
            <p className="border-t border-line px-5 py-3 text-[0.9286rem] leading-relaxed text-muted">각 도구에서 ‘HTML 태그’ 방식의 확인 값을 받아 ‘검색 설정’의 소유권 확인 값 칸에 넣고 저장한 뒤, 사이트맵(/sitemap.xml, /news-sitemap.xml)과 RSS(네이버)를 제출합니다.</p>
          </section>

          <section aria-labelledby="seo-files" className="card overflow-hidden">
            <div className="panel-head"><h2 id="seo-files" className="card-title">자동으로 만들어지는 검색용 파일</h2></div>
            <ul className="rows">
              {[['/sitemap.xml', '사이트맵 (전체 공개 기사)'], ['/news-sitemap.xml', '뉴스 사이트맵 (최근 2일)'], ['/rss.xml', 'RSS (최신 40건)'], ['/robots.txt', '검색 로봇 안내']].map(([href, label]) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noopener" className="flex min-h-11 items-center justify-between gap-3 px-5 text-[0.9643rem] hover:bg-[#fafbfc]">
                    {label}
                    <code className="text-[0.8571rem] text-muted">{href}</code>
                  </a>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="seo-ai" className="card overflow-hidden">
            <div className="panel-head"><h2 id="seo-ai" className="card-title">AI 검색·학습 크롤러 (고정)</h2></div>
            <dl className="rows text-[0.9643rem]">
              {[
                ['일반 검색', 'Googlebot·Yeti·Bingbot 등', true],
                ['AI 검색', AI_SEARCH_BOTS.join(', '), true],
                ['AI 학습', AI_TRAINING_BOTS.join(', '), false],
              ].map(([k, v, ok]) => (
                <div key={String(k)} className="grid grid-cols-[6rem_minmax(0,1fr)_auto] items-start gap-3 px-5 py-3">
                  <dt className="font-semibold">{k}</dt>
                  <dd className="text-muted">{v}</dd>
                  <dd><span className={`badge ${ok ? 'badge-open' : 'badge-seal'}`}>{ok ? '허용' : '차단'}</span></dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>

      <section aria-labelledby="seo-check" className="card overflow-hidden">
        <div className="panel-head">
          <h2 id="seo-check" className="card-title">공개 기사 점검 <span className="ml-1 text-muted">{rows.length}</span></h2>
          <p className="text-[0.8571rem] text-muted">필수 오류가 아닌 개선 권장 사항입니다</p>
        </div>
        <ul className="rows">
          {rows.map((x) => {
            const list = issues(x)
            return (
              <li key={x.a.id} className="row-link row-hover grid gap-x-4 gap-y-1 px-5 py-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-center">
                <div className="min-w-0">
                  <Link href={`/admin/articles/${x.a.id}/edit`} className="stretch block truncate font-semibold">{x.r.title}</Link>
                  <p className="truncate text-[0.8571rem] text-muted">검색 설명 {x.desc.length}자 · {x.title}</p>
                </div>
                <p className="flex flex-wrap gap-1 lg:justify-end">
                  {list.length ? list.map((t) => <span key={t} className="badge badge-upcoming">{t}</span>) : <span className="badge badge-open">권장 사항 충족</span>}
                </p>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
