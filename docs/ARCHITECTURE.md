# 아키텍처 (ARCHITECTURE)

> 기준: 2026-11-26 구현. 지시서 §5 발행 스냅샷 방식을 실제 코드에 맞게 정리했다.

## 1. 전체 흐름

```mermaid
flowchart TD
    A[편집인: /admin 로그인·기사 작성] --> B[브라우저 압축 lib/image<br/>Worker·WebP·EXIF 제거·해시 파일명]
    B --> C[(Supabase Storage<br/>비공개 media 버킷)]
    A -->|서버 액션 saveDraft| D[(Supabase DB<br/>articles·article_revisions)]
    A -->|서버 액션 requestRelease| E[RPC request_release<br/>리비전 동결 + release_jobs queued]
    E --> F{PUBLISH_MODE}
    F -->|github| G[GitHub Actions publish.yml<br/>workflow_dispatch]
    F -->|local 개발 전용| H[tsx scripts/publish.ts]
    G --> P[scripts/publish.ts]
    H --> P
    C --> P
    D --> P
    P --> I[임시 폴더에 스냅샷 생성·검증<br/>바뀐 사진만 내려받아 재검증]
    I --> J[교체 swap → content/published<br/>public/media · public/release.json]
    J -->|github| K[npm run build 확인 → commit·push<br/>필요 시 Deploy Hook]
    K --> L[Vercel 정적 빌드·배포]
    J -->|local| M[개발 서버가 바로 제공]
    L --> N[운영 URL /release.json·기사 주소 확인]
    M --> N
    N -->|일치| O[RPC finalize_release<br/>공개 포인터·발행 시각 확정 = 발행 완료]
    N -->|불일치·시간 초과| Q[작업 failed · 이전 공개본 유지]
    R[독자] --> S[정적 HTML·/media·/search-index.json<br/>Supabase 호출 없음]
```

## 2. 모듈 경계

| 영역 | 경로 | 데이터 원천 | 비고 |
|---|---|---|---|
| 공개 페이지 | `app/(public)/`, `app/sitemap.ts`, `app/robots.ts`, `app/rss.xml`, `app/news-sitemap.xml`, `app/search-index.json` | `content/published/*.json` (빌드 시 `lib/content/load.ts` 가 읽음) | Supabase SDK 를 import 하지 않는다 |
| 공개 컴포넌트 | `components/public/` | props 만 | `ArticleView` 는 관리자 미리보기와 공용 |
| 편집국 | `app/admin/` (`(panel)` 그룹은 `requireEditorPage`) | Supabase (편집인 세션, RLS) | noindex, `Cache-Control: private, no-store` |
| 서버 액션 | `app/admin/actions.ts` | DB 함수(RPC) | 인증·권한 → zod → RPC |
| 발행기 | `scripts/publish.ts`, `lib/publishing/snapshot.ts` | service_role (CI·로컬) | 공개 필드 화이트리스트 변환 |
| 공용 로직 | `lib/content/body.ts`(본문 정제), `lib/admin/draft.ts`(초안 검증·점검), `lib/seo/*`, `lib/search/*`, `lib/publishing/weekly.ts` | 순수 함수 | 단위 테스트 대상 |

## 3. 데이터 모델 (`supabase/migrations/20261126000000_init.sql`)

| 테이블 | 핵심 | 지시서 §9 대비 |
|---|---|---|
| `profiles` | user_id, display_name, role(editor/admin), active | 동일 |
| `categories`, `authors` | slug(unique, 형식 제약), 공개 프로필은 로그인과 분리 | 동일 (`authors.user_id` 는 선택 연결) |
| `media` | source_sha256(unique), variants jsonb(thumb/body/large: key·sha256·크기), 기본 메타, rights_status | 동일 + 파생본 목록 |
| `articles` | slug, slug_locked, visibility(draft/public/withdrawn/trashed), draft_revision_id, published_revision_id, first_published_at, public_modified_at, version | 동일 |
| `article_revisions` | 제목·요약·body_json·body_text·분류·작성자·유형·SEO·대표 사진, **photos/sources/event/corrections jsonb**, is_original, original_basis, conflict_of_interest, internal_memo, frozen_at | 아래 참고 |
| `release_jobs` | release_id, kind(article/settings), revision_id, target_visibility, status, idempotency_key(unique), planned jsonb, error_summary, attempts | 동일 + planned |
| `site_settings` | data jsonb(제호·등록정보·안내 문서·AI 정책·인증값), usage jsonb, version | 1행 고정 |
| `audit_logs` | actor_id, action, entity, details | 비밀값 미기록 |

