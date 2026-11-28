import type { ArticleType } from '../content/schema'

// 새 기사 형식: 고르면 분류(메뉴)와 기사 유형이 함께 정해지고, 작성 화면에서는 바꾸지 않는다.
// cat 은 분류 주소(slug). 운영 DB 의 분류 주소와 같아야 한다 (supabase/seed.sql · docs/DEPLOYMENT.md)
export const PRESETS = [
  { key: 'exhibition', cat: 'exhibitions', type: 'exhibition', label: '전시·행사 안내', help: '전시·행사의 기간과 장소가 일정표에 실립니다' },
  { key: 'exhibition-news', cat: 'exhibitions', type: 'news', label: '전시·행사 소식', help: '행사 결과, 현장 소식, 전시 리뷰' },
  { key: 'contest', cat: 'contests', type: 'contest', label: '공모전 모집', help: '접수 기간이 일정표와 D-day 로 나옵니다' },
  { key: 'contest-news', cat: 'contests', type: 'news', label: '공모전 결과·소식', help: '수상작 발표, 심사 소식, 출품 안내' },
  { key: 'interview', cat: 'artists', type: 'interview', label: '작가 인터뷰', help: '질문과 답으로 작가를 소개합니다' },
  { key: 'artwork', cat: 'artists', type: 'artwork', label: '작품 해설', help: '작품 한 점을 크게, 석문과 작품 정보를 함께' },
  { key: 'column', cat: 'columns', type: 'column', label: '칼럼', help: '필자의 의견 글이라는 표시가 붙습니다' },
  { key: 'education', cat: 'education', type: 'news', label: '교육·학술 소식', help: '학교·강좌·학술 발표 소식' },
] as const satisfies readonly { key: string; cat: string; type: ArticleType; label: string; help: string }[]

export type Preset = (typeof PRESETS)[number]
export const presetFor = (catSlug: string | undefined, type: string) => PRESETS.find((p) => p.cat === catSlug && p.type === type)
