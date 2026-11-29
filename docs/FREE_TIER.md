# 무료 제공량과 사용량 관리 (FREE_TIER)

> 아래 수치는 **설계 참고치**이며 보장 한도가 아니다. 운영 시작 시 각 서비스 공식 페이지와 **실제 계정 대시보드**에서 다시 확인하고 이 문서를 갱신한다.
> Cloudflare 제품은 사용하지 않는다. 자동 비용 차단을 보장하지 않으며, 결제 수단을 등록하지 않는다.

## 1. 공식 문서 확인 결과 (2026-11-26, Vercel 은 2026-11-28 재확인: 갱신일 2026-11-12, 값 동일)

| 서비스 | 항목 | 공식 페이지 값 | 확인 |
|---|---|---|---|
| Vercel Hobby | Fast Data Transfer | 월 100GB | vercel.com/docs/plans/hobby (2026-11-12 갱신본) |
| Vercel Hobby | CDN Requests (요청) | 월 1,000,000 | 같은 페이지 |
| Vercel Hobby | Function Invocations | 월 1,000,000 | 같은 페이지 |
| Vercel Hobby | Fast Origin Transfer | 월 10GB | 같은 페이지 |
| Vercel Hobby | Active CPU / Provisioned Memory | 4 CPU-시간 / 360 GB-시간 | 같은 페이지 |
| Vercel Hobby | Image Transformations | 월 5,000 (이 프로젝트는 사용 안 함) | 같은 페이지 |
| Vercel Hobby | 배포 횟수 | 하루 100회 | 같은 페이지 |
| Vercel Hobby | 빌드 시간 | 배포당 45분 | vercel.com/docs/limits |
| Vercel Hobby | 함수 최대 실행 시간 | 300초 | vercel.com/docs/plans/hobby |
| Vercel Hobby | 런타임 로그 보관 | 1시간 | 같은 페이지 |
| Vercel Hobby | 한도 초과 시 | 대부분 30일이 지나야 다시 사용 가능 | hobby 페이지 |
| Vercel Hobby | 비상업 조건 | 이용약관 4절 “Hobby 요금제는 개인 또는 비상업적 용도로만 사용” (상업의 정의 문구는 약관에 없음) → 지원팀 확인 권장 | vercel.com/legal/terms (2026-11-28) |
| Supabase Free | DB | 500MB | supabase.com/pricing |
| Supabase Free | 파일 저장소 | 1GB (업로드 최대 50MB/파일) | 같은 페이지 |
| Supabase Free | 전송량 | 5GB + 캐시 5GB | 같은 페이지 |
| Supabase Free | 활성 프로젝트 | 2개 | 같은 페이지 |
| Supabase Free | 일시정지 | 1주(7일) 활동 없으면 일시정지 | 같은 페이지 |
| Supabase Free | 자동 백업 | 포함 안 됨 | 같은 페이지 |
| GitHub Free | 비공개 저장소 Actions 분·저장 용량 | 이번에 다시 확인하지 않음 | 계정 Billing 화면에서 확인 필요 |

## 2. 지시서 §7 설계 대책과 구현

| 서비스 | 제약 | 구현된 대책 |
|---|---|---|
| Vercel | 전송량 100GB | 정적 HTML + 사전 압축 이미지, `/media` 1년 immutable 캐시, 확대 이미지는 누를 때만 |
| Vercel | 요청 100만 | 공개 링크 prefetch 끔 (페이지당 약 30 → 12~14 요청), 외부 스크립트·폰트·분석 도구 없음 |
| Vercel | 요청 100만 (가장 먼저 차는 한도) | 제목·붓 글꼴은 빌드 때 쓰는 글자만 담은 파일 1개씩 (`scripts/build-fonts.ts`). 첫 방문 홈 요청 35 → 22회 (2026-11-29 실측) |
| Vercel | 함수·이미지 변환 | 공개 런타임 함수는 뉴스 사이트맵 하루 1회 재생성뿐. `/_next/image` 미사용, 공유 그림은 빌드 때 생성 |
| Supabase | DB 500MB | 텍스트 중심, 리비전 jsonb, 감사 기록 최소 |
| Supabase | 저장소 1GB | 브라우저 압축 파생본만 저장(원본 미저장), 해시 중복 제거, 미사용 사진 정리 화면 |
| Supabase | 전송 5+5GB | 독자는 Supabase 에 접근하지 않음. 발행 시 바뀐 사진만 내려받음 |
| Supabase | 7일 비활성 일시정지 | 독자 화면은 정적 스냅샷이라 영향 없음. 편집국은 ‘저장소가 일시 중지되었습니다’ 안내 → 대시보드에서 복구 |
| GitHub | Actions 사용량 | 발행할 때만 실행, CI 는 발행 커밋에서 건너뜀, 백업 artifact 14일 보관 |