### 사진·출처·행사·정정을 리비전 안의 jsonb 로 둔 이유
지시서의 `article_media`, `article_sources`, `events` 는 논리 모델이다. 이 값들은 **리비전마다 달라질 수 있고, 공개 리비전과 편집 중 초안이 섞이면 안 된다(T20).** 별도 테이블로 두면 리비전 복사(copy-on-write) 때 자식 행도 매번 복제해야 하고, 공개 리비전의 행을 실수로 바꿀 위험이 생긴다. jsonb 로 리비전 행에 묶으면 동결 트리거 하나로 전체가 불변이 된다.
- 사용 중 사진 판정: `photos` GIN 인덱스 + `delete_media()` 가 `photos @> [{"mediaId": …}]` 로 확인
- 형식 검증: 앱(zod `lib/admin/draft.ts`) + DB `jsonb_typeof` 제약 + 발행 시 `publicArticleSchema` 재검증
- 게재 권한은 사진 단위(`media.rights_status`), 대체텍스트·캡션·촬영·출처는 기사 단위(`photos[]`)

## 4. 리비전 포인터와 동결

- `create_article` → 리비전 v1 (`draft_revision_id`)
- `save_article_draft(id, expected_version, payload)` → `articles.version` 불일치면 `CONFLICT:<현재버전>`. 초안 리비전이 동결돼 있으면 **새 리비전(max+1)을 만들어** 거기에 저장 (copy-on-write)
- `request_release` → 초안 리비전에 `frozen_at` 기록. 트리거 `guard_frozen_revision` 이 동결 리비전의 모든 UPDATE 를 `REVISION_FROZEN` 으로 거부 (service_role 포함)
- 공개 중 기사를 수정해도 `published_revision_id` 는 그대로 → 독자에게는 기존 리비전만 보인다
- 최초 공개 후 `slug_locked = true` (주소 변경 불가)

## 5. 발행 작업 상태 기계

```
queued ──(publish.ts 확보)──> building ──(스냅샷 교체)──> deploying ──(운영 release.json 일치 + finalize)──> verified
   ^                              |                            |
   |                              +-----------> failed <-------+   (이전 공개본 유지)
   +──── retry_release (failed, 또는 30분 넘게 멈춘 building/deploying)
같은 기사의 더 최근 요청 / 더 오래된 리비전 ──> superseded
```

| 장치 | 구현 |
|---|---|
| 중복 요청 방지 | `idempotency_key` unique + 같은 키 재전송 시 기존 작업 반환. 같은 기사에 진행 중 작업이 있으면 `BUSY` |
| 직렬화 | GitHub: `concurrency: publish`(cancel-in-progress: false). 로컬: `.publish.lock`(PID) |
| 배치 처리 | 실행 1회가 `queued` 전부를 한 릴리스로 처리, 끝나면 다시 조회(최대 10회). 대기 run 이 취소돼도 누락 없음 |
| 순서 역전 방지 | 스냅샷 단계와 `finalize_release` 양쪽에서 리비전 version 비교 → 오래된 것은 `superseded` |
| 시간 확정 | 스냅샷이 `firstPublishedAt`(기존 값 유지)·`modifiedAt` 을 정해 `planned` 에 저장 → 화면·JSON-LD·RSS·사이트맵과 DB 확정이 같은 값 |
| 롤백 | 교체 전 이전 `content/published` 와 `release.json` 을 보관. 로컬은 그대로 되돌리고, GitHub 는 push 전이면 `git checkout/clean`. push 후 확인 실패는 되돌리지 않고 재조정에 맡김 |
| 재조정 | 매 실행 시작 시 `building/deploying` 및 최근 7일 `failed`(planned 있음) 작업의 release_id 를 운영 `/release.json` 과 비교 → 일치하면 `finalize_release`. 30분 넘게 멈춘 작업은 failed. 편집국 ‘배포 상태 다시 확인’ 버튼이 같은 실행을 트리거 |
| 휴지통 | 공개 기사는 `trashed` 대상 발행(비공개 배포 확인) 후에만 휴지통. 복원은 draft 로, 자동 재발행 없음 |

### release.json (`public/release.json`)
```json
{ "releaseId": "r20261126224556-9890", "generatedAt": "…", "articles": [{ "id": "…", "revisionId": "…" }] }
```
공개 가능한 값만 담는다. `Cache-Control: public, max-age=0, must-revalidate`. `npm run verify:build` 가 스냅샷과 일치 여부를 검사한다.

## 6. 보안

