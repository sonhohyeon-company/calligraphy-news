// 로컬 개발용 더미 기사 넣기: 기존 기사·사진을 모두 지운 뒤, 편집국 화면(localhost:3300/admin)에 실제 사용자처럼 들어가
// 새 기사 쓰기 → 분류·제목·요약 → 본문 편집기 도구 막대로 문단·소제목·인용·목록·표·사진 → 사진 설명·권한 → 일정 → 출처 → 발행 까지 화면에서 입력한다.
// 인물·단체·행사는 모두 가상(출처 이름에 ‘(가상)’). 일정 날짜는 실행한 날 기준. 사진은 assets/codex/dummy/ (Codex 생성, 실제 작품 아님).
// 개발 서버(npm run dev -- -p 3300)를 켠 뒤 실행: npm run seed:dummy   (HEADED=1 이면 브라우저 창을 띄워 입력 과정을 보여 준다)
import fs from 'node:fs'
import { chromium, type Page } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'
import { presetFor } from '../lib/admin/presets'

if (!process.env.SUPABASE_SERVICE_ROLE_KEY && fs.existsSync('.env.local')) process.loadEnvFile('.env.local')
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const BASE = (process.env.PUBLISH_VERIFY_URL || 'http://localhost:3300').replace(/\/$/, '')
const LOGIN = { email: process.env.SEED_EDITOR_EMAIL || 'editor@example.com', password: process.env.SEED_EDITOR_PASSWORD || 'local-dev-password-1' }
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(URL)) throw new Error(`로컬 Supabase 에서만 실행합니다 (현재: ${URL || '없음'})`)
const IMG_DIR = 'assets/codex/dummy'
if (!fs.existsSync(IMG_DIR)) throw new Error(`${IMG_DIR}/ 더미 사진 폴더가 없습니다`)
const sb = createClient(URL, KEY, { auth: { persistSession: false } })

