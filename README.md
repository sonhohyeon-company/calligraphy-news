# 한국캘리그라피신문 (가칭) — 캘리그라피 전문 인터넷신문

캘리그라피가 주인공인 독립 인터넷신문과, 편집인이 개발자 없이 기사를 쓰고 발행하는 편집국(CMS).
**창간 준비 중** — 제호·도메인·등록번호·발행인 정보는 확정 전이며 화면에 임의 값을 넣지 않았다.

- 독자 화면: 정적 HTML(빌드 시 생성). 독자 요청마다 DB 를 부르지 않으므로 Supabase 가 멈춰도 마지막 발행본이 보인다.
- 편집국 `/admin`: 로그인 → 작성(SunEditor, 저장은 구조화 JSON) → 사진 자동 압축 → 미리보기 → 발행 → 운영 주소에서 확인된 뒤 ‘발행 완료’.
- 무료 인프라: Vercel Hobby + Supabase Free + GitHub Free 를 목표로 설계. **Cloudflare 미사용.**

## 빠른 시작 (로컬)

```bash
npm ci
npm run db:start            # 로컬 Supabase (Docker 필요). 첫 실행은 이미지 내려받기로 수 분 걸림
npm run db:reset            # 스키마·RLS + 테스트 계정 seed
cp .env.example .env.local  # 값은 `npx supabase status` 의 로컬 주소·키 (아래 참고)
npm run dev -- -p 3300      # 편집국: http://localhost:3300/admin  (editor@example.com / local-dev-password-1)
npm run dev:sample          # 독자 화면 샘플 데이터로 보기 (기사 8건, 모두 ‘샘플’ 표시)
```

로컬에서 ‘기사 발행’을 누르면 운영과 같은 실행기가 `content/published/`·`public/media/`·`public/release.json` 을 고쳐 쓴다. **로컬 시험 결과는 커밋하지 말 것** (운영 스냅샷은 GitHub Actions 발행 워크플로만 커밋한다).

`.env.local` 로컬 예: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`·`SUPABASE_SERVICE_ROLE_KEY` = `supabase status` 값, `PUBLISH_MODE=local`, `PUBLISH_VERIFY_URL=http://localhost:3300` (개발 서버 주소와 같아야 발행 확인이 됨).

## 명령

| 명령 | 하는 일 |
|---|---|
| `npm run lint` / `npm run typecheck` | 정적 검사 |
| `npm test` | 단위 시험 + DB 권한·발행 상태 통합 시험(로컬 Supabase 가 없으면 통합은 건너뜀) |
| `npm run build` / `npm run verify:build` | 운영 빌드 + 정적 생성·스냅샷 일치·번들 비밀값·검색 인덱스 크기 검수 |
| `npm run build:sample` | 샘플 콘텐츠로 빌드 (운영 배포 금지, 자동 noindex) |
| `npm run test:e2e` | Playwright: 독자 화면(반응형·axe·확대 시 재배치·JS 없이 읽기·XML) + 편집국 전체 흐름 |
| `npm run publish:run` | 발행 작업 실행기 (보통은 편집국 버튼 → GitHub Actions 가 실행) |
| `npm run backup` / `npm run restore -- <폴더|zip> --yes` | 전체 백업·복원 (기술 관리자) |
| `node scripts/measure.mjs <URL> <경로…>` | 실제 초기 전송량 측정 |

## 구조

```
app/(public)/     독자 페이지 (정적)          app/admin/        편집국 (인증·noindex)
components/       public / admin
lib/content       공개 스냅샷 스키마·본문 정제    lib/seo           metadata·JSON-LD·robots·RSS·사이트맵
lib/search        한글 정적 검색               lib/image         파일 검증·브라우저 압축(Worker)
lib/publishing    스냅샷 변환·발행 실행 요청·주간 보고   lib/admin         초안 검증·발행 전 점검·오류 안내
scripts/          publish·backup·restore·verify-build·samples
supabase/         migrations(스키마·RLS·RPC)·seed(로컬 전용)
content/published 검증된 공개 스냅샷(발행 워크플로만 기록)   public/media  게재 승인된 압축 사진(해시 파일명)
```

## 디자인과 시각 자료 (2026-11-27, v9 ‘캘리그라피 전문 신문’)

