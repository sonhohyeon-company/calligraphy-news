# 백업·복구 절차

> 대상: 기술 관리자 (편집국 화면에는 백업 기능이 없다. docs/EDITOR_GUIDE.md 16장)
> Supabase Free 는 자동 백업을 보장하지 않는다고 가정한다. 백업은 직접 받는다.

## 1. 무엇이 어디에 있나

| 자료 | 위치 | 백업 방법 |
|---|---|---|
| 기사·리비전·사진 기록·분류·작성자·설정·발행 작업 | Supabase PostgreSQL | 아래 2~4장 |
| 압축 사진 파일 (웹용 파생본) | Supabase Storage 비공개 버킷 `media` | 아래 2~4장 |
| 공개 스냅샷 (`content/published/`, `public/media/`, `public/release.json`) | GitHub 비공개 저장소 | Git 이력 자체가 백업. 저장소를 주기적으로 로컬에 `git clone --mirror` |
| 소스 코드·DB 마이그레이션 | GitHub 비공개 저장소 | 같음 |
| 작품 원본 사진 | 발행인 개인 장치 | 웹에 올리지 않음. 발행인이 별도 보관 |
| 로그인 계정 (Supabase Auth) | Supabase | 백업·복원 대상 아님. 다시 만든다 (5장) |

## 2. 편집국 화면 백업

없앴다 (2026-11-28, 발행인 결정). 백업은 4장의 주간 자동 백업과 3장의 명령줄 백업으로 한다.

## 3. 명령줄 백업 (`npm run backup`)

```bash
npm run backup -- backups/2026-11-26      # 폴더 생략 시 backups/YYYY-MM-DD
```

- `scripts/backup.ts`, 서비스 키 필요 (`.env.local` 또는 환경변수 `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`)
- 표 9개를 1000행씩 전부 읽음: site_settings, categories, authors, media, articles, article_revisions, release_jobs, profiles, audit_logs
- 사진 파일을 내려받고 **sha256 을 계산해 파일 이름(해시)과 대조**. 다르면 백업 실패로 멈춤
- 결과: `<폴더>/backup.json` (+ `checksums`) 과 `<폴더>/media/`
- `backups/` 는 `.gitignore` 대상 (저장소에 올리지 않음)

## 4. 주간 자동 백업 (GitHub Actions)

`.github/workflows/backup.yml`

- 매주 월요일 03:00 KST (`cron: '0 18 * * 0'`) 와 수동 실행(`workflow_dispatch`)
- `scripts/backup.ts` 실행 → Actions artifact 로 업로드, **보관 14일**
- 필요한 저장소 비밀값: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
- 비용 영향: 개인 비공개 저장소의 Actions 실행 시간과 artifact 저장 용량(GitHub Free 는 Packages 와 합쳐 소량, 2026-11 기준 약 500MB — 계정 설정의 Billing 에서 재확인)을 쓴다. 사진이 늘면 보관 기간을 줄이거나 이 워크플로를 끄고 2장 방식만 쓴다.
- artifact 는 임시 보관이다. 발행인 또는 기술 관리자가 내려받아 따로 보관한다.
- **암호화 (2026-11-29)**: 저장소가 공개라 artifact 를 GitHub 로그인한 누구나 내려받을 수 있다. 그래서 백업은 `backup.tgz.enc`(AES-256, 암호 `BACKUP_PASSPHRASE`)로만 올린다. 저장소 Settings → Secrets and variables → Actions 에 `BACKUP_PASSPHRASE` 가 없으면 올리지 않고 실패한다. 암호를 잃어버리면 백업을 풀 수 없으니 따로 적어 둔다.
- 푸는 법 (내려받은 zip 안의 `backup.tgz.enc`):
  ```
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in backup.tgz.enc -out backup.tgz   # 암호 입력
  tar -xzf backup.tgz            # → weekly/ 폴더
  npm run restore -- weekly      # 확인 후 --yes
  ```

## 5. 복원 (`npm run restore`)