const DAY = 86400000
const now = Date.now()
const kst = (offset: number) => new Date(now + offset * DAY + 9 * 3600000)
const ymd = (offset: number) => kst(offset).toISOString().slice(0, 10)
/** 오늘 기준 날짜를 ‘12월 13일(토)’ 꼴로 */
const md = (offset: number) => {
  const d = kst(offset)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${'일월화수목금토'[d.getUTCDay()]})`
}

// ───────── 사진 (Codex 생성 이미지, 실제 작품·인물 아님) ─────────
// 작품: 작품명이 있으면 독자 화면에서 ‘작품’으로 다룬다(잘리지 않게 전체 표시). tr(석문)은 글자가 실제로 보이는 작품에만
type Img = { key: string; alt: string; caption: string; title?: string; artist?: string; tr?: string; style?: string; mat?: string; credit?: string; rights?: 'own' | 'unknown' }
const IMAGES: Img[] = [
  { key: 'hall', alt: '나무 바닥 전시실 흰 벽에 크기가 다른 먹 작품 다섯 점이 나란히 걸려 있다', caption: '정하윤 개인전 「먹과 여백」 두 번째 전시실', credit: '편집국 촬영' },
  { key: 'brush', alt: '대나무 붓을 쥔 손이 한지 위에 굵은 곡선 획을 긋고 있고 옆에 벼루가 놓여 있다', caption: '붓을 세워 획의 첫머리를 누르는 모습', credit: '편집국 촬영' },
  { key: 'poster1', alt: '위쪽에 남색 띠가 있고 한지 위에 굵은 먹 획 하나가 가로로 휘어 있는 세로형 포스터', caption: '제5회 한글 손글씨 공모전 포스터', credit: '한글손글씨연구회 제공' },
  { key: 'poster2', alt: '주황색 번짐 위에 먹으로 그린 커다란 원이 있는 세로형 포스터', caption: '전국 청소년 캘리그라피 공모전 포스터', credit: '먹빛교육재단 제공' },
  { key: 'draft', alt: '', caption: '', rights: 'unknown' }, // 초안 점검(설명·권한 없음) 확인용: 야외 체험 행사
  { key: 'art-bombit', alt: '흰 화선지에 ‘봄빛’ 두 글자를 위에서 아래로 굵게 쓰고 아래에 붉은 낙관을 찍은 세로 작품', caption: '', title: '봄빛', artist: '최윤슬', tr: '봄빛', style: '한글 정자', mat: '화선지에 먹, 35×105cm' },
  { key: 'art-yeobaek', alt: '흰 화선지 위쪽에 ‘여백’ 두 글자를 세로로 쓰고 아래를 비워 둔 작품', caption: '', title: '여백', artist: '한지우', tr: '여백', style: '한글 정자', mat: '화선지에 먹, 40×100cm' },
  { key: 'art-mulsori', alt: '가로로 긴 화선지에 ‘물소리’ 세 글자를 흐르듯 이어 쓴 작품', caption: '', title: '물소리', artist: '이도현', tr: '물소리', style: '한글 흘림', mat: '화선지에 먹, 120×50cm' },
  { key: 'moon', alt: '족자에 표구한 세로로 긴 화면에 옅은 원과 짧은 먹 획들이 위에서 아래로 흐르는 작품', caption: '', title: '달그림자', artist: '정하윤', mat: '한지에 먹, 족자' },
  { key: 'still', alt: '흰 바탕에 가늘고 긴 세로 획 다섯 개가 서 있고 오른쪽 아래에 붉은 인장이 찍힌 작품', caption: '', title: '고요', artist: '정하윤', mat: '한지에 먹, 60×60cm' },
  { key: 'wind', alt: '거친 한지 위에 굵은 가로 획 하나와 세로 획 두 개가 교차하는 작품', caption: '', title: '바람의 결', artist: '박서진', mat: '닥종이에 먹, 90×60cm' },
  { key: 'spring', alt: '옅은 먹 획이 가로로 흐르고 오른쪽 위에 분홍 매화 가지가 그려진 가로 작품', caption: '', title: '매화 바람', artist: '박서진', mat: '화선지에 먹·채색, 90×50cm' },
]

// ───────── 본문 도우미 ─────────
const p = (t: string) => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })
const h2 = (t: string) => ({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: t }] })
const ul = (...items: string[]) => ({ type: 'bulletList', content: items.map((t) => ({ type: 'listItem', content: [p(t)] })) })
const quote = (t: string) => ({ type: 'blockquote', content: [p(t)] })
const table = (head: string[], ...rows: string[][]) => ({
  type: 'table',
  content: [
    { type: 'tableRow', content: head.map((c) => ({ type: 'tableHeader', content: [p(c)] })) },
    ...rows.map((r) => ({ type: 'tableRow', content: r.map((c) => ({ type: 'tableCell', content: [p(c)] })) })),
  ],
})
const FIG = (k: string) => ({ type: 'figure', attrs: { mediaKey: k } })
const range = (a: number, b: number) => `${md(a)} ~ ${md(b)}`

// ───────── 기사 (ago: 오래된 기사부터 먼저 쓴다) ─────────
type State = 'public' | 'draft' | 'withdrawn' | 'trashed' | 'public-edited'
type Spec = {
  slug: string
  state?: State // 기본 public
  ago: number // 처음 발행(또는 작성)한 날: 오늘로부터 며칠 전
  type: 'news' | 'interview' | 'column' | 'contest' | 'exhibition' | 'artwork'
  cat: 'contests' | 'exhibitions' | 'artists' | 'columns' | 'education'
  title: string
  subtitle?: string
  summary: string
  keyPoints?: string[]
  body: unknown[]
  photos?: string[]
  rep?: string
  event?: { name: string; organizer: string; start: number; end: number; deadline?: string; venue: string; target: string }
  source: string // 출처 이름 (가상 표시는 자동으로 붙음)
  original?: string
  corrections?: { ago: number; reason: string; content: string }[]
  tags: string[]
  memo?: string
  editedTitle?: string
}

const SPECS: Spec[] = [
  // ── 전시·행사 ──
  {
    slug: 'exhibition-meok-yeobaek', ago: 1, type: 'exhibition', cat: 'exhibitions',
    title: '먹과 여백 사이를 걷다… 정하윤 개인전 「먹과 여백」',
    subtitle: '30년 붓글씨를 정리한 신작 40점, 세 개의 방에 나눠 걸어',
    summary: '캘리그라피 작가 정하윤의 개인전 「먹과 여백」이 가람아트홀 제1전시실에서 열리고 있다. 신작 40점을 크기와 여백에 따라 세 공간으로 나눠 걸었다.',
    keyPoints: [`기간: ${range(-6, 15)} (월요일 휴관)`, '장소: 가람아트홀 제1전시실, 관람료 무료', '매주 토요일 오후 2시 작가와의 대화'],
    photos: ['hall', 'moon'], rep: 'hall',
    event: { name: '정하윤 개인전 「먹과 여백」', organizer: '가람아트홀', start: -6, end: 15, venue: '가람아트홀 제1전시실', target: '누구나 (관람료 무료)' },
    source: '가람아트홀 전시 안내', original: '전시장 현장 취재, 작가 인터뷰', tags: ['개인전', '정하윤'],
    body: [
      p(`캘리그라피 작가 정하윤의 개인전 「먹과 여백」이 ${md(-6)}부터 가람아트홀 제1전시실에서 열리고 있다. 지난 3년 동안 쓴 신작 40점을 처음 공개하는 자리다.`),
      h2('세 개의 방, 세 가지 여백'),
      p('전시장은 세 공간으로 나뉜다. 첫 방에는 한 글자를 크게 쓴 작품을, 둘째 방에는 시 한 편을 세로로 내려 쓴 족자를, 마지막 방에는 글자보다 빈 종이가 더 넓은 소품을 걸었다.'),
      quote('“글씨를 쓰는 시간보다 종이를 바라보는 시간이 더 길었습니다. 어디를 비워 둘지 정하는 게 제 작업의 절반이에요.” — 정하윤 작가'),
      FIG('moon'),
      p('둘째 방의 「달그림자」는 족자 한가운데 옅은 원 하나를 두고 짧은 획들을 위에서 아래로 흘렸다. 가까이 서면 획이, 멀리 서면 원이 먼저 보인다.'),
      h2('관람 안내'),
      table(['항목', '내용'], ['기간', `${range(-6, 15)} (월요일 휴관)`], ['시간', '오전 10시 ~ 오후 6시'], ['장소', '가람아트홀 제1전시실'], ['관람료', '무료'], ['작가와의 대화', '매주 토요일 오후 2시']),
    ],
  },
  {
    slug: 'exhibition-hanbit-members', ago: 3, type: 'exhibition', cat: 'exhibitions',
    title: '회원 52명이 한 벽에… 한빛캘리그라피회 정기 회원전 「계절을 쓰다」',
    summary: `한빛캘리그라피회가 ${md(17)}부터 일주일 동안 한빛문화센터 2층 갤러리에서 정기 회원전을 연다. 올해 주제는 ‘계절을 쓰다’다.`,
    photos: ['moon'], rep: 'moon',
    event: { name: '한빛캘리그라피회 정기 회원전 「계절을 쓰다」', organizer: '한빛캘리그라피회', start: 17, end: 23, venue: '한빛문화센터 2층 갤러리', target: '누구나 (관람료 무료)' },
    source: '한빛캘리그라피회 보도자료', tags: ['회원전', '단체전'],
    body: [
      p(`한빛캘리그라피회가 ${range(17, 23)} 한빛문화센터 2층 갤러리에서 정기 회원전 「계절을 쓰다」를 연다. 회원 52명이 한 점씩 내 모두 52점을 건다.`),
      h2('봄·여름·가을·겨울을 고른 낱말'),
      p('회원들은 계절을 나타내는 낱말이나 시구를 하나씩 골라 썼다. 붓글씨뿐 아니라 펜과 마카로 쓴 작품도 함께 걸린다.'),
      ul('개막식: 첫날 오후 3시', '체험: 주말마다 ‘내 이름 붓으로 쓰기’', '관람료: 무료'),
      p('준비위원장 김나래 씨는 “처음 붓을 잡은 회원부터 20년 넘게 쓴 회원까지 한자리에 모였다”며 “같은 계절을 얼마나 다르게 쓰는지 비교해 보는 재미가 있을 것”이라고 말했다.'),
    ],
  },
  {
    slug: 'exhibition-vertical-poems', ago: 5, type: 'exhibition', cat: 'exhibitions',
    title: '시를 세로로 읽는 법… 새해 첫 시화전 「세로로 쓴 시」',
    summary: `시인 12명의 시를 캘리그라피 작가 12명이 세로로 옮겨 쓴 시화전이 ${md(35)}부터 은행나무도서관 전시실에서 열린다.`,
    photos: ['spring'], rep: 'spring',
    event: { name: '시화전 「세로로 쓴 시」', organizer: '은행나무도서관', start: 35, end: 50, venue: '은행나무도서관 1층 전시실', target: '누구나 (관람료 무료)' },
    source: '은행나무도서관 행사 안내', tags: ['시화전', '도서관'],
    body: [
      p(`시인 12명의 시를 캘리그라피 작가 12명이 세로로 옮겨 쓴 시화전 「세로로 쓴 시」가 ${range(35, 50)} 은행나무도서관 1층 전시실에서 열린다.`),
      p('시인과 작가가 한 쌍씩 짝을 이뤘다. 작가들은 시를 미리 받아 몇 달 동안 읽은 뒤 줄을 바꿀 자리와 띄어 쓸 자리를 시인과 함께 정했다.'),
      h2('시집 옆에 건 작품'),
      p('도서관은 작품마다 해당 시집을 함께 놓는다. 관람객이 작품을 보고 바로 시집을 펼쳐 원래 줄 바꿈과 비교해 볼 수 있게 했다.'),
      table(['항목', '내용'], ['기간', range(35, 50)], ['장소', '은행나무도서관 1층 전시실'], ['참여', '시인 12명, 캘리그라피 작가 12명'], ['관람료', '무료']),
    ],
  },
  {
    slug: 'festival-handwriting-12th', ago: 42, type: 'exhibition', cat: 'exhibitions',
    title: '붓 하나로 보낸 이틀… 제12회 손글씨 한마당 축제 마무리',
    summary: '시민 2천여 명이 찾은 제12회 손글씨 한마당 축제가 이틀 일정을 마치고 막을 내렸다. 가장 긴 줄은 ‘가훈 써 주기’ 천막 앞이었다.',
    photos: ['brush'], rep: 'brush',
    event: { name: '제12회 손글씨 한마당 축제', organizer: '손글씨한마당 조직위원회', start: -45, end: -44, venue: '시민공원 야외광장', target: '누구나' },
    source: '손글씨한마당 조직위원회 결과 자료', original: '행사장 현장 취재', tags: ['축제', '체험'],
    body: [
      p('제12회 손글씨 한마당 축제가 시민공원 야외광장에서 이틀 동안 열렸다. 조직위원회는 이틀 동안 시민 2천여 명이 행사장을 찾았다고 밝혔다.'),
      h2('가장 긴 줄은 ‘가훈 써 주기’'),
      p('작가 20명이 시민이 불러 주는 가훈이나 좌우명을 그 자리에서 써 주는 천막 앞에는 이틀 내내 줄이 이어졌다. 한 사람이 하루 60장 넘게 썼다.'),
      ul('붓 잡는 법 10분 강좌: 회차마다 30명', '어린이 이름 쓰기: 400여 명 참여', '작가 시연: 하루 두 차례'),
      p('조직위원회는 내년에도 같은 장소에서 축제를 열 계획이다.'),
    ],
  },
  {
    slug: 'review-five-speeds', ago: 4, type: 'news', cat: 'exhibitions',
    title: '[전시 리뷰] 다섯 점의 먹, 다섯 개의 속도',
    summary: '「먹과 여백」 전 두 번째 방에 걸린 다섯 점은 획의 속도가 모두 다르다. 천천히 본 사람만 알아차리는 차이다.',
    photos: ['still'],
    source: '가람아트홀 전시 관람', original: '기자 관람 후 작성', tags: ['전시 리뷰', '정하윤'],
    body: [
      p('정하윤 개인전 「먹과 여백」의 두 번째 방에는 크기가 다른 작품 다섯 점이 한 줄로 걸려 있다. 처음 보면 비슷한 먹 획들이지만, 획 끝을 따라가 보면 다섯 점의 속도가 모두 다르다.'),
      h2('가장 느린 획'),
      p('「고요」의 세로 획 다섯 개는 붓을 거의 멈춘 채 내려 그었다. 획 가장자리에 먹이 번진 자국이 고르게 남아 있다. 서두르지 않았다는 증거다.'),
      FIG('still'),
      h2('가장 빠른 획'),
      p('맨 끝 작품은 반대다. 획이 지나간 자리에 갈라진 붓 자국, 이른바 비백이 길게 남았다. 먹이 종이에 스밀 틈도 주지 않고 지나갔다는 뜻이다.'),
      p('다섯 점을 왼쪽부터 차례로 보면 느림에서 빠름으로 넘어가는 하나의 악보처럼 읽힌다. 전시는 이달 중순까지 이어진다.'),
    ],
  },
  {
    slug: 'draft-year-end-gallery', state: 'draft', ago: 0, type: 'news', cat: 'exhibitions',
    title: '연말 손글씨 체험 행사 사진 기사 (작성 중)',
    summary: '',
    photos: ['draft'],
    source: '현장 사진', tags: [], memo: '사진 설명·게재 권한 확인 후 발행',
    body: [p('야외 체험 행사장에서 시민들이 붓글씨를 쓰고 있다.'), FIG('draft')],
  },

  // ── 공모전 ──
  {
    slug: 'contest-hangeul-5th', ago: 12, type: 'contest', cat: 'contests',
    title: '제5회 한글 손글씨 공모전, 붓·펜 두 부문 작품 접수',
    subtitle: '주제는 ‘우리 동네 말’… 대상 상금 200만 원',
    summary: `한글손글씨연구회가 ‘우리 동네 말’을 주제로 제5회 한글 손글씨 공모전 작품을 ${md(13)}까지 받는다. 나이와 경력에 관계없이 누구나 낼 수 있다.`,
    keyPoints: [`접수: ${range(-12, 13)} 오후 6시 (온라인)`, '부문: 붓 / 펜·마카, 출품료 없음', '시상: 대상 1명 상금 200만 원 등 32명'],
    photos: ['poster1'], rep: 'poster1',
    event: { name: '제5회 한글 손글씨 공모전', organizer: '한글손글씨연구회', start: -12, end: 13, deadline: `${md(13)} 오후 6시까지 (온라인 접수)`, venue: '온라인 접수 (연구회 누리집)', target: '누구나 (나이·경력 제한 없음)' },
    source: '한글손글씨연구회 공모 요강', tags: ['공모전', '한글'],
    corrections: [{ ago: 5, reason: '접수 마감 시각 바로잡음', content: '접수 마감 시각을 ‘자정’에서 ‘오후 6시’로 바로잡았습니다.' }],
    body: [
      p(`한글손글씨연구회가 제5회 한글 손글씨 공모전 작품을 ${md(13)} 오후 6시까지 받는다. 올해 주제는 ‘우리 동네 말’이다.`),
      h2('주제와 부문'),
      ul('주제: 우리 동네 말 — 사투리, 가게 이름, 골목 이름처럼 동네에서 듣는 말', '붓 부문: 화선지 반절(35×135cm) 이하', '펜·마카 부문: A3 이하'),
      h2('시상'),
      table(['상', '인원', '상금'], ['대상', '1명', '200만 원'], ['최우수상', '2명', '각 100만 원'], ['우수상', '4명', '각 50만 원'], ['입선', '25명', '상장']),
      h2('접수 방법'),
      p('작품을 사진으로 찍어 연구회 누리집 접수 화면에 올리면 된다. 1차 심사를 통과한 사람만 원본을 우편으로 보낸다. 출품료는 없다.'),
      p(`결과는 ${md(30)} 연구회 누리집에 발표한다.`),
    ],
  },
  {
    slug: 'contest-youth', ago: 2, type: 'contest', cat: 'contests',
    title: '중·고등학생 대상 전국 청소년 캘리그라피 공모전, 다음 달 접수',
    summary: `먹빛교육재단이 전국 중·고등학생을 대상으로 한 캘리그라피 공모전 작품을 ${md(10)}부터 ${md(45)}까지 받는다. 디지털 부문이 새로 생겼다.`,
    photos: ['poster2'], rep: 'poster2',
    event: { name: '전국 청소년 캘리그라피 공모전', organizer: '먹빛교육재단', start: 10, end: 45, deadline: `${md(45)}까지 (학교 단위 또는 개인 접수)`, venue: '온라인 접수 (재단 누리집)', target: '전국 중·고등학생' },
    source: '먹빛교육재단 공모 안내', tags: ['공모전', '청소년'],
    body: [
      p(`먹빛교육재단이 전국 중·고등학생을 대상으로 ‘전국 청소년 캘리그라피 공모전’을 연다. 접수는 ${range(10, 45)}다.`),
      h2('주제: ‘나에게 하는 말’'),
      p('스스로에게 해 주고 싶은 말을 한 문장으로 골라 쓰면 된다. 올해는 태블릿으로 쓴 작품을 받는 디지털 부문이 처음 생겼다.'),
      table(['부문', '규격'], ['붓', '화선지 반절 이하'], ['펜·마카', 'A3 이하'], ['디지털', '2000×3000 픽셀 이상 이미지']),
      h2('시상'),
      ul('대상 1명: 상장, 장학금 100만 원', '금상 3명: 상장, 장학금 각 50만 원', '지도교사상: 수상 학생의 지도교사'),
      p('수상작은 재단 누리집과 3월 수상작 전시회에서 공개한다.'),
    ],
  },
  {
    slug: 'contest-greeting-card', ago: 20, type: 'contest', cat: 'contests',
    title: '연하장에 쓸 한 줄… 손글씨 연하장 공모 이번 주 마감',
    summary: `은행나무도서관이 새해 인사말을 손글씨로 쓴 연하장을 ${md(2)}까지 받는다. 뽑힌 10점은 도서관 연하장으로 인쇄된다.`,
    event: { name: '손글씨 연하장 공모', organizer: '은행나무도서관', start: -20, end: 2, deadline: `${md(2)}까지 도서관 방문 또는 우편`, venue: '은행나무도서관 1층 안내데스크', target: '도서관 회원 누구나' },
    source: '은행나무도서관 공지', tags: ['공모전', '연하장'],
    body: [
      p(`은행나무도서관이 새해 인사말을 손글씨로 쓴 연하장을 ${md(2)}까지 받는다.`),
      ul('크기: 엽서(10×15cm)', '도구: 붓·펜·마카 모두 가능', '한 사람당 2점까지'),
      p('뽑힌 작품 10점은 도서관 연하장 1천 장으로 인쇄해 이용자에게 나눠 준다. 작품을 낸 사람 모두에게 엽서 세트를 준다.'),
    ],
  },
  {
    slug: 'contest-family', ago: 70, type: 'contest', cat: 'contests',
    title: '가족이 함께 쓰는 가훈… 가족 손글씨 대회 참가 가족 모집',
    summary: '가족이 함께 가훈이나 좌우명을 써서 내는 가족 손글씨 대회가 참가 가족을 모집한다.',
    event: { name: '가족 손글씨 대회', organizer: '한빛문화재단', start: -70, end: -40, deadline: '접수 마지막 날 자정까지', venue: '온라인 접수', target: '2명 이상 가족' },
    source: '한빛문화재단 공지', tags: ['공모전', '가족'],
    body: [
      p('한빛문화재단이 가족이 함께 가훈이나 좌우명을 써서 내는 가족 손글씨 대회를 연다.'),
      ul('참가: 2명 이상 가족 (나이 제한 없음)', '작품: 가족이 한 글자 이상씩 나눠 쓴 작품 1점', '시상: 으뜸 가족 1팀 등 20팀'),
      p('작품을 쓰는 모습을 담은 사진 한 장을 함께 내야 한다.'),
    ],
  },
  {
    slug: 'contest-4th-results', ago: 6, type: 'news', cat: 'contests',
    title: '제4회 한글 손글씨 공모전 대상에 최윤슬 「봄빛」',
    subtitle: '두 글자 사이 긴 여백… 심사위원 “쓰지 않은 자리까지 읽힌다”',
    summary: '제4회 한글 손글씨 공모전 대상은 ‘봄빛’ 두 글자를 세로로 쓴 최윤슬의 「봄빛」이 받았다. 최우수상은 한지우의 「여백」과 이도현의 「물소리」다.',
    photos: ['art-bombit', 'art-yeobaek'], rep: 'art-bombit',
    source: '한글손글씨연구회 심사 결과 발표', original: '심사위원장 전화 인터뷰', tags: ['공모전', '수상작'],
    body: [
      p('제4회 한글 손글씨 공모전 대상은 최윤슬의 「봄빛」에 돌아갔다. ‘봄빛’ 두 글자를 세로로 쓰면서 두 글자 사이를 길게 비웠다.'),
      p('윗글자는 넓게 펼치고 아랫글자는 길게 내려썼다. 같은 붓으로 쓴 두 글자에서 서로 다른 속도가 느껴진다는 평을 받았다.'),
      h2('최우수상 「여백」·「물소리」'),
      p('한지우의 「여백」은 종이 위쪽에만 글씨를 두고 아래를 통째로 비웠다. 심사위원장은 “쓰지 않은 자리까지 작품으로 읽힌다”고 평했다.'),
      FIG('art-yeobaek'),
      table(['상', '작가', '작품'], ['대상', '최윤슬', '「봄빛」'], ['최우수상', '한지우', '「여백」'], ['최우수상', '이도현', '「물소리」'], ['우수상', '4명', '연구회 누리집 참고']),
      p('수상작 32점은 다음 달 연구회 전시실에서 한 달 동안 전시된다.'),
    ],
  },
  {
    slug: 'contest-checklist', ago: 9, type: 'news', cat: 'contests',
    title: '공모전에 내기 전 꼭 확인할 다섯 가지',
    summary: '규격, 낙관, 출품 이력, 사진, 마감 시각. 좋은 작품도 이 다섯 가지를 놓치면 심사에 오르지 못한다.',
    source: '공모전 심사위원 3명 인터뷰', original: '심사위원 인터뷰', tags: ['공모전', '출품 안내'],
    body: [
      p('공모전 심사위원들은 해마다 작품이 아니라 서류 때문에 떨어지는 출품작이 적지 않다고 말한다. 심사위원 세 명에게 출품 전에 꼭 확인할 것을 물었다.'),
      h2('규격: ‘이하’인지 ‘정확히’인지'),
      p('‘반절 이하’는 그보다 작아도 되지만 ‘반절’이라고만 적혀 있으면 크기를 맞춰야 한다. 표구한 크기인지 종이 크기인지도 요강에서 확인한다.'),
      h2('낙관과 이름'),
      p('작품 앞면에 이름을 쓰지 말라는 공모전이 많다. 낙관을 찍어도 되는지 요강을 먼저 본다.'),
      h2('출품 이력'),
      p('다른 공모전에서 상을 받은 작품은 대부분 낼 수 없다. 비슷한 작품을 다시 낼 때도 주의해야 한다.'),
      h2('사진과 마감 시각'),
      p('온라인 1차 심사는 사진으로만 본다. 낮에 자연광에서 정면으로 찍는다. 마감은 ‘자정’이 아니라 ‘오후 6시’인 경우가 많다.'),
    ],
  },
  {
    slug: 'contest-date-change', state: 'withdrawn', ago: 15, type: 'news', cat: 'contests',
    title: '가을 붓글씨 대회 일정 변경 안내',
    summary: '주최 측 사정으로 가을 붓글씨 대회 일정이 바뀌었다.',
    source: '대회 주최 측 공지', tags: ['공모전'], memo: '주최 측이 대회를 취소해 독자 화면에서 내림',
    body: [p('가을 붓글씨 대회 주최 측이 대회 날짜를 한 주 미룬다고 알렸다.')],
  },
  {
    slug: 'trash-duplicate', state: 'trashed', ago: 13, type: 'contest', cat: 'contests',
    title: '제5회 한글 손글씨 공모전 접수 (중복 작성)',
    summary: '같은 내용의 기사가 이미 있어 휴지통으로 옮김',
    source: '한글손글씨연구회 공모 요강', tags: [],
    body: [p('중복 작성된 기사입니다.')],
  },

  // ── 작가 이야기 ──
  {
    slug: 'artwork-mulsori', ago: 0, type: 'artwork', cat: 'artists',
    title: '흐르는 획에 담은 소리… 이도현 「물소리」',
    summary: '세 글자를 한 번의 호흡으로 이어 쓴 이도현의 「물소리」. 획이 가늘어지는 자리마다 물이 돌에 부딪히는 소리가 난다.',
    photos: ['art-mulsori'], rep: 'art-mulsori',
    source: '작가 제공 작품 정보', original: '작가 서면 인터뷰', tags: ['이 주의 작품', '이도현'],
    body: [
      p('가로로 긴 화선지에 ‘물소리’ 세 글자가 흐른다. 이도현은 세 글자를 붓을 떼지 않은 듯 한 호흡으로 이어 썼다.'),
      h2('세 글자, 한 호흡'),
      p('‘물’의 받침에서 ‘소’로 넘어가는 자리에서 획이 가늘어졌다가 ‘리’에서 다시 굵어진다. 빠르게 흐르다 고이는 계곡물의 움직임과 닮았다.'),
      h2('작가의 말'),
      quote('“계곡에서 들은 소리를 그대로 옮기고 싶었습니다. 빠른 곳은 빠르게, 고인 곳은 천천히 썼습니다.”'),
      p('「물소리」는 제4회 한글 손글씨 공모전 최우수상 작품이다.'),
    ],
  },
  {
    slug: 'interview-jung-hayun', ago: 7, type: 'interview', cat: 'artists',
    title: '“여백도 글씨다”… 붓을 든 지 30년, 정하윤 작가',
    subtitle: '개인전 「먹과 여백」 연 정하윤 작가 인터뷰',
    summary: '개인전 「먹과 여백」을 연 정하윤 작가를 전시장에서 만났다. 그는 “어디를 비울지 정하는 게 작업의 절반”이라고 했다.',
    photos: ['still'], rep: 'still',
    source: '정하윤 작가 대면 인터뷰', original: '작가 대면 인터뷰 (전시장)', tags: ['인터뷰', '정하윤'],
    body: [
      p('정하윤 작가는 스무 살에 처음 붓을 잡았다. 30년이 지난 지금도 하루 네 시간씩 쓴다. 개인전 「먹과 여백」이 열리는 가람아트홀에서 그를 만났다.'),
      h2('30년 동안 붓을 놓지 않은 이유는.'),
      p('“같은 글자를 매일 써도 똑같이 나온 적이 한 번도 없어요. 어제와 다른 획이 나오니 내일도 쓰게 됩니다.”'),
      h2('이번 전시에서 가장 오래 붙잡은 작품은.'),
      p('“「고요」요. 세로 획 다섯 개뿐인데 반년을 썼습니다. 획을 하나 더 넣고 싶은 마음을 참는 게 제일 어려웠어요.”'),
      h2('처음 붓을 잡는 사람에게 한마디.'),
      p('“잘 쓰려고 하지 말고 천천히 쓰세요. 빠르게 잘 쓰는 건 나중에 저절로 됩니다.”'),
    ],
  },
  {
    slug: 'interview-park-seojin', ago: 11, type: 'interview', cat: 'artists',
    title: '디자이너에서 캘리그라퍼로… 박서진 “글씨는 가장 오래된 그래픽”',
    summary: '10년 동안 광고 디자이너로 일하다 캘리그라퍼가 된 박서진 작가. 그는 화면 밖에서 글자를 다시 배우고 있다고 했다.',
    photos: ['wind'], rep: 'wind',
    source: '박서진 작가 대면 인터뷰', original: '작가 대면 인터뷰 (작업실)', tags: ['인터뷰', '박서진'],
    body: [
      p('박서진 작가의 작업실에는 컴퓨터가 없다. 10년 동안 광고 디자이너로 일한 그는 3년 전 회사를 그만두고 붓을 잡았다.'),
      h2('왜 디자인을 그만뒀나.'),
      p('“글자를 매일 다뤘는데, 정작 제 손으로 쓴 글자는 없더라고요. 화면에서 고르던 글자를 종이에서 직접 만들어 보고 싶었습니다.”'),
      h2('디자이너 경험이 도움이 되나.'),
      p('“구도를 먼저 봐요. 「바람의 결」도 가로 획 하나, 세로 획 둘의 자리를 수십 번 스케치한 뒤에 썼습니다.”'),
      h2('앞으로 하고 싶은 작업은.'),
      p('“간판이요. 동네 가게 간판을 손글씨로 다시 써 보고 싶습니다.”'),
    ],
  },
  {
    slug: 'artwork-yeobaek', ago: 14, type: 'artwork', cat: 'artists',
    title: '아래를 통째로 비운 세로 작품… 한지우 「여백」',
    summary: '종이 위쪽에 두 글자만 두고 아래를 비운 한지우의 「여백」. 비운 자리가 글자보다 먼저 눈에 들어온다.',
    photos: ['art-yeobaek'], rep: 'art-yeobaek',
    source: '작가 제공 작품 정보', tags: ['작품', '한지우'],
    body: [
      p('세로로 긴 화선지 위쪽에 ‘여백’ 두 글자가 있다. 나머지 3분의 2는 비어 있다. 한지우는 이 빈 자리를 “글자가 숨 쉬는 자리”라고 불렀다.'),
      h2('정자로 쓴 이유'),
      p('흘려 쓰면 빈 자리가 글자의 흐름에 끌려간다. 또박또박 쓴 정자라서 글자가 위에 단단히 서 있고, 아래의 빈 곳이 따로 읽힌다.'),
      p('「여백」은 제4회 한글 손글씨 공모전 최우수상 작품이다.'),
    ],
  },
  {
    slug: 'draft-interview-han', state: 'draft', ago: 0, type: 'interview', cat: 'artists',
    title: '인터뷰 초안: 한지우 작가',
    summary: '',
    source: '한지우 작가 전화 인터뷰', tags: [], memo: '작업실 사진 받으면 넣기',
    body: [p('한지우 작가와 전화로 30분 동안 이야기를 나눴다.'), h2('질문 1. 「여백」을 쓰게 된 계기'), p('(답변 정리 중)')],
  },

  // ── 칼럼 ──
  {
    slug: 'column-white-space', ago: 8, type: 'column', cat: 'columns',
    title: '여백은 쉬는 자리가 아니다',
    summary: '캘리그라피에서 여백은 글자를 쓰고 남은 자리가 아니다. 글자보다 먼저 정해야 하는 자리다.',
    source: '필자 기고', tags: ['칼럼', '여백'],
    body: [
      p('처음 붓을 잡은 사람은 종이를 글자로 채우려 한다. 빈 곳이 남으면 실패한 것 같아서다. 그러나 잘 쓴 작품일수록 빈 곳이 넓다.'),
      p('여백은 글자를 쓰고 남은 자리가 아니다. 글자를 어디에 둘지 정하는 순간 여백도 함께 정해진다. 그래서 여백은 글자보다 먼저 생각해야 한다.'),
      quote('여백을 정하지 않고 쓴 글씨는 말을 쉬지 않고 하는 사람과 같다.'),
      p('다음에 붓을 들면 글자를 쓰기 전에 종이를 먼저 오래 보자. 어디를 비울지 정하고 나면, 글자는 생각보다 쉽게 자리를 찾는다.'),
    ],
  },
  {
    slug: 'column-brush-pressure', ago: 16, type: 'column', cat: 'columns',
    title: '붓의 압력을 읽는 법',
    summary: '같은 글자도 붓을 누르는 힘이 다르면 다른 글자가 된다. 압력은 손이 아니라 팔꿈치에서 나온다.',
    source: '필자 기고', tags: ['칼럼', '붓'],
    body: [
      p('붓글씨를 배우는 사람이 가장 많이 듣는 말은 “힘을 빼라”다. 하지만 힘을 빼라는 말은 힘을 쓰지 말라는 뜻이 아니다. 힘을 어디서 낼지 바꾸라는 뜻이다.'),
      h2('손목이 아니라 팔꿈치'),
      p('손목으로 누르면 획이 갑자기 굵어졌다 가늘어진다. 팔꿈치를 띄우고 팔 전체로 누르면 굵기가 천천히 바뀐다. 좋은 획은 굵기가 갑자기 바뀌지 않는다.'),
      h2('획 끝에서 읽기'),
      p('완성된 작품에서 압력을 읽으려면 획의 끝을 보면 된다. 끝이 둥글면 붓을 세워 천천히 뗀 것이고, 갈라졌으면 빠르게 들어 올린 것이다.'),
    ],
  },
  {
    slug: 'column-handwriting-return', state: 'public-edited', ago: 22, type: 'column', cat: 'columns',
    title: '손글씨가 다시 돌아오는 이유',
    editedTitle: '손글씨가 다시 돌아오는 세 가지 이유',
    summary: '모두가 화면으로 글을 쓰는 시대에 손글씨 강좌가 늘고 있다. 느림, 흔적, 그리고 단 하나라는 점 때문이다.',
    source: '필자 기고', tags: ['칼럼', '손글씨'],
    body: [
      p('휴대폰으로 하루 수천 자를 쓰는 시대에 손글씨 강좌가 늘고 있다. 문화센터마다 캘리그라피 반은 가장 먼저 마감된다.'),
      p('첫째는 느림이다. 손으로 쓰면 한 문장을 쓰는 데 1분이 걸린다. 그 1분 동안은 다른 일을 할 수 없다.'),
      p('둘째는 흔적이다. 화면의 글자는 지우면 사라지지만 종이에 쓴 글자는 망친 획까지 남는다.'),
      p('셋째는 단 하나라는 점이다. 같은 사람이 같은 글자를 써도 똑같은 글씨는 두 번 나오지 않는다.'),
    ],
  },

  // ── 교육·학술 ──
  {
    slug: 'edu-school-class', ago: 2, type: 'news', cat: 'education',
    title: '초등학교 교실에 들어간 붓… 4학년 손글씨 수업 현장',
    summary: '한빛초등학교 4학년 아이들이 국어 시간에 붓으로 자기 이름을 썼다. 담임교사는 “글자를 천천히 보는 법을 배운다”고 했다.',
    photos: ['brush'], rep: 'brush',
    source: '한빛초등학교 수업 참관', original: '수업 참관, 교사 인터뷰', tags: ['학교', '손글씨 교육'],
    body: [
      p('한빛초등학교 4학년 2반 교실 책상마다 신문지가 깔렸다. 아이들은 국어 시간 두 시간을 붙여 붓으로 자기 이름을 썼다.'),
      h2('세 글자에 40분'),
      p('처음 20분은 붓을 세워 잡고 가로획과 세로획만 그었다. 이름 세 글자를 쓰는 데는 40분이 걸렸다. 먹물이 번진 종이를 몇 번이고 다시 받아 간 아이도 있었다.'),
      quote('“빨리 쓰는 것보다 글자를 천천히 보는 법을 배우는 시간이에요. 받침이 어디에 앉아야 하는지 아이들이 직접 찾아냅니다.” — 담임 이수민 교사'),
      h2('학교가 붓을 꺼낸 이유'),
      p('학교는 올해부터 학년마다 한 학기에 두 번씩 손글씨 수업을 넣었다. 키보드와 화면으로만 글을 쓰는 아이들에게 글자의 모양을 다시 보여 주자는 뜻이다.'),
    ],
  },
  {
    slug: 'edu-seminar', ago: 10, type: 'news', cat: 'education',
    title: '한글 손글씨 100년을 돌아보다… 먹빛캘리그라피학회 학술 세미나',
    summary: `먹빛캘리그라피학회가 ${md(20)} ‘한글 손글씨 100년’을 주제로 학술 세미나를 연다. 발표 네 편과 종합 토론이 이어진다.`,
    source: '먹빛캘리그라피학회 세미나 안내', tags: ['학술', '세미나'],
    body: [
      p(`먹빛캘리그라피학회가 ${md(20)} 오후 1시 한빛문화센터 대강당에서 ‘한글 손글씨 100년’을 주제로 학술 세미나를 연다. 누구나 무료로 들을 수 있다.`),
      table(['시간', '발표'], ['13:00', '근대 간판 글씨에 나타난 한글 손글씨'], ['14:00', '교과서 글씨체의 변화'], ['15:00', '캘리그라피와 광고 디자인'], ['16:00', '디지털 시대의 손글씨 교육'], ['17:00', '종합 토론']),
      p('발표 자료집은 당일 현장에서 나눠 주고, 세미나 뒤 학회 누리집에도 올린다.'),
    ],
  },
  {
    slug: 'edu-textbook-research', ago: 13, type: 'news', cat: 'education',
    title: '교과서 글씨체는 어떻게 바뀌어 왔나… 70년 교과서 글씨 연구 발표',
    summary: '광복 뒤 70년 동안 초등 국어 교과서에 실린 손글씨 본보기를 모아 비교한 연구가 나왔다. 획은 가늘어지고 글자 폭은 넓어졌다.',
    source: '먹빛캘리그라피학회 학술지 논문', tags: ['학술', '교과서', '한글'],
    body: [
      p('먹빛캘리그라피학회 학술지 최신 호에 초등 국어 교과서의 손글씨 본보기 변화를 다룬 연구가 실렸다. 연구진은 1950년대부터 2020년대까지 교과서 42권에서 쓰기 본보기를 모아 비교했다.'),
      h2('획은 가늘게, 글자는 넓게'),
      p('1950~60년대 본보기는 붓글씨에 가까워 획의 굵기 차이가 컸다. 1980년대부터는 연필 글씨를 기준으로 바뀌며 획 굵기가 고르게 가늘어졌고, 글자 폭은 넓어졌다.'),
      table(['시기', '본보기 도구', '특징'], ['1950~60년대', '붓', '굵기 차이 큼, 세로로 긴 글자'], ['1970~80년대', '붓·연필', '굵기 차이 줄어듦'], ['1990년대 이후', '연필', '고른 굵기, 넓은 글자']),
      p('연구진은 “교과서 글씨는 한 세대의 손글씨 기준이 된다”며 본보기를 만든 과정을 기록으로 남겨야 한다고 제안했다.'),
    ],
  },
  {
    slug: 'edu-tools', ago: 18, type: 'news', cat: 'education',
    title: '붓·먹·화선지, 처음 고를 때 알아 둘 것',
    summary: '처음부터 비싼 도구는 필요 없다. 붓은 중간 크기 하나, 먹물은 병에 든 것, 종이는 연습용 화선지면 충분하다.',
    source: '강사 3명 인터뷰', original: '강사 인터뷰', tags: ['도구', '입문'],
    body: [
      p('캘리그라피를 시작하려는 사람이 가장 먼저 묻는 것은 “무엇을 사야 하나”다. 강사 세 명에게 물었다. 답은 같았다. “처음엔 싼 것으로 충분하다.”'),
      h2('붓'),
      ul('중간 크기(호 굵기 1cm 안팎) 겸호필 하나면 된다.', '새 붓은 풀을 먹여 굳어 있으니 미지근한 물에 풀어서 쓴다.'),
      h2('먹'),
      ul('처음엔 병에 든 먹물을 쓴다. 먹을 가는 건 익숙해진 뒤에.', '먹물은 조금씩 덜어 쓰고, 쓰고 남은 먹물은 병에 다시 붓지 않는다.'),
      h2('화선지'),
      ul('연습용은 100장 묶음으로 산다.', '매끄러운 면이 앞면이다.'),
    ],
  },
]

const CAT: Record<Spec['cat'], string> = { contests: '공모전', exhibitions: '전시·행사', artists: '작가 이야기', columns: '칼럼', education: '교육·학술' }
type N = { type: string; attrs?: Record<string, unknown>; content?: N[]; text?: string }
const text = (n: N): string => (n.text ?? '') + (n.content ?? []).map(text).join('')

// ───────── 편집국 화면 조작 (사람이 누르는 단추·칸 그대로) ─────────
function ui(p: Page) {
  const box = p.getByRole('textbox', { name: '기사 본문' })
  const tb = (cmd: string) => p.locator(`.se-toolbar button[data-command="${cmd}"]`).first()
  const format = async (name: string) => {
    await tb('formatBlock').click()
    await p.locator(`.se-toolbar button[data-command="replace"][aria-label="${name}"]`).click()
  }
  const lineTag = () =>
    p.evaluate(() => {
      const n = getSelection()?.anchorNode
      return ((n?.nodeType === 1 ? n : n?.parentElement) as Element | null)?.closest('h2,h3,p,li,td,th')?.tagName ?? ''
    })
  const inQuote = () => p.evaluate(() => Boolean((getSelection()?.anchorNode?.parentElement as Element | null)?.closest('blockquote')))
  // 다음 칸을 쓰기 전: 인용문·목록 안이면 Enter 로 빠져나오고, 소제목이면 ‘본문’으로
  const normalLine = async () => {
    if ((await inQuote()) || (await lineTag()) === 'LI') await p.keyboard.press('Enter')
    if ((await lineTag()) !== 'P') await format('본문')
  }
  const photo = async (key: string) => {
    const figs = box.locator('img[data-media-id]')
    const before = await figs.count()
    const chooser = p.waitForEvent('filechooser')
    await tb('photo').click()
    await (await chooser).setFiles(`${IMG_DIR}/${key}.png`)
    await figs.nth(before).waitFor({ timeout: 90_000 })
    await p.waitForTimeout(300)
  }
  const write = async (nodes: N[], keyOf: (mediaId: string) => string) => {
    for (const [i, n] of nodes.entries()) {
      if (i > 0 && !['figure', 'table'].includes(nodes[i - 1]!.type)) await p.keyboard.press('Enter')
      if (n.type !== 'table') await normalLine()
      if (n.type === 'paragraph') await p.keyboard.insertText(text(n))
      else if (n.type === 'heading') {
        await format(n.attrs?.level === 3 ? '작은 소제목' : '소제목')
        await p.keyboard.insertText(text(n))
      } else if (n.type === 'blockquote') {
        await tb('blockquote').click()
        await p.keyboard.insertText(text(n))
      } else if (n.type === 'bulletList' || n.type === 'orderedList') {
        await tb('list').click()
        await p.locator(`.se-toolbar button[data-command="${n.type === 'bulletList' ? 'UL' : 'OL'}"]`).click()
        for (const [k, li] of (n.content ?? []).entries()) {
          if (k > 0) await p.keyboard.press('Enter')
          await p.keyboard.insertText(text(li))
        }
      } else if (n.type === 'figure') await photo(keyOf(String(n.attrs!.mediaId)))
      else if (n.type === 'table') {
        const head = n.content![0]!.content![0]!.type === 'tableHeader'
        const rows = n.content!.length - (head ? 1 : 0) // ‘제목 줄’을 켜면 맨 위에 줄이 하나 더 생긴다
        const cols = n.content![0]!.content!.length
        await tb('table').click()
        const picker = p.locator('.se-controller-table-picker')
        await picker.hover({ position: { x: cols * 18 - 6, y: rows * 18 - 6 } })
        await picker.click({ position: { x: cols * 18 - 6, y: rows * 18 - 6 } })
        const table = box.locator('table').last()
        await table.locator('td').first().click()
        if (head) await p.locator('.se-controller-table button[data-command="header"]').click()
        for (const [r, row] of n.content!.entries())
          for (const [c, cell] of row.content!.entries()) {
            await table.locator('tr').nth(r).locator('th,td').nth(c).click()
            await p.keyboard.insertText(text(cell))
          }
        if (i < nodes.length - 1) {
          // 표 아래 빈 줄을 눌러 이어 쓴다
          const next = box.locator('table + p').last()
          await next.scrollIntoViewIfNeeded()
          const r = (await next.boundingBox())!
          await p.mouse.click(r.x + 20, r.y + r.height / 2)
        }
      } else throw new Error(`모르는 본문 칸: ${n.type}`)
    }
  }
  return { box, write, photo }
}

async function waitSaved(p: Page) {
  await p.getByText(/^저장됨 ·/).waitFor({ timeout: 30_000 })
  await p.waitForTimeout(3500) // 마지막 입력까지 자동 저장되게
  await p.getByText(/^저장됨 ·/).waitFor({ timeout: 30_000 })
}
async function publish(p: Page, button: '기사 발행' | '수정 내용 발행') {
  await p.getByRole('button', { name: button }).first().click()
  const go = p.getByRole('button', { name: '발행하기' })
  await go.waitFor()
  if (await go.isDisabled()) throw new Error(`발행할 수 없습니다: ${await p.locator('dialog[open]').innerText()}`)
  await go.click()
  await p.getByRole('status').filter({ hasText: /발행 완료/ }).first().waitFor({ timeout: 120_000 })
}

async function writeArticle(p: Page, s: Spec) {
  await p.goto(`${BASE}/admin/articles/new`, { waitUntil: 'networkidle' })
  const preset = presetFor(s.cat, s.type)
  if (!preset) throw new Error(`새 기사 형식에 없는 조합: ${s.cat}/${s.type}`)
  await p.locator(`button[name=preset][value=${preset.key}]`).click()
  await p.waitForURL(/\/edit/, { timeout: 30_000 })
  const { box, write, photo } = ui(p)
  await box.waitFor()

  // 분류·형식·작성자는 고른 형식대로 정해져 있다 (작성 화면에서 바꾸지 않음)
  // 지면: 제목·부제·요약
  await p.getByRole('textbox', { name: '제목', exact: true }).fill(s.title)
  if (s.subtitle) await p.getByLabel('부제 (선택)').fill(s.subtitle)
  if (s.summary) await p.getByLabel(/^요약/).fill(s.summary)

  // 본문: 대표 사진이 본문에 없으면 맨 위에 먼저 넣는다 (독자 화면에서는 기사 맨 위 큰 사진으로 한 번만 나온다)
  await box.click()
  const nodes = (s.body as N[]).map((n) => JSON.parse(JSON.stringify(n)) as N)
  const inBody = new Set(nodes.filter((n) => n.type === 'figure').map((n) => String(n.attrs!.mediaKey)))
  for (const n of nodes) if (n.type === 'figure') n.attrs = { mediaId: String(n.attrs!.mediaKey) }
  if (s.rep && !inBody.has(s.rep)) await photo(s.rep)
  await write(nodes, (k) => k)

  // 사진마다 설명·게재 권한·작품 정보 (본문 아래 ‘기사 사진’ 목록, 넣은 순서대로)
  const order = [...(s.rep && !inBody.has(s.rep) ? [s.rep] : []), ...nodes.filter((n) => n.type === 'figure').map((n) => String(n.attrs!.mediaId))]
  const items = p.locator('li').filter({ has: p.getByLabel('사진 설명 (대체텍스트, 필수)') })
  for (const [i, key] of [...new Set(order)].entries()) {
    const img = IMAGES.find((x) => x.key === key)!
    const li = items.nth(i)
    if (img.alt) await li.getByLabel('사진 설명 (대체텍스트, 필수)').fill(img.alt)
    if (img.caption) await li.getByLabel(/^캡션/).fill(img.caption)
    if ((img.rights ?? 'own') !== 'unknown') await li.getByLabel(/게재 권한, 필수/).selectOption(img.rights ?? 'own')
    if (img.title) {
      const more = li.locator('details')
      if (!(await more.evaluate((d) => (d as HTMLDetailsElement).open))) await more.locator('summary').click()
      if (img.tr) await li.getByLabel(/^석문/).fill(img.tr)
      await li.getByLabel('작품명').fill(img.title)
      if (img.artist) await li.getByLabel('작가명').fill(img.artist)
      if (img.style) await li.getByLabel('서체').fill(img.style)
      if (img.mat) await li.getByLabel('재료·크기').fill(img.mat)
    }
    if (img.credit || img.artist) await li.getByLabel('촬영·제공').fill(img.credit ?? `${img.artist} 작가 제공`).catch(async () => {
      await li.locator('details summary').click()
      await li.getByLabel('촬영·제공').fill(img.credit ?? `${img.artist} 작가 제공`)
    })
  }

  // 공모전·전시 정보
  if (s.event) {
    await p.getByLabel('행사(공모전) 이름').fill(s.event.name)
    await p.getByLabel('주최 기관').fill(s.event.organizer)
    await p.locator('#ev-start').fill(ymd(s.event.start))
    await p.locator('#ev-end').fill(ymd(s.event.end))
    await p.getByText('더 적기 (마감 시각·장소·대상·문의·확인일)').click()
    if (s.event.deadline) await p.getByLabel('마감 시각 등 추가 안내').fill(s.event.deadline)
    await p.getByLabel('장소 / 접수 방법').fill(s.event.venue)
    await p.getByLabel('참가(관람) 대상').fill(s.event.target)
    await p.locator('#ev-checked').locator('xpath=..').getByRole('button', { name: '오늘' }).click()
  }

  // 자체 기사 확인
  const own = p.getByRole('checkbox', { name: /자체 기사입니다/ })
  if (s.original) {
    await own.check()
    await p.getByLabel('취재·검증 근거').fill(s.original)
  } else await own.uncheck()

  // 출처·내부 메모
  await p.getByText('출처·이해관계·내부 메모 (선택)').click()
  await p.getByRole('button', { name: '+ 출처 추가' }).click()
  await p.getByLabel('출처 1 종류').selectOption(s.original ? 'interview' : 'official')
  await p.getByLabel('출처 1 이름').fill(`${s.source} (가상)`)
  await p.getByLabel('내부 메모 (공개되지 않음)').fill(s.memo ?? '개발용 더미 기사 (가상 인물·단체)')

  // 검색 노출: 핵심 내용·주제어
  if (s.keyPoints?.length || s.tags.length) {
    await p.getByText('검색 노출 설정 (선택, 비워 두면 자동)').click()
    for (const [i, k] of (s.keyPoints ?? []).entries()) {
      await p.getByRole('button', { name: '+ 한 줄 추가' }).click()
      await p.getByLabel(`핵심 내용 ${i + 1}`).fill(k)
    }
    if (s.tags.length) {
      await p.getByLabel(/^주제어/).fill(s.tags.join(', '))
      await p.getByLabel(/^주제어/).blur()
    }
  }
  await waitSaved(p)

  const state = s.state ?? 'public'
  if (state === 'draft' || state === 'trashed') {
    if (state === 'trashed') {
      await p.goto(`${BASE}/admin/articles?q=${encodeURIComponent(s.title)}`, { waitUntil: 'networkidle' })
      await p.getByText('더보기', { exact: true }).first().click()
      p.once('dialog', (d) => void d.accept()) // ‘휴지통으로 옮길까요?’ 확인 창에서 ‘확인’
      await p.getByRole('button', { name: '휴지통으로' }).click()
      await p.getByText('휴지통으로 옮겼습니다.').waitFor()
    }
    return
  }
  await publish(p, '기사 발행')
  if (s.corrections?.length) {
    await p.reload({ waitUntil: 'networkidle' })
    await p.getByText('정정 기록', { exact: true }).click()
    for (const c of s.corrections) {
      await p.getByLabel('정정 사유').fill(c.reason)
      await p.getByLabel('정정 내용').fill(c.content)
      await p.getByRole('button', { name: '정정 기록 추가 (오늘 날짜)' }).click()
    }
    await waitSaved(p)
    await publish(p, '수정 내용 발행')
  }
  if (state === 'withdrawn') {
    await p.reload({ waitUntil: 'networkidle' })
    await p.getByRole('button', { name: '독자 화면에서 내리기' }).click()
    await p.getByRole('button', { name: '비공개로 돌리기' }).click()
    await p.getByRole('status').filter({ hasText: /발행 완료/ }).first().waitFor({ timeout: 120_000 })
  }
  if (state === 'public-edited') {
    await p.reload({ waitUntil: 'networkidle' })
    await p.getByRole('textbox', { name: '제목', exact: true }).fill(s.editedTitle ?? s.title)
    await waitSaved(p)
  }
}

async function main() {
  // npm run seed:dummy -- --resume : 지우지 않고, 아직 없는 기사만 이어서 쓴다 (중간에 멈췄을 때)
  const resume = process.argv.includes('--resume')
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
  if (!only.length && !resume) {
    console.log('기존 기사·사진 모두 지우기…')
    const all = (await sb.from('articles').select('id')).data ?? []
    if (all.length) {
      await sb.from('articles').update({ draft_revision_id: null, published_revision_id: null }).in('id', all.map((a) => a.id))
      const { error } = await sb.from('articles').delete().in('id', all.map((a) => a.id))
      if (error) throw new Error(`기사 지우기: ${error.message}`)
    }
    const media = (await sb.from('media').select('id')).data ?? []
    if (media.length) await sb.from('media').delete().in('id', media.map((m) => m.id))
    for (;;) {
      const { data: files } = await sb.storage.from('media').list('', { limit: 1000 })
      if (!files?.length) break
      await sb.storage.from('media').remove(files.map((f) => f.name))
    }
  }

  const up = await fetch(`${BASE}/admin/login`).then((r) => r.ok).catch(() => false)
  if (!up) throw new Error(`개발 서버(${BASE})가 꺼져 있습니다. ‘npm run dev -- -p 3300’ 으로 켠 뒤 다시 실행하세요.`)
  const browser = await chromium.launch({ headless: !process.env.HEADED })
  const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await p.goto(`${BASE}/admin/login`)
  await p.fill('input[type=email]', LOGIN.email)
  await p.fill('input[type=password]', LOGIN.password)
  await p.click('button[type=submit]')
  await p.waitForURL((u) => !u.pathname.includes('login'), { timeout: 30_000 })

  const have = new Set(resume ? ((await sb.from('admin_articles').select('title')).data ?? []).map((a) => a.title as string) : [])
  const specs = [...SPECS].filter((s) => (!only.length || only.includes(s.slug)) && !have.has(s.title) && !have.has(s.editedTitle ?? '')).sort((a, b) => b.ago - a.ago)
  for (const [i, s] of specs.entries()) {
    const t = Date.now()
    try {
      await writeArticle(p, s)
      console.log(`[${i + 1}/${specs.length}] ${s.state ?? 'public'} · ${CAT[s.cat]} · ${s.title} (${Math.round((Date.now() - t) / 1000)}초)`)
    } catch (e) {
      await p.screenshot({ path: `/tmp/seed-dummy-fail-${s.slug}.png`, fullPage: true }).catch(() => {})
      throw new Error(`‘${s.title}’ 쓰다 멈춤: ${e instanceof Error ? e.message : e}`)
    }
  }

  // 신문 1면: 편집국 첫 화면에서 머리기사·이 주의 작품 고르기
  if (!only.length) {
    await p.waitForTimeout(1000)
    for (const [button, title] of [['머리기사 바꾸기', SPECS.find((s) => s.slug === 'exhibition-meok-yeobaek')!.title], ['이 주의 작품 바꾸기', SPECS.find((s) => s.slug === 'artwork-mulsori')!.title]] as const) {
      await p.goto(`${BASE}/admin`, { waitUntil: 'networkidle' })
      await p.getByRole('button', { name: button }).click()
      await p.locator('dialog[open] label').filter({ hasText: title }).click()
      await p.getByRole('button', { name: '이 기사로 바꾸기' }).click()
      await p.getByText(/바꿨습니다\./).waitFor({ timeout: 60_000 })
    }
    console.log('신문 1면: 머리기사·이 주의 작품 지정')
  }
  await browser.close()
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e)
  process.exit(1)
})
