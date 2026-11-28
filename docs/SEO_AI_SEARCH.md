# 검색 최적화·AI 검색 (SEO_AI_SEARCH)

> 검색 노출, 특정 키워드 순위, 뉴스 제휴, AI 답변 인용은 **보장되지 않는다.** 각 검색 서비스가 결정한다. 외부 유료 SEO/AI 서비스는 쓰지 않는다.

## 1. 정적 HTML 과 메타데이터

- 모든 공개 기사·분류·작성자·목록·안내 페이지를 빌드 시 정적 HTML 로 생성. JS 없이 H1·본문·소제목·날짜(`time datetime` +09:00)·작성자 링크·출처·이미지 alt·관련 기사 링크가 HTML 에 있음 (E2E `JavaScript 없이 읽기`)
- `lang="ko"`, header/nav/main/article/section/footer, 기사당 H1 하나(본문 H1 은 H2 로 강등)
- `lib/seo/metadata.ts`: 페이지별 title·description·절대 canonical(`NEXT_PUBLIC_SITE_URL` 기준, `metadataBase`), `og:type=article`·`og:locale=ko_KR`·`og:image`(대표 사진 large/body, 없으면 `/og-default.jpg`)·`article:published_time`/`modified_time`(+09:00)·Twitter `summary_large_image`, RSS autodiscovery
- 검색 제목·설명 기본값: `seoTitle || 기사 제목`, `seoDescription || 요약 || 첫 의미 있는 문단(150자)` — 편집기 ‘검색 노출 설정’에서 수정
- 최초 공개 후 slug 잠금. 없는 주소 404 (`dynamicParams=false`). 주소 변경·301 매핑은 미구현(P1, 필요 시 승인 절차와 함께 추가)

## 2. 구조화 데이터 (`lib/seo/structured-data.ts`)

| 페이지 | 스키마 | 필드 |
|---|---|---|
| 홈, `/about` | `NewsMediaOrganization` + `WebSite` (`@graph`) | name, alternateName, url, description, 승인된 `sameAs`(설정값), email(있을 때), publishingPrinciples, correctionsPolicy. 로고는 제호 미확정으로 생략 |
| 뉴스·인터뷰·공모전·전시 | `NewsArticle` | headline, description, url, mainEntityOfPage, datePublished(최초 공개)·dateModified(공개 수정), inLanguage `ko-KR`, articleSection, image(실제 대표 사진이 있을 때만), author(Person + 프로필 URL), publisher, keywords |
| 칼럼·작품 해설 | `Article` | 위와 같음 |
| 기사·분류 | `BreadcrumbList` | 실제 내비게이션 URL |
| `/authors/[slug]` | `ProfilePage` + `Person` | 이름, URL, 직함, 확인된 소개, 공식 링크 |

- 직렬화: `serializeJsonLd` 가 `<`, `>`, `&`, U+2028/2029 를 이스케이프 (단위 테스트로 `</script>` 탈출 불가 확인)
- 화면 날짜·OG·JSON-LD·RSS·사이트맵 모두 같은 발행 리비전 값 사용. 빌드 시각으로 수정일을 바꾸지 않음
- `Event`·FAQ·Review 마크업은 쓰지 않는다. 공모전 정보(명칭·주최·기간·대상·장소·공식 링크·확인일)는 본문 상단 ‘공모전 안내’ 텍스트로 공개

## 3. 사이트맵·RSS·robots

| 경로 | 구현 |
|---|---|
| `/sitemap.xml` (`app/sitemap.ts`) | 홈·목록·일정·쪽 나누기·기사 있는 분류·작성자·기사·안내 문서. lastmod = 실제 공개 수정 시각. 빈 분류·검색·관리자 제외. 정적 생성 |
| `/news-sitemap.xml` | Google 뉴스 사이트맵 규격. 최근 **2일 이내** 최초 공개된 뉴스형 기사(news/interview/contest/exhibition)만, 최대 1000건. `revalidate = 86400`(하루 1회 재생성, 스냅샷만 읽음) |
| `/rss.xml` | 최신 40건, 절대 링크, `guid isPermaLink="false"` = 기사 ID, 최초 공개일, XML 이스케이프·제어문자 제거 |
| `/robots.txt` (`lib/seo/robots.ts`) | 아래 |

