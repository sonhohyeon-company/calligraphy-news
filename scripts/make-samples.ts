// 개발용 샘플 콘텐츠 생성기. 결과물은 content/samples/ 와 public/media/_samples/ (gitignore) 에만 쓴다.
// 모든 기사·행사는 가상이며 제목과 본문에 '샘플'을 명시한다. 실제 인물·단체·작품을 쓰지 않는다.
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
import { DEFAULT_SITE } from '../lib/content/site-defaults'
import { publicArticleSchema, type PublicArticle, type PublicImage } from '../lib/content/schema'
import { bodyToText, sanitizeBody } from '../lib/content/body'
import { artworkSvg } from './sample-art'

const ROOT = process.cwd()
const OUT = path.join(ROOT, 'content/samples')
const MEDIA = path.join(ROOT, 'public/media/_samples')

async function variant(input: Buffer, longSide: number) {
  const buf = await sharp(input).resize({ width: longSide, height: longSide, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer()
  const meta = await sharp(buf).metadata()
  const sha = crypto.createHash('sha256').update(buf).digest('hex')
  fs.writeFileSync(path.join(MEDIA, `${sha}.webp`), buf)
  return { src: `/media/_samples/${sha}.webp`, width: meta.width!, height: meta.height!, bytes: buf.length }
}

async function makeImage(id: string, w: number, h: number, seed: number, meta: Partial<PublicImage>, poster = false, aiKey?: string): Promise<PublicImage> {
  // Codex 가 만든 개발용 이미지가 있으면 그것을, 없으면 그린 자리표시 그림을 쓴다
  const ai = aiKey ? path.join(ROOT, 'assets/codex/dummy', `${aiKey}.png`) : ''
  const png = ai && fs.existsSync(ai) ? fs.readFileSync(ai) : await sharp(Buffer.from(artworkSvg(w, h, seed, '샘플 작품 이미지 (개발용)', poster))).png().toBuffer()
  return {
    id,
    alt: '',
    caption: '',
    credit: '',
    transcription: '',
    scriptStyle: '',
    materials: '',
    artworkTitle: '',
    artist: '',
    source: '',
    thumb: await variant(png, 480),
    body: await variant(png, 1280),
    large: await variant(png, 1920),
    ...meta,
  }
}

const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
const h2 = (text: string) => ({ type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text }] })
const fig = (mediaId: string) => ({ type: 'figure', attrs: { mediaId } })
const ul = (items: string[]) => ({ type: 'bulletList', content: items.map((t) => ({ type: 'listItem', content: [p(t)] })) })

const day = 86400000
const iso = (offsetDays: number, hour = 9) => {
  const d = new Date(Date.now() + offsetDays * day)
  d.setUTCHours(hour - 9, 0, 0, 0)
  return d.toISOString().replace('.000Z', 'Z')
}
const ymd = (offsetDays: number) => new Date(Date.now() + offsetDays * day + 9 * 3600000).toISOString().slice(0, 10)
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

