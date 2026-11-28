# 배포·계정 연결 (DEPLOYMENT)

> 아래 모든 단계는 **발행인(또는 승인된 관리 주체) 명의 계정과 승인**이 필요하다. 이 저장소 작업에서는 어떤 외부 계정도 연결하지 않았다.
> 계정 소유자는 외주 개인이 아니라 발행인으로 둔다. 결제 수단 등록·유료 전환은 하지 않는다.

## 0. 미연결·미검증 항목 (2026-11-26 기준)

| 항목 | 상태 |
|---|---|
| Supabase 운영 프로젝트 생성·migration 적용 | 미연결 (로컬 Docker Supabase 로만 검증) |
| GitHub 비공개 저장소·Actions secrets·`publish.yml` 실제 실행 | 미검증 |
| Vercel 프로젝트·커밋→자동 배포·Deploy Hook | 미검증 (Hobby 비공개 저장소의 커밋 작성자 조건 확인 필요) |
| 운영 도메인·HTTPS·리다이렉트·`*.vercel.app` 처리 | 미검증 |
| **관리자 UI → 실제 운영 자동 발행 E2E** | **미검증.** `PUBLISH_MODE=local`(같은 `scripts/publish.ts`, 로컬 개발 서버 대상)로 작성→발행→수정→비공개→휴지통→복원 E2E 통과 |
| Vercel Hobby 의 등록 언론사·비상업 조건 허용 여부 | 미확인 (§9) |

## 1. Supabase (Free)

1. supabase.com 에서 발행인 계정으로 조직·프로젝트 생성 (Free, 지역은 독자와 가까운 `Northeast Asia (Seoul)` 권장). DB 비밀번호는 비밀번호 관리자에 보관
2. 로컬에서 migration 적용
   ```bash
   npx supabase login
   npx supabase link --project-ref <프로젝트-ref>
   npx supabase db push        # supabase/migrations/* 적용 (seed.sql 은 운영에 넣지 않는다)
   ```
3. Authentication 설정
   - Sign In / Providers → Email: **Allow new users to sign up = 끔** (공개 회원가입 금지)
   - Password: 최소 10자 이상, 문자+숫자(가능하면 대소문자·기호) 요구
   - MFA(TOTP) 사용 권장, 세션 만료 기본값 유지
   - URL Configuration: Site URL = 운영 도메인 (비밀번호 재설정 메일용). 무료 기본 메일 발송은 시간당 횟수 제한이 있으므로 재설정은 기술 관리자가 대시보드에서 처리하는 것을 기본으로 한다
4. 첫 편집인 계정: Authentication → Users → Add user (이메일·임시 비밀번호, Auto confirm) 후 SQL Editor 에서
   ```sql
   insert into public.profiles (user_id, display_name, role)
   select id, '발행인 이름', 'admin' from auth.users where email = '발행인@업무메일';
   -- 공개 작성자 프로필 (확인된 정보만)
   insert into public.authors (slug, public_name, title, verified_bio, user_id)
   select 'publisher', '발행인 공개 이름', '발행인 겸 편집인', '', id from auth.users where email = '발행인@업무메일';
   -- 분류는 편집국 /admin/categories 에서 만든다 (seed.sql 의 예시 참고)
   ```
   첫 로그인 후 비밀번호를 바꾸게 한다.
5. Storage: migration 이 비공개 `media` 버킷(3MiB, webp/jpeg/png)을 만든다. Public 으로 바꾸지 않는다
6. Project Settings → API 에서 URL, Publishable key, Service role(secret) key 를 확인. **service role 키는 GitHub Actions secret 과 (필요 시) 로컬 기술 관리자 PC 에만** 둔다. Vercel 에는 넣지 않는다

## 2. GitHub (개인 비공개 저장소)

1. 발행인 계정으로 private 저장소 생성 후 이 코드를 push (`main` 브랜치)
2. Settings → Secrets and variables → Actions

| 종류 | 이름 | 값 |
|---|---|---|
| secret | `SUPABASE_URL` | Supabase 프로젝트 URL |
| secret | `SUPABASE_SERVICE_ROLE_KEY` | service role 키 |
| secret | `VERCEL_DEPLOY_HOOK_URL` | Deploy Hook 방식일 때만 |
| variable | `SITE_URL` | `https://운영도메인` (확정 후) |
| variable | `SITE_INDEXING` | 발행인 승인 전 비워 둠, 승인 후 `allow` |
| variable | `DEPLOY_MODE` | 비움(Git 자동 배포) 또는 `hook` |
| variable | `PUBLISH_GIT_NAME` / `PUBLISH_GIT_EMAIL` | 발행 커밋 작성자 = 저장소 소유자 이름·이메일(또는 GitHub noreply) |

3. 편집국이 워크플로를 실행할 **fine-grained personal access token**
   - Resource owner: 저장소 소유자, Repository access: **이 저장소만**
   - Permissions: **Actions: Read and write** (그 외 없음)
   - 만료: 90일 이내로 설정하고 만료 2주 전 새 토큰 발급 → Vercel 환경변수 `GITHUB_PUBLISH_TOKEN` 교체 → 이전 토큰 폐기 (회전 기록은 운영 일지에)