### robots 정책

색인 미허용이면 `User-agent: * / Disallow: /` 만 출력한다. 허용 시:

| 그룹 | User-agent | 규칙 |
|---|---|---|
| 일반 | `*` (Googlebot, Yeti, Bingbot 등) | Allow `/`, Disallow `/admin`, `/api/admin`, `/preview`, `/search` |
| AI 검색 | `OAI-SearchBot`, `Claude-SearchBot`, `PerplexityBot` | 늘 허용(고정, 2026-11-28 발행인 결정): 일반 검색과 같은 보호 경로만 제외 |
| AI 학습 | `GPTBot`, `ClaudeBot`, `Google-Extended`, `Applebot-Extended`, `CCBot`, `Meta-ExternalAgent`, `Bytespider` | 늘 차단(고정). 검색 노출과는 관계없다 |
| Sitemap | `https://도메인/sitemap.xml`, `/news-sitemap.xml` | 절대 URL |

- 2026-11-26 공식 문서로 확인: OpenAI(`OAI-SearchBot` 검색, `GPTBot` 학습, `ChatGPT-User` 사용자 요청형으로 robots 미적용 가능), Anthropic(`Claude-SearchBot` 검색, `ClaudeBot` 학습, `Claude-User` 사용자 요청형)
- **재확인하지 않은 이름**: PerplexityBot, Google-Extended, Applebot-Extended, CCBot, Meta-ExternalAgent, Bytespider → 운영 전 각 업체 문서로 확인
- `ChatGPT-User`·`Claude-User` 는 검색 색인 수단이 아니므로 넣지 않았다
- 특정 그룹은 `*` 규칙을 상속하지 않으므로 보호 경로를 그룹마다 명시
- robots 는 접근 통제가 아니다. 관리자·초안·사진은 인증·RLS·비공개 Storage 로 보호

### noindex 조건 (`lib/env.ts` `indexingAllowed()`)
`SITE_INDEXING=allow`(발행인 승인) **그리고** `NEXT_PUBLIC_SITE_URL` 이 https 도메인 **그리고** 샘플 콘텐츠 아님 **그리고** (Vercel 이면 production). 하나라도 아니면 모든 페이지 `<meta name="robots" content="noindex, nofollow">` + `X-Robots-Tag: noindex` + robots 전체 차단. 관리자·API 는 항상 noindex. 내부 검색 결과 페이지는 항상 noindex. 운영 배포의 `*.vercel.app` 요청은 운영 도메인으로 308.

## 4. 검색엔진 등록 절차 (도메인·HTTPS·색인 허용 승인 후)

1. **Google Search Console**: 속성 추가 → ‘HTML 태그’ 확인 값 → 편집국 ‘관리 → 검색 노출’(`/admin/seo`) ‘Google 소유권 확인 값’ 입력 → ‘저장하고 독자 화면에 반영’ → 확인. `/sitemap.xml`, `/news-sitemap.xml` 제출. URL 검사·색인·실적·Core Web Vitals 확인. (DNS TXT 방식도 가능)
2. **네이버 서치어드바이저**: 사이트 등록 → HTML 태그 확인 값 → 설정 입력·반영 → 확인. RSS(`/rss.xml`)와 사이트맵 제출, 수집 진단, 대표 페이지 수집 요청. 포털 **뉴스 제휴는 웹 검색 등록과 별개** 심사다
3. **Bing Webmaster Tools**: 사이트 추가(`msvalidate.01` 값 입력 또는 Search Console 가져오기) → 사이트맵 제출 → URL 검사, 제공되는 AI 관련 리포트 확인
4. 편집국 `/admin/seo` 에서 각 도구의 ‘확인 값 입력됨/미연결’ 상태를 본다. 실제 노출 데이터는 각 도구 화면에서 확인(API 연동·가짜 수치 없음)