async function main() {
  fs.rmSync(MEDIA, { recursive: true, force: true })
  fs.mkdirSync(MEDIA, { recursive: true })
  fs.rmSync(path.join(OUT, 'articles'), { recursive: true, force: true })
  fs.mkdirSync(path.join(OUT, 'articles'), { recursive: true })

  const imgA = await makeImage(uuid(101), 2400, 1600, 7, { alt: '한지 위에 굵고 가는 먹 획이 교차하는 가로형 샘플 작품', caption: '샘플 작품 「바람의 결」 (가상)', artworkTitle: '바람의 결 (샘플)', artist: '샘플 작가', credit: '개발용 생성 이미지', source: '개발용 샘플' }, false, 'wind')
  const imgPoster = await makeImage(uuid(102), 1400, 2000, 11, { alt: '위쪽 남색 띠 아래 굵은 먹 획 하나가 그려진 글자 없는 세로형 포스터', caption: '가상의 샘플 공모전 포스터. 일정은 본문 안내를 참고하세요.', credit: '개발용 생성 이미지', source: '개발용 샘플' }, true, 'poster1')
  const imgB = await makeImage(uuid(103), 1600, 1600, 23, { alt: '세로 획이 중심을 잡고 붉은 인장이 찍힌 정사각형 샘플 작품', caption: '샘플 작품 「고요」 (가상)', artworkTitle: '고요 (샘플)', artist: '샘플 작가', credit: '개발용 생성 이미지', source: '개발용 샘플' }, false, 'still')

  const base = {
    subtitle: '',
    keyPoints: [] as string[],
    sources: [{ name: '개발용 샘플 자료', url: '', type: 'other' as const }],
    corrections: [] as PublicArticle['corrections'],
    tags: [] as string[],
    isOriginal: true,
    conflictOfInterest: '',
    seoTitle: '',
    seoDescription: '',
    isSample: true,
    photos: [] as PublicImage[],
    image: null as PublicImage | null,
    event: null as PublicArticle['event'],
  }

  const drafts: Omit<PublicArticle, 'bodyText'>[] = [
    {
      ...base,
      id: uuid(1), revisionId: uuid(201), slug: 'sample-contest-open',
      title: '[샘플] 제1회 가상 손글씨 공모전, 다음 달 말까지 작품 접수',
      subtitle: '개발용 샘플 기사 · 실제 공모전이 아닙니다',
      summary: '가상의 샘플 협회가 주최하는 손글씨 공모전이 지금 작품을 받고 있다. 접수는 온라인으로만 받고, 누구나 한 사람당 두 점까지 낼 수 있다.',
      keyPoints: ['접수 기간은 오늘부터 30일간입니다.', '대상은 나이와 경력 제한이 없습니다.', '접수는 주최 측 누리집에서만 받습니다.'],
      body: { type: 'doc', content: [
        p('가상의 \'샘플 글씨문화협회\'가 제1회 손글씨 공모전 작품을 접수한다고 밝혔다. 이 기사는 화면 확인용 샘플이다.'),
        h2('응모 방법'),
        ul(['한 사람당 두 점까지 낼 수 있습니다.', '작품 사진은 긴 변 3000px 이상으로 찍어 주세요.', '접수비는 없습니다.']),
        { type: 'table', content: [
          { type: 'tableRow', content: [{ type: 'tableHeader', content: [p('구분')] }, { type: 'tableHeader', content: [p('일정')] }] },
          { type: 'tableRow', content: [{ type: 'tableCell', content: [p('작품 접수')] }, { type: 'tableCell', content: [p(`${ymd(-3)} ~ ${ymd(27)}`)] }] },
          { type: 'tableRow', content: [{ type: 'tableCell', content: [p('결과 발표')] }, { type: 'tableCell', content: [p(ymd(45))] }] },
        ] },
        fig(imgPoster.id),
        { type: 'blockquote', content: [p('"글씨를 처음 쓰는 분도 부담 없이 참여하면 좋겠습니다." (샘플 인용문)')] },
        p('자세한 내용은 주최 기관의 공식 안내를 확인해야 한다. 신문사는 접수를 대행하지 않는다.'),
      ] },
      categorySlug: 'contests', type: 'contest', authorSlug: 'sample-reporter',
      publishedAt: iso(0, 8), modifiedAt: iso(0, 8),
      image: imgPoster, photos: [imgPoster],
      event: { name: '제1회 가상 손글씨 공모전 (샘플)', organizer: '샘플 글씨문화협회 (가상)', startDate: ymd(-3), endDate: ymd(27), deadlineText: '마감일 오후 6시까지 (샘플)', venue: '온라인 접수', target: '누구나', officialUrl: '', contact: '샘플 문의처', checkedAt: ymd(0) },
      tags: ['공모전', '손글씨'],
    },
    {
      ...base,
      id: uuid(2), revisionId: uuid(202), slug: 'sample-exhibition-ink',
      title: '[샘플] 먹과 한지로 쓴 계절, 가상 갤러리에서 기획전 개막',
      summary: '한지의 질감과 먹의 번짐을 살린 작품 20여 점이 가상의 샘플 갤러리에서 선보인다. 전시는 한 달 동안 열린다.',
      body: { type: 'doc', content: [
        p('가상의 샘플 갤러리가 계절을 주제로 한 캘리그라피 기획전을 연다. 이 기사는 개발용 샘플이다.'),
        h2('전시 구성'),
        p('전시는 봄·여름·가을·겨울 네 부분으로 나뉜다. 각 부분마다 굵은 획과 가는 획이 대비되는 작품을 배치했다.'),
        fig(imgB.id),
        p('관람료는 없으며 월요일은 쉰다.'),
      ] },
      categorySlug: 'exhibitions', type: 'exhibition', authorSlug: 'sample-reporter',
      publishedAt: iso(-1, 10), modifiedAt: iso(-1, 10),
      image: imgA, photos: [imgA, imgB],
      event: { name: '먹과 한지로 쓴 계절 (샘플 전시)', organizer: '샘플 갤러리 (가상)', startDate: ymd(-1), endDate: ymd(29), deadlineText: '', venue: '샘플 갤러리 1층 (가상)', target: '누구나', officialUrl: '', contact: '', checkedAt: ymd(-1) },
      tags: ['전시', '한지'],
    },
    {
      ...base,
      id: uuid(3), revisionId: uuid(203), slug: 'sample-interview-artist',
      title: '[샘플 인터뷰] "한 획에 하루의 호흡을 담습니다"',
      subtitle: '가상의 샘플 작가와 나눈 대화 · 개발용',
      summary: '30년 넘게 붓을 잡아 온 가상의 샘플 작가는 매일 아침 같은 획을 백 번 긋는다고 말했다. 인터뷰 형식 확인용 샘플이다.',
      body: { type: 'doc', content: [
        p('인터뷰 대상: 샘플 작가(가상) · 진행: 샘플 기자 · 일시: 샘플 일자'),
        h2('작업을 시작한 계기'),
        { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'bold' }], text: '— 처음 붓을 잡은 때는 언제입니까?' }] },
        p('"어릴 때 할아버지 어깨 너머로 본 붓글씨가 시작이었습니다." (샘플 발언)'),
        h2('작품 세계'),
        p('작가는 획의 시작과 끝에 머무는 시간을 가장 중요하게 여긴다고 했다.'),
      ] },
      categorySlug: 'artists', type: 'interview', authorSlug: 'sample-reporter',
      publishedAt: iso(-3, 9), modifiedAt: iso(-2, 15),
      image: imgB, photos: [imgB],
      corrections: [{ date: ymd(-2), reason: '사실 관계 정정 (샘플)', content: '작가 경력을 \'20년\'에서 \'30년\'으로 바로잡습니다. (정정 표시 확인용 샘플)' }],
      tags: ['인터뷰'],
    },
    {
      ...base,
      id: uuid(4), revisionId: uuid(204), slug: 'sample-column-white-space',
      title: '[샘플 칼럼] 여백은 비어 있는 것이 아니다',
      summary: '글씨에서 여백은 획만큼 중요하다. 획 사이의 숨을 읽는 법에 관한 샘플 칼럼이다.',
      body: { type: 'doc', content: [
        p('글씨를 처음 배우는 이들은 획을 채우는 데 집중한다. 그러나 오래 쓴 사람일수록 획과 획 사이의 빈 곳을 먼저 본다. (샘플 칼럼)'),
        h2('여백이 만드는 리듬'),
        p('같은 글자라도 여백을 어떻게 남기느냐에 따라 빠르게 읽히기도, 천천히 읽히기도 한다.'),
      ] },
      categorySlug: 'columns', type: 'column', authorSlug: 'newsroom',
      publishedAt: iso(-5, 7), modifiedAt: iso(-5, 7),
      tags: ['칼럼', '여백'],
    },
    {
      ...base,
      id: uuid(5), revisionId: uuid(205), slug: 'sample-contest-closed',
      title: '[샘플] 가상 청소년 글씨 대회 접수 마감… 결과는 다음 달 발표',
      summary: '가상의 청소년 글씨 대회 접수가 마감됐다. 마감된 공모전도 기록으로 남겨 두는지 확인하는 샘플이다.',
      body: { type: 'doc', content: [p('가상의 샘플 청소년 글씨 대회 접수가 마감됐다. 이 기사는 \'마감\' 상태 표시 확인용 샘플이다.')] },
      categorySlug: 'contests', type: 'contest', authorSlug: 'sample-reporter',
      publishedAt: iso(-20, 11), modifiedAt: iso(-20, 11),
      event: { name: '가상 청소년 글씨 대회 (샘플)', organizer: '샘플 교육기관 (가상)', startDate: ymd(-40), endDate: ymd(-10), deadlineText: '', venue: '우편 접수', target: '만 13~18세', officialUrl: '', contact: '', checkedAt: ymd(-20) },
    },
    {
      ...base,
      id: uuid(6), revisionId: uuid(206), slug: 'sample-contest-upcoming',
      title: '[샘플] 가상 어르신 손글씨 한마당, 다음 달 접수 시작',
      summary: '60세 이상 어르신을 대상으로 한 가상의 손글씨 행사가 다음 달 접수를 시작한다. \'접수 예정\' 표시 확인용 샘플이다.',
      body: { type: 'doc', content: [p('가상의 샘플 문화센터가 어르신 손글씨 한마당을 연다. 접수는 다음 달부터다.')] },
      categorySlug: 'contests', type: 'contest', authorSlug: 'newsroom',
      publishedAt: iso(-2, 14), modifiedAt: iso(-2, 14),
      event: { name: '가상 어르신 손글씨 한마당 (샘플)', organizer: '샘플 문화센터 (가상)', startDate: ymd(12), endDate: ymd(40), deadlineText: '', venue: '샘플 문화센터 (가상)', target: '60세 이상', officialUrl: '', contact: '', checkedAt: ymd(-2) },
    },
    {
      ...base,
      id: uuid(7), revisionId: uuid(207), slug: 'sample-education-seminar',
      title: '[샘플] 한글 서체와 캘리그래피의 경계, 가상 학술 세미나 열려',
      summary: '서체 디자인과 캘리그래피의 차이를 다룬 가상의 학술 세미나 소식이다. 표기 유의어 검색 확인용 샘플이다.',
      body: { type: 'doc', content: [p('가상의 샘플 학회가 한글 서체와 캘리그래피의 경계를 주제로 세미나를 열었다.'), p('발표자들은 손글씨의 개성과 서체의 일관성을 어떻게 함께 다룰지 논의했다.')] },
      categorySlug: 'education', type: 'news', authorSlug: 'newsroom',
      publishedAt: iso(-8, 16), modifiedAt: iso(-8, 16),
      tags: ['학술'],
    },
    {
      ...base,
      id: uuid(8), revisionId: uuid(208), slug: 'sample-artwork-note',
      title: '[샘플 작품 해설] 「바람의 결」에 담긴 획의 속도',
      summary: '가상의 샘플 작품을 통해 굵은 획과 마른 붓질이 만드는 속도감을 읽어 본다.',
      body: { type: 'doc', content: [p('작품명: 바람의 결(샘플) · 작가: 샘플 작가 · 재료: 화선지에 먹 (가상)'), p('왼쪽 위에서 시작한 굵은 획은 끝으로 갈수록 마른 붓 자국을 남긴다.')] },
      categorySlug: 'columns', type: 'artwork', authorSlug: 'newsroom',
      publishedAt: iso(-12, 9), modifiedAt: iso(-12, 9),
      image: imgA, photos: [imgA],
      tags: ['작품 해설'],
    },
  ]

  for (const d of drafts) {
    const body = sanitizeBody(d.body)
    const article = publicArticleSchema.parse({ ...d, body, bodyText: bodyToText(body) })
    fs.writeFileSync(path.join(OUT, 'articles', `${article.slug}.json`), JSON.stringify(article, null, 2))
  }
  fs.writeFileSync(path.join(OUT, 'site.json'), JSON.stringify({ ...DEFAULT_SITE, featuredArticleId: uuid(2) }, null, 2))
  fs.writeFileSync(
    path.join(OUT, 'categories.json'),
    JSON.stringify(
      [
        { slug: 'exhibitions', name: '전시·행사', description: '전시, 행사, 시연회 소식', sortOrder: 10 },
        { slug: 'contests', name: '공모전', description: '캘리그라피·서예 공모전 모집과 결과 소식', sortOrder: 20 },
        { slug: 'artists', name: '작가 이야기', description: '작가 인터뷰와 작품 세계', sortOrder: 30 },
        { slug: 'columns', name: '칼럼', description: '전문가 칼럼과 작품 해설', sortOrder: 40 },
        { slug: 'education', name: '교육·학술', description: '교육, 학술, 연구 소식', sortOrder: 50 },
      ],
      null,
      2,
    ),
  )
  fs.writeFileSync(
    path.join(OUT, 'authors.json'),
    JSON.stringify(
      [
        { slug: 'newsroom', name: '편집국', title: '', bio: '한국캘리그라피신문 편집국입니다. (샘플)', links: [] },
        { slug: 'sample-reporter', name: '샘플 기자', title: '기자 (개발용 샘플)', bio: '개발용 샘플 작성자입니다. 실제 인물이 아닙니다.', links: [] },
      ],
      null,
      2,
    ),
  )
  console.log(`샘플 기사 ${drafts.length}건, 이미지 ${fs.readdirSync(MEDIA).length}개 생성 → ${path.relative(ROOT, OUT)}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
