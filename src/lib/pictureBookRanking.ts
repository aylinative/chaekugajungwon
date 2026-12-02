// 그림책 검색 결과 재정렬 — 검색처(예스24·국립중앙도서관, 전환 전엔 카카오) 결과의 카테고리 노이즈를 라우트 내부에서 정리.
// ※ 카카오 책 검색은 2027.01.02(NL_START_AT)부터 부르지 않는다 — '판 정보 없으면 제목만으로 1권' 규칙은 그 전 카카오 결과용.
// 부가기호가 없는 상업 DB 한계를 '출판사 부스트 + 문제집/세트 페널티 + 개정판 중복정리'로 보완.
// ※ 후속: PICTURE_PUBLISHERS 시드를 우리 books(서로 다른 기록 ≥2건 달린 출판사) 자동 도출로 전환하면
//   이 하드코딩 목록은 축소/제거 가능. (CLAUDE.md Deferred TODO)

export interface BookItem {
  title: string
  author: string
  publisher: string
  pubDate: string
  cover: string
  link: string
  isbn13: string
  isOutOfPrint: boolean
  description?: string // 책 소개(태그 제거) — 기록하기 주제 추천 매칭 + 책 페이지 소개 (카카오는 잘려서 옴)
  isBoardBook?: boolean // 판형 '보드북' 또는 제목에 '보드북' — 기록하기 보드북 체크 미리 켜기용 (2026.11.17)
  source?: 'yes24' | 'kakao' | 'nl' // 어느 검색처에서 왔는지 (nl = 국립중앙도서관, 2027.01.02~) (출처 표기는 저장된 링크 도메인으로 판단)
  salePoint?: number // 예스24 판매지수 — 같은 제목의 다른 판 정렬용 (카카오는 없음)
  editionKey?: string // 예스24 '같은 판' 판정값 = 출판사|판형|가로x세로 — 같으면 같은 표지(재출간)로 본다 (카카오는 없음)
}

// ① 시드: 그림책/유아 강세 출판사(부분일치). 콜드스타트용.
export const PICTURE_PUBLISHERS = [
  '한림출판사', '보림', '시공주니어', '비룡소', '사계절', '웅진주니어', '웅진씽크빅', '국민서관',
  '길벗어린이', '책읽는곰', '창비', '미디어창비', '한솔수북', '더큰', '제이와이북스', 'JYBooks',
  '어스본코리아', '다산어린이', '블루래빗', '스토리보울', '문학동네어린이', '노란상상', '노란돼지',
  '천개의바람', '북극곰', '봄봄', '키즈엠', '그레이트북스', '애플비', '청어람아이', '아이세움',
  '한울림어린이', '주니어김영사', '상상의집', '소원나무', '위즈덤하우스', '계림', '예림당', '을파소',
  '삼성출판사', '풀빛', '재미마주', '키위북스', '나는별', '토토북', '현북스', '스콜라', '뜨인돌어린이',
]

// ③ 구조적 페널티: 명백한 비그림책(문제집/세트/학년). 거의 불변.
const NON_PICTURE_TITLE = /문제집|자습서|기출|모의고사|워크북|전과목|세트|전집|\d\s*학년|\d\s*-\s*\d/

const norm = (s: string) => (s ?? '').replace(/\s+/g, '').toLowerCase()
export const isPicturePublisher = (p = '') => PICTURE_PUBLISHERS.some((n) => p.includes(n))

function score(it: BookItem, nq: string): number {
  const t = norm(it.title)
  let s = 0
  if (t === nq) s += 1000 // 제목 정확 일치
  else if (t.startsWith(nq)) s += 500 // 접두 일치
  if (isPicturePublisher(it.publisher)) s += 200 // 그림책 출판사 부스트
  if (NON_PICTURE_TITLE.test(it.title ?? '')) s -= 150 // 문제집/세트 페널티
  return s
}

// 같은 제목 정리 (2026.11.25 운영자 — 예스24 전환 후):
// ① 제목·표지가 같은 책(같은 책의 재출간) → 출간일 최신 1권만. 표지는 주소로 비교할 수 없어(상품마다 다름)
//    '출판사 + 판형 + 크기'가 같으면 같은 표지로 본다(editionKey). 카카오처럼 판 정보가 없으면 예전처럼 제목만으로 1권.
// ② 제목은 같고 판이 다른 책(보드북·양장·다른 출판사판 등) → 모두 보여 주되 판매지수(salePoint) 높은 순.
// ⚠️ 정확히 같은 제목만 같은 묶음(부제 다른 시리즈는 따로).
function dedupSameEdition(items: BookItem[]): BookItem[] {
  const byEdition = new Map<string, BookItem>()
  for (const it of items) {
    const k = `${norm(it.title)}|${it.editionKey ?? ''}`
    const prev = byEdition.get(k)
    if (!prev || (it.pubDate || '') > (prev.pubDate || '')) byEdition.set(k, it)
  }
  return [...byEdition.values()]
}

const newer = (a: BookItem, b: BookItem) => (b.pubDate || '').localeCompare(a.pubDate || '')
const bySales = (a: BookItem, b: BookItem) => (b.salePoint ?? -1) - (a.salePoint ?? -1) || newer(a, b)

export function rerankBooks(items: BookItem[], query: string): BookItem[] {
  const nq = norm(query)
  // 같은 제목끼리 묶어 한자리에 — 묶음 안은 판매지수순, 묶음끼리는 점수(정확일치·접두·출판사·페널티) → 최신 출간일
  const groups = new Map<string, { items: BookItem[]; s: number; latest: string }>()
  for (const it of dedupSameEdition(items)) {
    const k = norm(it.title)
    const g = groups.get(k) ?? { items: [], s: -Infinity, latest: '' }
    g.items.push(it)
    g.s = Math.max(g.s, score(it, nq))
    if ((it.pubDate || '') > g.latest) g.latest = it.pubDate || '' // 묶음 안 가장 최신 출간일
    groups.set(k, g)
  }
  return [...groups.values()]
    .map((g) => ({ ...g, items: g.items.sort(bySales) }))
    .sort((a, b) => b.s - a.s || b.latest.localeCompare(a.latest))
    .flatMap((g) => g.items)
}