4. Actions → `publish` 를 수동 실행(Run workflow)해 대기 작업이 없을 때 정상 종료되는지 먼저 확인
5. `ci.yml` 은 코드 push·PR 에서 lint/typecheck/test/build/verify 를 돌린다. `publish:` 로 시작하는 발행 커밋에서는 건너뛴다. `backup.yml` 은 매주 월 03:00 KST 백업 artifact(14일 보관)

## 3. Vercel (Hobby)

> 서버 함수 지역은 `vercel.json` 의 `regions: ["icn1"]`(서울)로 고정한다. Supabase 가 서울(ap-northeast-2)이라 기본값(미국 동부 iad1)이면 편집국 DB 호출마다 태평양을 오가 화면이 몇 초씩 느려진다 (2026-11-28 확인).

1. 발행인 계정으로 GitHub 저장소 Import (Framework: Next.js, 기본 빌드 명령)
2. Environment Variables (Production)

| 이름 | 비고 |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://운영도메인` |
| `SITE_INDEXING` | 승인 후 `allow` (Preview 환경에는 넣지 않는다) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | 편집국용 (공개해도 되는 값, RLS 로 보호) |
| `PUBLISH_MODE` | `github` |
| `GITHUB_PUBLISH_REPO` | `소유자/저장소` |
| `GITHUB_PUBLISH_TOKEN` | 위 fine-grained token (서버 전용, `NEXT_PUBLIC_` 금지) |
| `GITHUB_PUBLISH_REF` | `main` |
| `PUBLISH_VERIFY_URL` | 비우면 `NEXT_PUBLIC_SITE_URL` 사용 (발행 기록 화면의 운영 release 표시용) |

`SUPABASE_SERVICE_ROLE_KEY` 와 `VERCEL_DEPLOY_HOOK_URL` 은 Vercel 에 넣지 않는다 (CI 전용).

3. Deployment Protection: Preview 에 Vercel Authentication 적용. Preview 빌드는 `VERCEL_ENV=preview` 라 자동으로 noindex·robots 전체 차단

### 커밋 → 자동 배포 확인 (반드시 실제 계정에서)
1. `publish` 워크플로를 한 번 실행해 `publish: r…` 커밋이 push 되는지 확인
2. Vercel Deployments 에 그 커밋의 배포가 생기는지 확인. Hobby + 비공개 저장소는 **커밋 작성자가 Vercel 계정 소유자와 연결된 GitHub 사용자**가 아니면 배포가 막힐 수 있다 → `PUBLISH_GIT_NAME/EMAIL` 을 소유자로 설정
3. 자동 배포가 안 되면: Vercel Settings → Git → Deploy Hooks 에서 `main` 용 Hook 생성 → GitHub secret `VERCEL_DEPLOY_HOOK_URL`, variable `DEPLOY_MODE=hook`. 이중 배포를 막기 위해 Settings → Git → **Ignored Build Step** 에서 발행 커밋을 건너뛰게 한다:
   ```bash
   git log -1 --pretty=%s | grep -q '^publish:' && exit 0 || exit 1
   ```
   (exit 0 = 빌드 건너뜀. Hook 으로 시작된 배포에는 적용되지 않으므로 Vercel 문서로 동작을 다시 확인한다)
4. 한 릴리스에 자동 배포와 Hook 을 함께 쓰지 않는다

## 4. 도메인

1. 도메인 구매·갱신은 발행인 결정 (호스팅 무료와 별개 비용)
2. Vercel Domains 에 `example.kr` 과 `www.example.kr` 추가 → 하나를 기본으로, 다른 하나는 308 리다이렉트 (Vercel 설정). DNS 는 등록 업체에서 A/CNAME 설정 (Cloudflare 사용 안 함)
3. HTTPS 인증서 자동 발급 확인
4. `*.vercel.app` 운영 주소: `next.config.ts` 의 `redirects()` 가 **`VERCEL_ENV=production` 이고 운영 도메인이 설정된 경우에만** 운영 도메인으로 308 이동. Preview 주소는 이동하지 않는다
5. 도메인 확정 전에는 `NEXT_PUBLIC_SITE_URL` 을 비워 둔다 → 모든 페이지 noindex, robots 전체 차단 (창간 준비 상태)

## 4-1. 시험 운영 (도메인 없이 *.vercel.app 주소로, 검색 차단)

발행인 결정(2026-11-28): 정식 오픈 전 시험 운영 동안은 검색엔진이 가져가지 못하게 한다 (시험·더미 기사가 색인돼 중복·품질 점수가 깎이는 것을 막기 위해).