## 3. 사용량 확인

편집국에는 사용량 화면을 두지 않는다 (2026-11-28 발행인 결정). Vercel·Supabase 대시보드에서 월 1회 직접 확인한다.

- Vercel: Usage 탭의 Fast Data Transfer·CDN Requests·Function Invocations
- Supabase: Storage 용량(1GB 중), Database 용량(500MB 중)

## 3-1. 공유 미리보기 그림 (카카오톡·문자·SNS)

`/og-default.jpg`(사이트 기본)와 `/og/articles/{주소}.jpg`(기사별)는 **빌드 때 한 번** 만들어 정적 파일로 둔다(`lib/seo/og-card.tsx`). 런타임 함수·이미지 변환을 쓰지 않으므로 Function Invocations·Image Transformations 한도와 무관하다. 기사 1건당 빌드 시간 약 0.2~0.5초, 파일 20~100KB.

## 4. 실측 (2026-11-26, 샘플 8건 정적 빌드, `next start`, Playwright, 압축 전송 기준)

측정: `node scripts/measure.mjs http://localhost:3400 / /articles/sample-contest-open`

| 페이지 | 요청 수 | 초기 전송량 | 내역 |
|---|---:|---:|---|
| 홈 (모바일·PC) | 14 | 약 200KB | 스크립트 144KB, 이미지 35KB, HTML 13KB, CSS 8KB |
| 기사 (공모전, 포스터 1장) | 12 | 약 187KB | 스크립트 146KB, 이미지 20KB, HTML 14KB, CSS 8KB |
| 검색 인덱스 (8건) | 1 | 2.3KB(gzip) | 원본 6.0KB |

목표(홈 600KB 이하, 기사 400KB 이하) 안이다. 실제 작품 사진은 샘플보다 크므로(본문용 100~220KB 목표) 운영 후 다시 측정한다. 로컬 측정이라 실제 CDN·모바일 네트워크 값과 다를 수 있다. Lighthouse 는 실행하지 않았다.

## 5. 예산 계산 (실측 반영, 가정)

- 하루 300명 × 3페이지 × 30일 = 월 27,000뷰
- 페이지당 약 0.2MB(실측) + 사진 여유 0.15MB = 0.35MB → **월 약 9.5GB**, 요청 약 13회 → **월 약 35만 회**
- 검색봇·확대 이미지·재배포·편집국 사용은 별도. Vercel(독자)과 Supabase(편집국·발행) 사용량을 섞지 않는다

## 6. 사진 저장량 증가 추정

기사 주 3건 × 52주 = 연 156건, 기사당 사진 3장 × 파생본 합계 평균 250KB → **연 약 117MB** (Supabase Storage 와 Git 저장소 `public/media` 양쪽에 비슷한 양). 확대본(최대 450KB)을 자주 만들면 늘어난다. DB·Git 이력·빌드 산출물은 별도.

## 7. 운영 주의

- Vercel Hobby 는 개인·비상업 요금제다. 등록 언론사 운영 허용 여부를 Vercel 공식 정책과 지원팀 답변으로 확인하기 전에는 무료 운영을 약속하지 않는다. 불허되면 대안 선택을 발행인에게 요청한다 (Cloudflare 자동 대안 없음)
- 무료 플랜에는 무중단 SLA 가 없다. 한도 소진 시 사이트 접근이 제한될 수 있다 → 저장소·도메인·스냅샷 백업으로 이전 가능하게 유지 (docs/DEPLOYMENT.md §8)
- 계정 소유자는 발행인. 월 1회 Vercel·Supabase 대시보드에서 사용량을 확인한다