| 항목 | 구현 |
|---|---|
| RLS | 모든 테이블 활성. `anon` 은 public 스키마 테이블 권한 자체를 회수. 정책은 `to authenticated` + `is_editor()`/`is_admin()` |
| 쓰기 경로 | 기사·리비전·발행 작업은 테이블 쓰기 정책이 없고 `security definer` RPC(검색 경로 `''`, 내부에서 `is_editor()` 확인)로만 변경 |
| 발행 확정 | `finalize_release` 는 `service_role` 만 실행 (authenticated 실행 권한 회수) |
| Storage | 비공개 `media` 버킷(3MiB, webp/jpeg/png). 읽기·올리기 = 편집인, 파일명 `^[a-f0-9]{64}\.(webp|jpg|png)$` 강제, 삭제 = admin |
| 서버 액션 | Next 서버 액션의 Origin/Host 비교(CSRF). 각 액션은 `getEditor()`(Auth 서버 검증 + profiles 역할) → zod → RPC |
| proxy.ts | `/admin/*` 에서만 실행, 세션 갱신·비로그인 리다이렉트(낙관적 검사). 실제 권한은 페이지·액션·RLS 에서 다시 확인 |
| 인증 | 공개 회원가입 off, 최소 10자·문자+숫자(로컬 설정), 모의 인증 우회 코드 없음 |
| 본문 XSS | 편집기(SunEditor) HTML 을 Tiptap 스키마 JSON 으로 바꾼 뒤 `sanitizeBody` (노드·마크·속성 화이트리스트, `javascript:`·`//` 링크 차단, script/style/iframe 내용째 삭제)로 저장·발행·렌더링 때마다 정제. 공개 렌더러는 HTML 문자열 삽입 없음 |
| JSON-LD | `serializeJsonLd` 가 `< > &` U+2028/2029 이스케이프 |
| CSP | 정적 페이지는 요청별 nonce 불가 → `script-src 'self' 'unsafe-inline'`. 대신 본문은 구조화 JSON 렌더링이라 사용자 HTML 이 없다. `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'self'`(편집국 휴대전화 미리보기 iframe), 운영 도메인 확정 시 `upgrade-insecure-requests` |
| 기타 헤더 | `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: SAMEORIGIN`, `Permissions-Policy`, 관리자·API `X-Robots-Tag: noindex` + `no-store`, 색인 미허용 시 전체 `X-Robots-Tag: noindex` |
| 비밀값 | `SUPABASE_SERVICE_ROLE_KEY`·GitHub 토큰·Deploy Hook 은 서버/CI 전용. `verify:build` 가 브라우저 번들에서 검사 |
| 스냅샷 화이트리스트 | `revisionToPublic` 이 내부 메모·비공개 출처·자체 기사 근거·권리 메모·원본 파일명을 제외 (단위 테스트) |

## 7. 이미지 파이프라인

1. 브라우저: 파일 시그니처·확장자·MIME·15MB 확인(`lib/image/validate.ts`), HEIC 는 변환 안내
2. 원본 SHA-256 → 이미 있으면 재사용(중복 업로드 없음)
3. `createImageBitmap(imageOrientation: 'from-image')` → 4천만 화소 제한 → Canvas 재인코딩(EXIF·GPS 제거). Worker(OffscreenCanvas) 우선, 미지원 시 메인 스레드. 한 번에 한 장
4. 절반씩 단계 축소, 업스케일 금지. WebP(지원 확인) → 미지원 시 JPEG / 투명이면 PNG. 품질 0.82→0.78→0.74 또는 ‘화질 우선’ 0.9. 목표 초과는 표시만 하고 허용
5. 파생본 thumb 480 / body 1280 / large 1920(선택, 원본이 충분히 클 때)을 각자 SHA-256 파일명으로 Storage 직접 업로드(서버 프록시 없음) → `registerMedia` 로 기록
6. 발행 시 `ensureMedia`: 이미 `public/media/` 에 있으면 건너뜀. 없으면 내려받아 해시·형식·실제 디코딩 크기·EXIF 없음 재검증
7. 공개: `<img srcset>` 사전 파생본, `/_next/image` 미사용(`images.unoptimized`), `/media/*` 1년 immutable. 확대본은 누를 때만 로드

## 8. 정적 생성과 예외

- 기사·분류·작성자·목록 페이지: `generateStaticParams` + `dynamicParams = false` (없는 주소 404). 런타임 재검증 없음 — `scripts/verify-build.ts` 가 `prerender-manifest.json` 으로 확인
- 검색 인덱스 `/search-index.json`: `force-static`, 본문 앞 1,200자. 검색 화면에서만 지연 로딩
- **예외** `/news-sitemap.xml`: Google 뉴스 사이트맵의 2일 규칙 때문에 `revalidate = 86400`. 배포에 포함된 스냅샷만 읽도록 `outputFileTracingIncludes: { '/news-sitemap.xml': ['./content/published/**/*'] }`. Supabase 조회 없음
- 콘텐츠 로더의 `fs` 경로에는 `turbopackIgnore` 를 달아 프로젝트 전체가 서버 번들에 추적되지 않게 함
- 샘플: `CONTENT_DIR=content/samples`(+ `public/media/_samples`, gitignore). production 빌드에서 샘플 사용 시 오류(`ALLOW_SAMPLE_BUILD=1` 은 로컬 검수용)

## 9. 공개 링크 prefetch 를 끈 이유

Next `<Link>` 기본 prefetch 는 화면에 보이는 링크마다 RSC 요청을 보낸다. 목록이 많은 신문 홈에서 측정 시 페이지당 요청이 약 30회였고, `prefetch={false}` 적용 후 **홈 14회·기사 12회**(전송 약 200KB/187KB)로 줄었다. Vercel Hobby 의 요청(CDN Requests) 한도를 아끼고 저사양 휴대전화의 데이터를 줄이기 위함이다. 클라이언트 내비게이션은 그대로 동작한다.