- `NEXT_PUBLIC_SITE_URL=https://<프로젝트>.vercel.app` (카카오톡 미리보기 그림·canonical 이 실제 주소를 가리키도록). 운영 주소가 *.vercel.app 이면 `redirects()` 는 이동하지 않는다 (자기 자신으로 무한 이동 방지)
- `SITE_INDEXING` 은 **넣지 않는다** → 모든 응답 `X-Robots-Tag: noindex, nofollow`, 모든 페이지 `<meta name="robots" content="noindex, nofollow">`, `robots.txt` 는 `Disallow: /` (2026-11-28 운영 설정 흉내 빌드로 세 가지 모두 확인)
- Search Console·네이버 서치어드바이저에 사이트를 등록하거나 사이트맵을 제출하지 않는다
- 정식 오픈: 도메인 연결 → `NEXT_PUBLIC_SITE_URL` 을 도메인으로 → 시험 기사 정리 → `SITE_INDEXING=allow` (5절)

## 5. 색인 허용

발행인이 ‘운영 도메인에서 검색 수집 허용’을 승인한 뒤에만 `SITE_INDEXING=allow` 를 Vercel(Production)과 GitHub variable 양쪽에 넣고 재배포한다. 조건은 `lib/env.ts` `indexingAllowed()` (승인 + HTTPS 도메인 + 샘플 아님 + Vercel production).

## 6. 배포 후 검수

```bash
SITE=https://example.kr
curl -s $SITE/release.json | head            # 최신 releaseId 가 발행 기록과 같은지
curl -sI $SITE/ | grep -i -E 'x-robots-tag|content-security|x-frame'
curl -s $SITE/robots.txt                      # 허용 전: Disallow: / , 허용 후: 그룹별 규칙 + Sitemap 절대 URL
curl -s $SITE/sitemap.xml | head -20          # https 운영 도메인 기준 URL
curl -s $SITE/news-sitemap.xml | head -20
curl -s $SITE/rss.xml | head -20
curl -sI $SITE/admin | grep -i -E 'location|x-robots'   # 로그인으로 이동 + noindex
curl -s -o /dev/null -w '%{http_code}\n' $SITE/articles/없는주소   # 404
curl -sI https://<프로젝트>.vercel.app/ | grep -i location          # 운영 도메인으로 308
curl -s https://<preview주소>/robots.txt                           # Disallow: /
```
편집국에서: 테스트 기사 발행 → ‘발행 완료’ → 실제 주소 열기 → 비공개 → 404 확인 → 휴지통.

## 7. 수동 배포 (비상·연동 준비용)

운영 완료 기준은 편집국 UI 에서의 자동 발행이다. 수동 배포는 연동 점검이나 비상 복구 때만:
```bash
SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… PUBLISH_MODE=github NEXT_PUBLIC_SITE_URL=https://example.kr \
  npx tsx scripts/publish.ts            # 대기 작업 처리 (git push 포함, 저장소 소유자 PC 에서)
npx tsx scripts/publish.ts --reconcile-only   # 배포는 됐는데 DB 확정이 안 된 경우만 바로잡기
```

## 8. 실패와 복구

| 상황 | 대응 |
|---|---|
| 발행 실패(빌드 오류·확인 시간 초과) | 기존 공개본 유지. 편집국 ‘발행 기록’에서 오류 확인 → ‘다시 시도’ |
| 배포는 됐는데 ‘독자 화면 반영 확인 중’에 멈춤 | ‘배포 상태 다시 확인’ (운영 release.json 과 비교해 확정). 30분 넘으면 실패 처리 후 재시도 가능 |
| Supabase 일시정지 | 독자 화면은 마지막 배포로 계속 제공. 대시보드에서 Restore → 편집국 재접속 |
| Vercel 한도 소진 | Hobby 는 초과 시 기능이 최대 30일 멈출 수 있다. 저장소(소스+`content/published`+`public/media`)와 도메인이 있으면 다른 정적 호스팅으로 옮길 수 있으나, 대체 서비스 선택은 발행인 결정 (Cloudflare 자동 대안 없음) |
| 긴급 비공개 | 편집국 ‘발행 취소’. 이미 배포된 이전 Vercel 배포 URL·검색엔진 캐시는 즉시 사라지지 않는다. 필요하면 Vercel 에서 이전 배포 삭제, Search Console ‘삭제’ 요청 |
| Git 이력에서 자료 제거 | 공개 스냅샷은 이력에 남는다. 법적 삭제 요청 시 기술 관리자가 `git filter-repo` 로 해당 파일 제거 후 강제 push, Vercel 이전 배포 삭제 (docs/BACKUP_RESTORE.md 참고) |

## 9. 운영 전 확인할 정책

- Vercel Hobby 는 개인·비상업 용도 요금제다. 광고 없는 등록 언론사 운영이 허용되는지 Vercel 이용약관과 지원팀 답변으로 확인하기 전에는 운영 배포를 확정하지 않는다. 불허되면 다른 선택지를 발행인에게 묻는다
- GitHub·Supabase·Vercel 무료 한도는 `docs/FREE_TIER.md` 의 날짜 기준 값이며 대시보드에서 다시 확인한다
