// 편집국 메뉴 묶음 (서버·클라이언트 공용). 이름은 쉬운 말, 설명은 ‘누르면 무엇을 하는지’ 한 줄.
// ‘편집국 첫 화면’(편집국 시작점)과 ‘신문 첫 화면’(독자가 보는 홈)을 이름으로 구별한다.
export type NavItem = { href: string; label: string; desc: string; icon?: IconName }
export type IconName = 'home' | 'list' | 'calendar' | 'trash' | 'layout' | 'photo' | 'id' | 'type' | 'doc' | 'user' | 'tag' | 'clock' | 'search' | 'pen'

export const START: NavItem = { icon: 'home', href: '/admin', label: '편집국 첫 화면', desc: '오늘 할 일과 신문 1면' }

export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  {
    title: '기사',
    items: [
      { icon: 'list', href: '/admin/articles', label: '기사 목록', desc: '쓴 기사를 찾아 고치거나 독자 화면에서 내립니다' },
      { icon: 'calendar', href: '/admin/contests', label: '공모전·전시 일정', desc: '마감일·전시 날짜를 한눈에 봅니다' },
      { icon: 'trash', href: '/admin/trash', label: '휴지통', desc: '지운 기사를 되살립니다' },
    ],
  },
  {
    title: '사진',
    items: [{ icon: 'photo', href: '/admin/media', label: '사진 보관함', desc: '올린 사진의 설명과 사용 허락을 고칩니다' }],
  },
  {
    title: '신문사 정보',
    items: [
      { icon: 'id', href: '/admin/settings/registration', label: '등록 정보', desc: '발행인·주소·연락처 (모든 화면 아래에 표시)' },
      { icon: 'type', href: '/admin/settings', label: '신문 이름·소개', desc: '신문 이름, 이름 아래 한 줄 문구, 신문 설명' },
      { icon: 'doc', href: '/admin/settings/pages', label: '안내 문서', desc: '신문 소개, 개인정보처리방침 등 6가지' },
      { icon: 'user', href: '/admin/authors', label: '기자', desc: '기사에 이름이 나가는 기자' },
      { icon: 'tag', href: '/admin/categories', label: '기사 분야', desc: '독자 화면 메뉴의 이름과 순서' },
    ],
  },
  {
    title: '관리',
    items: [
      { icon: 'clock', href: '/admin/releases', label: '발행 기록', desc: '독자 화면에 반영된 기록' },
      { icon: 'search', href: '/admin/seo', label: '검색 노출', desc: '구글·네이버 검색 설정과 점검' },
    ],
  },
]