대상: 새 Supabase 프로젝트, 또는 `supabase db reset` 으로 초기화한 DB. 운영 DB 에 덮어쓰기 전에 반드시 최신 백업을 하나 더 받는다.

```bash
# 1) 대상 확인 (아무것도 바꾸지 않고 대상 주소만 출력)
npm run restore -- backups/2026-11-26
# 2) 실행 (폴더 또는 편집국에서 받은 zip 모두 가능)
npm run restore -- backups/2026-11-26 --yes
npm run restore -- ~/Downloads/calligraphy-news-full-backup-2026-11-26.zip --yes
```

`scripts/restore.ts` 동작:

1. 마이그레이션이 먼저 적용되어 있어야 한다 (`supabase db push` 또는 `supabase db reset`).
2. 사진 파일을 `media` 버킷에 `upsert` 로 올린다.
3. 대상에 같은 주소(slug)의 다른 id 분류·작성자(초기 seed 등)가 있으면, 기사에서 쓰이지 않는 경우에만 지운다. 쓰이고 있으면 멈춘다 → 빈 프로젝트에 복원할 것.
4. categories → authors(`user_id` 비움) → media(`created_by` 비움) 순서로 upsert.
5. articles 는 리비전 포인터(`draft_revision_id`, `published_revision_id`)와 `created_by` 를 비운 채 넣고, 리비전을 넣은 뒤 포인터를 다시 연결한다 (순환 참조).
6. article_revisions 는 **새로 넣기만** 한다. 이미 있는 리비전은 건너뛴다 — 동결(발행)된 리비전은 DB 트리거가 수정을 막기 때문.
7. site_settings upsert (`updated_by` 비움).
8. 복원하지 않는 것: 로그인 계정(auth.users), profiles, release_jobs 이력, audit_logs. (CLI 백업 파일에는 profiles·audit_logs 가 들어 있어 참고용으로 볼 수 있다)

복원 후 할 일:

1. Supabase 대시보드 → Authentication 에서 편집인 계정을 만든다 (공개 회원가입은 꺼져 있음).
2. SQL Editor 에서 권한을 연결한다.

```sql
-- 새로 만든 계정의 id 확인
select id, email from auth.users;
-- 편집 권한 부여 (발행인 = admin, 기자 = editor)
insert into public.profiles (user_id, display_name, role)
values ('<위에서 확인한 id>', '발행인', 'admin');
```

3. 편집국 ‘작성자(기자) 관리’에서 본인 작성자에 ‘내 계정의 기본 작성자로 연결’을 체크하고 저장한다 (`authors.user_id` 를 비웠기 때문).
4. 편집국 ‘신문사 정보 → 신문 이름·소개’에서 ‘저장하고 독자 화면에 반영’을 눌러 DB 기준으로 공개 스냅샷을 다시 만든다. 발행 작업이 현재 공개 기사 전체를 다시 쓰고 `release.json` 을 확인한다.

## 6. 장애별 복구

### Supabase 무료 프로젝트 일시정지 (약 7일 활동 없음)

- 독자 영향 없음: 공개 화면은 Vercel 정적 파일만 쓰고 Supabase 를 부르지 않는다.
- 편집국에는 ‘저장소가 일시 중지되었습니다. 복구 후 다시 시도하세요.’ 가 나온다.
- 복구: Supabase 대시보드 → 프로젝트 → Restore(재개). 몇 분 뒤 편집국 사용 가능.
- 재개가 안 되거나 프로젝트를 잃었으면: 새 프로젝트 → 마이그레이션 적용 → 5장 복원 → 환경변수(Vercel·GitHub 비밀값) 교체.

### Vercel 무료 한도 소진

- 사이트 접근이 제한될 수 있다. 무료 플랜에 무중단은 약속되지 않는다.
- 소스·공개 스냅샷은 GitHub 에 모두 있으므로 자료 손실은 없다.
- 선택지(발행인이 결정): 다음 달 한도 초기화까지 대기 / 유료 전환(결제 승인 필요) / 다른 호스팅으로 이전. 여러 계정을 만들어 한도를 우회하지 않는다. Cloudflare 는 쓰지 않는다.

