// 도서관 찾기 — 지역(시·도 → 시·군·구) 목록·검사·검색어 (2026.12, 작업지시서 2·5절). 서버·브라우저 공용.
// 기기 저장(localStorage)은 lib/libraryRegionStore.ts.
// ⚠️ 시·군·구 목록은 scripts/library/areas.mjs와 같게(사이트 목록 src/data/librarySites.ts가 그 목록으로 생성됨).

export type LibrarySido = '서울' | '경기'
export type LibraryRegion = { sido: LibrarySido; area: string }

// 1차 오픈 지역 (가나다순)
export const LIBRARY_AREAS: Record<LibrarySido, string[]> = {
  서울: '강남구 강동구 강북구 강서구 관악구 광진구 구로구 금천구 노원구 도봉구 동대문구 동작구 마포구 서대문구 서초구 성동구 성북구 송파구 양천구 영등포구 용산구 은평구 종로구 중구 중랑구'.split(' '),
  경기: '가평군 고양시 과천시 광명시 광주시 구리시 군포시 김포시 남양주시 동두천시 부천시 성남시 수원시 시흥시 안산시 안성시 안양시 양주시 양평군 여주시 연천군 오산시 용인시 의왕시 의정부시 이천시 파주시 평택시 포천시 하남시 화성시'.split(' '),
}
export const OPEN_SIDOS: LibrarySido[] = ['서울', '경기']
// 아직 안 연 시·도 (가나다순) — 칩은 비활성, 누르면 '곧 오픈' 토스트
export const SOON_SIDOS = ['강원', '경남', '경북', '광주', '대구', '대전', '부산', '세종', '울산', '인천', '전남', '전북', '제주', '충남', '충북']

export const COMING_SOON_TEXT = '다른 지역도 곧 오픈할게요'

// 1차 오픈 지역에 있는 값인지 (저장값·API 입력 모두 이걸로 검사 — 없으면 다시 물어봄)
export function isOpenRegion(v: unknown): v is LibraryRegion {
  if (!v || typeof v !== 'object') return false
  const { sido, area } = v as { sido?: unknown; area?: unknown }
  return (sido === '서울' || sido === '경기') && typeof area === 'string' && LIBRARY_AREAS[sido].includes(area)
}

// 도서관 검색어 = 책 제목에서 부제(':' 뒤, ' - ' 뒤)와 괄호 안을 뺀 것. 띄어쓰기는 원래대로(사이트마다 결과가 달라짐)
export function libraryKeyword(title: string): string {
  const cut = title
    .replace(/\([^)]*\)|\[[^\]]*\]|（[^）]*）/g, ' ')
    .split(/\s*:\s*|\s+-\s+/)[0]
  const k = cut.replace(/\s+/g, ' ').trim()
  return k || title.trim()
}
