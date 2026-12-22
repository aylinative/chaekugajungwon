// 홈 피드·그룹 더보기에서 서버와 클라이언트가 함께 쓰는 타입·정렬 유틸.
// ⚠️ 서버 전용 API(next/cache, DB 클라이언트 등)를 여기에 import하지 말 것 —
//    클라이언트 컴포넌트(FeedSections·GroupBrowser 등)가 이 파일을 가져간다. 서버 로직은 lib/feed.ts.
import type { FilterTag } from '@/lib/topicDisplay'

export interface BookCard {
  bookId: string
  isbn: string // books.book_key — /book/[isbn] slug
  title: string
  cover: string | null
  recordCount: number // 이 책의 기록 수(반응 무관 전체)
  recommendUserCount: number // 추천한 사람 수 (책 단위 distinct user)
  groupRecommendCounts: Record<string, number> // 시기별 추천 수(뷰 group_recommend_counts, 2026.12.23) — 시기 섹션 정렬 1순위
  reaction: number // 대표 반응 = 노출 자격(≥2) 기록들의 최빈값
  density: number // 글밥량 대표값 = 최빈값
  groups: string[] // 노출 자격 기록들의 시기 합집합 (여러 섹션 등장 가능, 섹션당 1번)
  topics: string[] // 보여줄 주제 이름(세부 우선, '#' 없이)
  tagSlugs: string[] // 이 책 자격 기록들에 달린 태그 slug(숨김 포함) — 주제·큰 분류 필터용
  latestCreatedAt: string
  publishedDate: string | null // books.published_date — '신간순' 정렬용
  bookmarkCount: number // books.bookmark_count (트리거 동기화 값)
  bookmarkedByMe: boolean
  isBoardBook: boolean // 보드북 여부(씨앗·새싹 배지용)
  isCurated: boolean // 큐레이션 책 — 기록 없이 운영자가 책+주제+추천 시기로 등록(2026.12.08). 반응 캡션 없음, 섹션 맨 뒤
}

export interface GroupSectionData {
  value: string
  label: string
  ageRange: string
  cards: BookCard[]
  dailyPool?: string[] // 홈 3번째 칸 후보 — 그 시기 '자꾸 꺼내봐요' 책 id, 날짜 시드 순(lib/ranking dailyPickPool)
}

// 필터·표시용 태그 (숨김 포함). 기록하기 화면은 /api/topics를 쓴다.
export type OperatorTag = FilterTag

export interface FeedData {
  operatorTags: OperatorTag[]
  sections: GroupSectionData[]
  myBookIds: string[] // 내가 기록한 책(삭제 제외) — 홈 '내 기록 제외'용, 로그인 안 했으면 빈 배열
  availableTags: string[] | null // 주제를 고른 뒤 더 고를 수 있는 주제 slug(걸린 책들의 주제) — 안 골랐으면 null (2026.12.05)
  availableTagsNotMine: string[] | null // 위와 같되 내 기록 책을 뺀 것 — 홈 '내 기록 제외'가 켜져 있을 때
}

// 홈 시기 섹션 미리보기 권 수. 서버는 '이 수 + 그 시기의 내 기록 수'만큼 보내고, 화면이 내 기록을 뺀 뒤 이 수로 자른다
export const HOME_CARDS_PER_GROUP = 12

export interface GroupCardsData {
  value: string
  label: string
  ageLabel: string
  cards: BookCard[]
}

// 카드 정렬 방식 (홈 섹션·그룹 더보기 공용 드롭다운).
export type CardSort = 'recommend' | 'published' | 'title'

export const CARD_SORT_LABELS: Record<CardSort, string> = {
  recommend: '추천순',
  published: '신간순',
  title: '제목순',
}

// 'recommend'는 서버 랭킹(sortByGroupRanking) 순서를 그대로 유지한다(재정렬 안 함).
// 'published'=출간일 최신 먼저(없는 값 맨 뒤), 'title'=제목 오름차순(한글 로케일).
export function sortCardsBy(cards: BookCard[], sort: CardSort): BookCard[] {
  if (sort === 'recommend') return cards
  const copy = [...cards]
  if (sort === 'published') {
    copy.sort((a, b) => {
      if (!a.publishedDate && !b.publishedDate) return 0
      if (!a.publishedDate) return 1
      if (!b.publishedDate) return -1
      return b.publishedDate.localeCompare(a.publishedDate)
    })
  } else {
    copy.sort((a, b) => a.title.localeCompare(b.title, 'ko'))
  }
  return copy
}