- 인터넷 신문의 1면 짜임: 날짜 줄 · 가운데 큰 붓 제호 · 굵은 괘선의 분야 메뉴, 단 사이 세로 괘선, 제목 크기의 위계. 안쪽 화면은 한 줄 머리(작은 제호·메뉴·검색)가 PC 에서 위에 붙어 따라온다.
- 캘리그라피가 주인공: 1면 오른쪽 ‘이 주의 작품’(작품 전체 + 세로쓰기 석문), 먹색 띠 ‘작품 갤러리’.
- 1면 순서: 주요 뉴스 | 머리기사(+같은 분야 2건) | 이 주의 작품 → 공모전·전시 일정 띠 → 작품 갤러리 → 분야별 1면(분야마다 사진 기사 + 제목 2건).
- 글꼴: 큰 제목·섹션 이름 Hahmlet 굵게(신문 명조, 자체 호스팅), 본문·목록 제목은 기기 기본 한글 글꼴, 작품 석문은 Song Myung. 색: 흰 지면·먹색, 강조 주홍 하나. 화면당 전송량 308~511KB (docs/TEST_REPORT.md 4절).
- 편집국 기사 쓰기: 블로그처럼 지면 그대로 쓰고, ‘사진’ 단추로 고른 사진이 본문 커서 자리에 바로 들어간다. 사진 설명·게재 권한은 본문 아래 ‘기사 사진’ 목록에서. 분류는 단추 하나로, 발행은 위에 붙은 줄에서.
- 편집국 첫 화면의 ‘신문 1면’ 축소판에서 머리기사·이 주의 작품을 눌러 바로 바꾼다. 서버 사용량·배포 기록·백업은 Vercel·Supabase·GitHub Actions 에서 보고, 편집국에는 두지 않는다.

- 콘셉트 ‘작품을 읽는 지면’: 대표 기사에서 작품 한 점을 자르지 않고 싣고, 곁에 석문·서체·재료·크기를 둔다. 기사 작성 화면의 사진 ‘작품 정보’에서 석문·서체·재료·크기를 적으면 독자 화면에 나온다(비워 두면 일반 사진으로 보임).
- Codex(OpenAI Codex CLI, 이 컴퓨터에 로그인된 계정)가 명세·시안(`assets/codex/design-v3/`, `design-v5/`)을 만들고 구현 화면을 비교 검토했다. 제호 붓 글씨(`public/brand/masthead.webp`, 가칭)와 견본 작품(봄빛·여백·물소리, `assets/codex/dummy/art-*.png`)도 Codex 이미지 생성으로 만들었다.
- 편집국은 메뉴 넷(첫 화면·기사·사진·설정). 기사 작성은 제목 → 사진 → 본문 → 분류·작성자 순, 나머지 입력은 접어 둔다. 저장·미리보기·발행은 화면 아래 고정 줄.
- `assets/codex/`·`assets/kcca/` 는 Git 에서 제외되는 로컬 개발 자료다. `assets/kcca/` 의 협회 누리집 사진은 발행인 지시로 로컬 더미 기사에만 쓰며, 운영 게재 전 협회·작가의 서면 허락이 필요하다 (`assets/kcca/SOURCES.json`).
- 더미 데이터 넣기: `npm run seed:dummy` (로컬 전용, 개발 서버 3300 이 켜져 있어야 함). 기존 기사·사진을 모두 지운 뒤 편집국 화면에 사람처럼 들어가 분야별 가상 기사 26건을 입력·발행한다(`HEADED=1` 이면 입력 과정이 보이는 창으로). 시험(`npm test`, Playwright)이 만든 시험 기사는 시험이 끝나면 자동으로 지워진다(`tests/cleanup.ts`).

## 문서

| 문서 | 내용 |
|---|---|
| [docs/EDITOR_GUIDE.md](docs/EDITOR_GUIDE.md) | **교수용 운영 매뉴얼** (화면 순서대로) |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | 계정 연결·배포·도메인 (승인 후 진행) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | 발행 스냅샷 구조, 데이터 모델, 보안 |
| [docs/FREE_TIER.md](docs/FREE_TIER.md) | 무료 제공량, 경고 단계, 실측 사용량 |
| [docs/SEO_AI_SEARCH.md](docs/SEO_AI_SEARCH.md) | 검색·AI 검색 정책, 구조화 데이터, 검수 방법 |
| [docs/REGISTRATION_CHECKLIST.md](docs/REGISTRATION_CHECKLIST.md) | 인터넷신문 등록 준비 |
| [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md) | 백업·복구·영구 삭제 절차 |
| [docs/TEST_REPORT.md](docs/TEST_REPORT.md) | T01~T28 검수 결과 |
| [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) | 구현 계획·기술 위험 |

## 상태 요약 (2026-11-26)

**완료·로컬 검증**: 독자 화면 전체, 편집국 14개 화면, 사진 압축·업로드, 리비전 분리·동결, 발행 작업(배치·롤백·재조정·순서 역전 방지), SEO/JSON-LD/사이트맵/RSS/robots, 내부 검색, 백업·복원, RLS. 시험: vitest 56, Playwright 30, lint·typecheck·build 통과.

**미검증(계정 미연결)**: 실제 GitHub Actions → Vercel 자동 발행, 운영 도메인 리다이렉트·색인, Lighthouse·검색 도구 검증. 자세한 목록은 `docs/TEST_REPORT.md` 5절과 `docs/DEPLOYMENT.md`.

**운영 전에 발행인이 정해 주실 것**: 제호·영문명, 도메인, 발행인·편집인·발행소·연락처·청소년보호책임자, 업무용 이메일, AI 학습 크롤러 허용 여부(기본 차단), Vercel Hobby 의 비상업 조건 해당 여부 확인(Vercel 지원팀 문의), 계정 소유자(발행인 명의).