- Google Indexing API 는 쓰지 않는다 (공식 지원 범위가 채용 공고·라이브 스트림 페이지로 제한)
- **IndexNow**: P1, 미구현
- **llms.txt**: P1, 미구현 (보편적 요구사항이나 순위 신호가 아님)

## 5. AEO/GEO 를 위한 기사 구조 (편집기 반영)

- 요약(목록·검색 설명), ‘핵심 내용’ 2~4줄(본문 첫 문장 추출 후 편집인이 고침, 새 사실 생성 금지), 소제목
- 공모전: 명칭·주최·접수 시작/마감(KST)·대상·장소·공식 링크·확인일을 구조화 텍스트로 공개, 일정 표 상태는 오늘 날짜 기준 텍스트 배지
- 칼럼 의견 표시, 작성자 프로필, 출처 종류 구분(공식 주최·인터뷰·직접 취재·원문 자료), 비공개 출처 분리, 정정 내역, 이해관계 표시
- 외부 AI API 미사용. 규칙 기반 점검만(필수 오류 vs 권장 사항), 가짜 SEO 점수 없음

## 6. 내부 검색 (`lib/search/search.ts`)

- 데이터: 빌드 시 공개 리비전만으로 `/search-index.json` 생성(제목·요약·분류·유형·작성자·날짜·태그·행사명+주최+장소·본문 앞 1,200자). 검색 화면에서만 지연 로딩, 요청마다 DB 조회 없음
- 정규화: NFC, 소문자, 공백 정리, **띄어쓰기 무시 비교**(붙여 쓴 질의 전체 일치도 허용)
- 유의어: 캘리그라피/캘리그래피/캘리/calligraphy, 서예/붓글씨, 공모전/공모/대회, 전시/전시회/展, 손글씨/핸드레터링
- 점수: 제목 30 > 행사 20 > 태그 15 > 작성자·분류 10 > 요약 8 > 본문 3, 제목 정확 일치 +100, 포함 +40. 관련순/최신순, 분류·기간(1개월/6개월/1년) 필터, 결과 개수·결과 없음 안내
- 크기: 8건 기준 gzip 2.3KB. `verify:build` 가 gzip 200KB 초과 시 실패 → 그때 연도별 인덱스로 분할(검색 화면이 기간 필터에 맞는 파일만 로드)
- 공개·수정·비공개 시 새 릴리스에서 인덱스가 다시 생성됨 (E2E: 미발행 수정 제목이 인덱스에 없음)

## 7. 검수 방법

```bash
npm test                                   # tests/unit/seo.test.ts (JSON-LD 탈출, 유형·날짜, RSS 이스케이프·GUID, 뉴스 2일 경계, robots 그룹)
npm run build:sample && CONTENT_DIR=content/samples npm run verify:build
npm run test:e2e -- --project=public       # 메타데이터·canonical·JSON-LD, XML 유효성·RSS autodiscovery, JS 없이 읽기, 404·noindex
SITE=https://도메인
curl -s $SITE/articles/<주소> | grep -E 'rel="canonical"|og:|application/ld\+json'
curl -s $SITE/robots.txt; curl -s $SITE/sitemap.xml | head; curl -s $SITE/news-sitemap.xml | head; curl -s $SITE/rss.xml | head
curl -sI $SITE/ | grep -i x-robots-tag       # 색인 허용 후에는 없어야 함
```

## 8. 외부 도구 미검증 (운영 도메인 연결 후 할 일)

| 도구 | 상태 |
|---|---|
| Google Rich Results Test | 미실행 |
| Schema.org Validator | 미실행 |
| Google Search Console (색인·URL 검사·Core Web Vitals) | 미연결 |
| 네이버 서치어드바이저 진단 | 미연결 |
| Bing Webmaster Tools | 미연결 |
| Lighthouse (SEO 95+·성능 90+·접근성 95+ 목표) | 미실행. 대신 axe 자동 검사(공개 9개 페이지 위반 0)와 실제 전송량을 측정 |
