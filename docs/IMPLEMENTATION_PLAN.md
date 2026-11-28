# 구현 계획 (IMPLEMENTATION_PLAN)

> 기준 문서: `CLAUDE_CALLIGRAPHY_NEWSPAPER_V2.md` (v2.0, 2026-11-26)
> 작성일: 2026-11-26

## 1. 저장소 조사 결과

- 신규 저장소(지시서 파일 1개만 존재, Git 미초기화). 기존 작업 없음 → 안정 버전으로 새로 초기화.
- 로컬 환경: Node 24, npm 11, Docker 사용 가능 → Supabase CLI(로컬 Docker)로 실제 Auth·DB·RLS·Storage를 검증한다.

## 2. 확정 버전 (lockfile 고정, `-E` 설치)

| 패키지 | 버전 | 비고 |
|---|---|---|
| next | 16.4.6 | App Router, 공개 경로 정적 생성 |
| react / react-dom | 19.3.1 | |
| typescript | 5.9.3 | TS 7(네이티브) 대신 생태계 호환이 검증된 5.9 |
| tailwindcss | 4.3.5 | CSS 우선 설정 |
| @supabase/supabase-js / @supabase/ssr | 2.119.2 / 0.12.7 | 관리자 전용 |
| @tiptap/core·starter-kit·extension-table | 3.33.1 | 본문 JSON 스키마 (HTML↔JSON 변환, 관리자 경로) |
| suneditor | 2.47.12 (MIT) | 기사 본문 편집 화면 (관리자 경로에서만 로드) |
| zod | 4.6.7 | 입력·스냅샷 검증 |
| fflate | 0.8.3 | 관리자 백업 zip (브라우저) |
| vitest / @playwright/test | 5.1.2 / 1.65.1 | 단위·E2E |
| sharp (dev) | 0.35.5 | 발행 스크립트의 이미지 재검증, 샘플 이미지 생성 |

## 3. 구조

```
app/(public)/        공개 정적 페이지 (빌드 시 생성, Supabase 미사용)
app/admin/           편집국 UI (인증 필수, noindex)
app/api/admin/       백업 다운로드 등 인증된 소수 API
components/public    신문 레이아웃·기사·검색
components/admin     편집기·업로드·발행 상태
lib/content          공개 스냅샷 타입·검증·본문 정제·렌더
lib/seo              metadata, JSON-LD, robots, sitemap, RSS
lib/search           한글 정규화·정적 검색
lib/image            파일 검증·브라우저 압축
lib/publishing       스냅샷 생성·발행 상태·주간 보고서
lib/supabase         서버/브라우저 클라이언트 (관리자 전용)
scripts/             발행(publish), 샘플 생성, 백업/복원, 빌드 검증
supabase/migrations  스키마 + RLS + RPC
```

## 4. 작업 순서

1. **Phase 1** 디자인 토큰·공개 페이지·SEO 기초(metadata/JSON-LD/sitemap/RSS/robots)·정적 검색·샘플 데이터
2. **Phase 2** Supabase migration/RLS/RPC, 로그인, 기사 편집기(Tiptap)·자동저장·충돌, 이미지 압축·업로드, 미리보기, 목록/필터, 휴지통
3. **Phase 3** 발행 스크립트(스냅샷·이미지 동기화·release.json·검증·확정), GitHub Actions 워크플로, 로컬 발행 모드
4. **Phase 4** 설정·등록정보·주간 보고서·백업/복원·문서·전체 검수(T01~T28)

## 5. 핵심 설계 결정

- **리비전 포인터 모델**: `articles.draft_revision_id`(편집 중) / `published_revision_id`(공개). 발행 요청 시 리비전을 동결(`frozen_at`)하고 동결된 리비전은 DB 트리거로 수정 불가. 이후 편집은 새 리비전을 생성(copy-on-write).
- **발행 작업 배치**: 대기 중인 모든 `release_jobs`를 한 번의 스냅샷·배포로 처리(GitHub Actions concurrency 그룹에서 대기 run이 취소되어도 누락 없음). 같은 기사의 오래된 작업은 `superseded`.
- **시간 확정**: 스냅샷이 `first_published_at`/`public_modified_at`을 결정해 `planned`에 기록 → 배포 검증 후 같은 값으로 DB 확정. 화면·JSON-LD·RSS·사이트맵이 같은 값을 사용.
- **발행 완료 표시**: 운영 URL의 `/release.json`에서 release ID가 확인된 뒤에만 `verified`.
- **로컬 발행 모드**: `PUBLISH_MODE=local`(개발 전용)에서는 같은 스크립트가 로컬 개발 서버를 대상으로 스냅샷·검증·확정을 수행 → 외부 계정 없이 전체 흐름을 E2E로 검증.
- **인증 우회 없음**: 로컬도 실제 Supabase Auth 계정(seed)으로 로그인. 모의 인증 코드 자체를 만들지 않는다.
- **샘플 콘텐츠 격리**: `content/samples/`(샘플 표기) + `public/media/_samples/`(gitignore, 스크립트 생성). production 빌드에서 샘플 디렉터리 사용 시 빌드 실패.

## 6. 기술적 위험

| 위험 | 대응 |
|---|---|
| Vercel Hobby 비상업 조건 | 운영 전 Vercel 정책·지원팀 확인 필요 (`docs/FREE_TIER.md`) |
| GitHub Actions 커밋의 Vercel 자동 배포 여부(Hobby, 비공개 저장소 커밋 작성자 조건) | `DEPLOY_MODE=hook` 지원, 실제 계정에서 확인 후 하나만 사용 |
| Supabase 무료 프로젝트 일시정지 | 독자는 정적 스냅샷만 사용, 관리자에 복구 안내 |
| Safari Canvas WebP 인코딩 미지원 | 실제 MIME 확인 후 JPEG/PNG 폴백 |
| 정적 페이지 CSP nonce 불가 | `script-src 'self' 'unsafe-inline'` + 본문은 구조화 JSON 화이트리스트 렌더로 XSS 차단 |

## 7. 무료 한도

`docs/FREE_TIER.md` 참조. 독자 요청은 Vercel 정적 CDN만 사용, 공개 런타임 함수는 뉴스 사이트맵(하루 1회 재생성) 외 없음.

## 8. 검수 방법

`npm run lint`, `npm run typecheck`, `npm test`(단위 + 로컬 Supabase 권한 통합), `npm run build:sample` + `npm run verify:build`, `npm run test:e2e`(공개 화면 반응형·접근성·JS 미사용 + 관리자 E2E). 결과는 `docs/TEST_REPORT.md`.