### 발행은 됐는데 편집국에 ‘실패’ 또는 ‘독자 화면 반영 확인 중’ 으로 남음

- `/admin/releases` → ‘배포 상태 다시 확인’. 발행 스크립트가 운영 `/release.json` 의 release ID 와 작업을 비교해 DB 를 확정한다 (최근 7일 실패 작업 포함).

## 7. 기사 완전 삭제 (법적 요청 등)

‘발행 취소’와 ‘영구 삭제’는 DB 와 새 배포에서만 지운다. 아래에는 남을 수 있다. 필요할 때만, 발행인 승인 후 기술 관리자가 진행한다.

1. **Git 이력** (`content/published/articles/<slug>.json`, 그 기사만 쓰던 `public/media/<hash>.*`)
   ```bash
   git clone --mirror <저장소> repo.git && cd repo.git
   git filter-repo --invert-paths \
     --path content/published/articles/<slug>.json \
     --path public/media/<hash>.webp
   git push --force --mirror   # 강제 푸시: 협업자 모두 다시 clone 해야 함
   ```
   GitHub 의 캐시된 커밋·포크는 GitHub 지원 요청으로 정리.
2. **이전 Vercel 배포**: 예전 배포 URL 로 여전히 열릴 수 있다. Vercel 대시보드 → Deployments 에서 해당 기사가 포함된 이전 배포를 삭제한다. (Deployment Protection 으로 미리보기 URL 접근을 막아 두는 것을 권장)
3. **Supabase**: 영구 삭제 후 쓰이지 않는 사진은 사진 보관함에서 ‘지우기’ (Storage 파일 삭제는 발행인 권한).
4. **검색엔진**: Google Search Console ‘삭제(Removals)’ 요청, Bing Webmaster Tools 의 콘텐츠 삭제 도구, 네이버 서치어드바이저 또는 네이버 고객센터의 삭제 요청. 검색엔진 캐시가 즉시 사라진다고 약속하지 않는다.
5. **백업 파일**: 보관 중인 백업 zip·artifact 에도 남는다. 보관 정책에 따라 해당 백업을 폐기하거나 기록해 둔다.

## 8. 정기 복원 시험 (분기 1회 권장)

로컬 Docker 에서 운영 DB 를 건드리지 않고 시험한다.

```bash
npx supabase start
npm run backup -- backups/restore-test      # 운영 키로 받거나, 편집국 zip 사용
npx supabase db reset                         # 로컬 DB 초기화 (seed 포함)
# .env.local 이 로컬 Supabase 를 가리키는지 확인한 뒤
npm run restore -- backups/restore-test --yes
docker exec supabase_db_calligraphy-news psql -U postgres -tAc \
  "select (select count(*) from articles), (select count(*) from article_revisions), (select count(*) from media), (select count(*) from storage.objects where bucket_id='media')"
npm run dev                                   # 편집국에서 기사·사진 미리보기 확인
```

백업 직후의 개수와 비교해 같으면 통과. 결과를 docs/TEST_REPORT.md 에 적는다.

### 실제 시험 결과 (T14)

- 2026-11-26, 로컬 Supabase: 편집국에서 기사·사진 작성 → `npm run backup` → `supabase db reset` → `npm run restore -- <폴더> --yes`
- 백업 전: 기사 1, 리비전 1, 사진 기록 1, Storage 파일 3, 공개 상태 `draft`
- 복원 후: 기사 1, 리비전 1, 사진 기록 1, Storage 파일 3, 공개 상태 `draft` — **일치**
- release_jobs 이력 1건은 의도대로 복원하지 않음 (0건)
- 첫 시도에서 seed 분류와 slug 가 겹쳐 실패 → 3번 동작(쓰이지 않는 중복 항목 정리)을 추가한 뒤 통과
- 미검증: 운영 Supabase 프로젝트 대상 복원, GitHub Actions 주간 백업 실행 (외부 계정 미연결)
