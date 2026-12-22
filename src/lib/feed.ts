import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { unstable_cache } from 'next/cache'
import { RECOMMEND_GROUPS, sortGroupLabelsByAge } from '@/lib/groups'
import { HOME_PREVIEW_EXTRA, dailyPickPool, interleaveCurated, sortByGroupRanking } from '@/lib/ranking'
import { FEED_CACHE_TAG } from '@/lib/cacheTags'
import type { BookCard, GroupSectionData, OperatorTag, FeedData, GroupCardsData } from '@/lib/feedShared'
import { HOME_CARDS_PER_GROUP } from '@/lib/feedShared'
import { availableSlugs, displayNames, matchingGroups, matchingSlugs, passesAll, passesFilter, type TopicFilterValue } from '@/lib/topicDisplay'

// 홈 피드 = 책 1권 = 카드 1개 (기록 단위 아님 — CLAUDE.md 6.2/17장 책 단위 통합)
// 같은 책에 기록이 여러 개면 집계값(추천 N명·대표 반응·글밥 대표값)으로 묶는다.
//
// 성능 구조(2026.10, #2):
//   · 책별 집계는 DB 뷰 book_feed_cards가 수행(supabase/add_feed_views.sql) — 앱은 책 1권당 1행만 받는다.
//   · '마지막으로 받은 id 다음부터 1,000건'(keyset)으로 끝까지 나눠 조회 — Supabase API 행 제한으로 인한
//     누락이 없고, 조회 중 데이터가 바뀌어도 중복·누락이 없다. 뷰가 책 단위로 계산하므로 요청당 작업량 일정.
//   · 공개 집계는 unstable_cache로 캐시(태그 'feed'), 쓰기 시 revalidateFeed()로 즉시 만료.
//   · 사람마다 다른 '내가 저장함'과 날짜 시드 정렬은 캐시 밖에서 매 요청 처리.

// 시기 섹션당 최대 노출 카드 수 (기본 3개 노출 → 가로 스크롤로 최대 12개)

// 한 번에 요청하는 행 수. 서버 행 제한이 이보다 작아도 '마지막 id 다음부터' 이어 받으므로 누락 없음.
const PAGE_SIZE = 1000

// 무한 반복 방지 안전장치(1,000 × 10,000 = 1천만 행). 넘으면 오류로 처리(빈 결과는 캐시되지 않음).
const MAX_PAGES = 10_000

// book_feed_cards에서 가져오는 컬럼(뷰에 컬럼이 늘어도 페이로드가 불지 않게 명시)
const FEED_CARD_COLUMNS =
  'book_id, book_key, title, cover_image_url, published_date, bookmark_count, is_board_book, ' +
  'record_count, recommend_count, group_recommend_counts, reaction, density, latest_created_at, group_post_counts, ' +
  'op_slugs, op_categories, custom_topics'

// 카드 형태가 바뀌면 올린다 — 배포 후에도 남는 옛 캐시(다른 형태)를 쓰지 않게.
const PUBLIC_FEED_CACHE_KEY = ['public-feed', 'v5'] // v3: 주제 개편(op_slugs·tagSlugs) / v4: 큐레이션 책(isCurated, 2026.12.08) / v5: 시기별 추천 수(2026.12.23)

export type { BookCard, GroupSectionData, OperatorTag, FeedData, GroupCardsData, CardSort } from '@/lib/feedShared'
export { CARD_SORT_LABELS, sortCardsBy } from '@/lib/feedShared'

// book_feed_cards 뷰의 한 행
interface FeedCardRow {
  book_id: string
  book_key: string | null
  title: string | null
  cover_image_url: string | null
  published_date: string | null
  bookmark_count: number
  is_board_book: boolean
  record_count: number
  recommend_count: number
  group_recommend_counts: Record<string, number> | null // 시기별 추천 수(2026.12.23 data 탭) — 없는 시기는 0
  reaction: number | null
  density: number
  latest_created_at: string
  group_post_counts: Record<string, number> // 시기별 자격 기록 수 — 키 = 이 책의 시기 합집합
  op_slugs: string[] // 태그 slug(숨김 포함): 최근 기록에 처음 등장한 순
  op_categories: string[]
  custom_topics: string[]
}

// 캐시에 저장되는 공개 데이터 (사람마다 다른 값은 넣지 않는다)
interface PublicFeed {
  operatorTags: OperatorTag[]
  cards: BookCard[] // bookmarkedByMe는 항상 false — 요청마다 덧씌운다
  groupRecordCounts: Record<string, number> // 직렬화 가능한 객체(Map 불가)
}

// keyset 페이지네이션: 정렬 키(유일값) 기준으로 '마지막으로 받은 값 다음부터' 끝까지 반복.
// 빈 페이지가 오면 종료. 오류는 던진다(빈 결과가 캐시되지 않게).
async function fetchAllByKey<T>(
  key: keyof T & string,
  fetchPage: (after: string | null) => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const all: T[] = []
  let after: string | null = null
  for (let i = 0; i < MAX_PAGES; i++) {
    const { data, error } = await fetchPage(after)
    if (error) throw error
    const rows = data ?? []
    if (rows.length === 0) return all
    all.push(...rows)
    after = String(rows[rows.length - 1][key])
  }
  throw new Error('fetchAllByKey(' + key + '): page limit exceeded')
}

// 캐시 함수 안에서는 쿠키를 쓸 수 없으므로 쿠키 없는 공개(anon) 클라이언트를 쓴다.
// 공개 읽기 데이터만 조회(뷰는 security_invoker라 anon의 RLS가 그대로 적용됨).
function createAnonClient(): SupabaseClient {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } }
  )
}

// 책 카드용 주제 = 운영자 하위 태그 + 커스텀 태그. 단, 커스텀 태그가 운영자 태그의 '카테고리명'이나
// 운영자 태그명과 겹치면 드롭(예: 커스텀 '가족' + 운영자 '엄마'(카테고리 가족) → '가족' 제거).
function topicsFor(row: FeedCardRow, bySlug: Map<string, OperatorTag>): string[] {
  const names = displayNames(row.op_slugs, bySlug) // 세부가 있으면 세부 이름만, 숨김 태그도 표시
  const opNames = new Set(names)
  const categories = new Set(row.op_categories)
  const result = [...names]
  for (const c of row.custom_topics) if (!categories.has(c) && !opNames.has(c)) result.push(c)
  return result
}

// 큐레이션 책(기록 없이 운영자가 등록) — 뷰가 운영자 시기마다 0을 넣는다(group_post_counts 값이 모두 0).
// ⚠️ 뷰의 새 칸 is_curated는 읽지 않는다(뷰를 바꾸기 전 배포 때 오류가 나서 — data 탭 요청 2026.12.08)
const isCuratedRow = (row: FeedCardRow) => {
  const counts = Object.values(row.group_post_counts ?? {})
  return counts.length > 0 && counts.every((c) => c === 0)
}

function toCard(row: FeedCardRow, bySlug: Map<string, OperatorTag>): BookCard {
  const curated = isCuratedRow(row)
  return {
    bookId: row.book_id,
    isbn: row.book_key ?? '',
    title: row.title ?? '(제목 없음)',
    cover: row.cover_image_url,
    recordCount: row.record_count,
    recommendUserCount: row.recommend_count,
    groupRecommendCounts: row.group_recommend_counts ?? {},
    reaction: curated ? 0 : row.reaction ?? 2, // 큐레이션 책은 반응 없음(0 → 카드에 캡션 안 보임)
    density: row.density,
    groups: sortGroupLabelsByAge(Object.keys(row.group_post_counts)), // 시기는 순서형 — 항상 연령 오름차순
    topics: topicsFor(row, bySlug),
    tagSlugs: row.op_slugs,
    latestCreatedAt: row.latest_created_at,
    publishedDate: row.published_date,
    bookmarkCount: row.bookmark_count,
    bookmarkedByMe: false,
    isBoardBook: row.is_board_book,
    isCurated: curated,
  }
}

async function fetchOperatorTagsOrThrow(supabase: SupabaseClient): Promise<OperatorTag[]> {
  const { data, error } = await supabase
    .from('operator_tags')
    .select('id, slug, name, level, parent_id, tag_category, sort_order, is_active')
    .order('sort_order', { ascending: true })
  if (error) throw error
  type Row = { id: string; slug: string; name: string; level: 'topic' | 'detail'; parent_id: string | null; tag_category: string | null; sort_order: number; is_active: boolean }
  const rows = (data as Row[] | null) ?? []
  const slugById = new Map(rows.map((r) => [r.id, r.slug]))
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    level: r.level,
    parent: r.parent_id ? slugById.get(r.parent_id) ?? null : null,
    category: r.tag_category ?? '',
    sortOrder: r.sort_order,
    isActive: r.is_active,
  }))
}

// 운영자 태그 전체(숨김 포함 — 큰 분류 필터에 개편 전 태그도 포함되게). 실패 시 빈 배열.
export async function fetchOperatorTags(supabase: SupabaseClient): Promise<OperatorTag[]> {
  try {
    return await fetchOperatorTagsOrThrow(supabase)
  } catch (error) {
    console.error('fetchOperatorTags error:', error)
    return []
  }
}

// 공개 피드 집계(캐시). 정렬은 하지 않는다 — 날짜 시드 정렬을 매 요청 적용하기 위해.
const getPublicFeed = unstable_cache(
  async (): Promise<PublicFeed> => {
    const supabase = createAnonClient()
    const [operatorTags, rows] = await Promise.all([
      fetchOperatorTagsOrThrow(supabase),
      fetchAllByKey<FeedCardRow>('book_id', (after) => {
        let q = supabase
          .from('book_feed_cards')
          .select(FEED_CARD_COLUMNS)
          .order('book_id')
          .limit(PAGE_SIZE)
        if (after) q = q.gt('book_id', after)
        return q.returns<FeedCardRow[]>()
      }),
    ])

    // 시기별 누적 기록 수(정렬 전환 임계값 판정용) = 책별 시기 기록 수의 합
    const groupRecordCounts: Record<string, number> = {}
    for (const r of rows) {
      for (const [g, c] of Object.entries(r.group_post_counts)) {
        groupRecordCounts[g] = (groupRecordCounts[g] ?? 0) + c
      }
    }
    const bySlug = new Map(operatorTags.map((t) => [t.slug, t]))
    return { operatorTags, cards: rows.map((r) => toCard(r, bySlug)), groupRecordCounts }
  },
  PUBLIC_FEED_CACHE_KEY,
  { tags: [FEED_CACHE_TAG], revalidate: 60 } // 쓰기 시 즉시 만료, 60초는 누락 대비 안전망
)

// 조회 실패 시 null — 빈 결과를 캐시하지 않고(캐시 함수가 던짐) 이번 요청만 빈 화면으로 처리.
async function loadPublicFeed(): Promise<PublicFeed | null> {
  try {
    return await getPublicFeed()
  } catch (error) {
    console.error('getPublicFeed error:', error)
    return null
  }
}

// 로그인 사용자가 저장한 책 id (사람마다 다르므로 캐시하지 않음). 실패 시 빈 집합.
async function fetchMyBookmarkIds(
  supabase: SupabaseClient,
  userId?: string
): Promise<Set<string>> {
  if (!userId) return new Set()
  try {
    const rows = await fetchAllByKey<{ book_id: string }>('book_id', (after) => {
      let q = supabase
        .from('bookmarks')
        .select('book_id')
        .eq('user_id', userId)
        .order('book_id')
        .limit(PAGE_SIZE)
      if (after) q = q.gt('book_id', after)
      return q.returns<{ book_id: string }[]>()
    })
    return new Set(rows.map((r) => r.book_id))
  } catch (error) {
    console.error('bookmarks fetch error:', error)
    return new Set()
  }
}

// 캐시된 카드 객체는 직접 수정하지 않고 새 객체로 덧씌운다.
function withBookmarks(cards: BookCard[], mine: Set<string>): BookCard[] {
  if (mine.size === 0) return cards
  return cards.map((c) => (mine.has(c.bookId) ? { ...c, bookmarkedByMe: true } : c))
}

export async function getFeedData(
  supabase: SupabaseClient,
  filter: TopicFilterValue,
  userId?: string
): Promise<FeedData> {
  const [feed, mine, myPostRows] = await Promise.all([
    loadPublicFeed(),
    fetchMyBookmarkIds(supabase, userId),
    // '내 기록 제외'(홈, 기본 켬)용 — 내가 기록한 책(삭제 제외)
    userId
      ? supabase.from('posts').select('book_id').eq('user_id', userId).is('hidden_at', null)
      : Promise.resolve({ data: null }),
  ])
  const myBookIds = [...new Set(((myPostRows.data as { book_id: string }[] | null) ?? []).map((r) => r.book_id))]
  const myBookSet = new Set(myBookIds)

  const cards = feed?.cards ?? []
  // 주제 = 주제+그 세부 / 세부 = 그 세부 / 큰 분류 = 그 분류의 모든 태그(숨김 포함) — lib/topicDisplay
  // 여러 개 고르면 고른 주제를 모두 가진 책만(2026.12.04)
  const groupsMatch = matchingGroups(filter, feed?.operatorTags ?? [])
  const filtered = cards.filter((c) => passesAll(c.tagSlugs, groupsMatch))

  const sections: GroupSectionData[] = RECOMMEND_GROUPS.map((g) => {
    const inGroup = filtered.filter((c) => c.groups.includes(g.label))
    const ranked = sortByGroupRanking(inGroup, feed?.groupRecordCounts[g.label] ?? 0, g.label)
    // 화면(FeedSections)이 '내 기록 제외' 상태에 맞춰 앞 3칸(시기 간 중복 제거·오늘의 책)·큐레이션 4칸마다를 정하고 12권으로 자른다(lib/ranking buildHomePreview).
    // 그래서 두 상태(내 기록 포함/제외) 모두의 12권 + 앞 칸에서 밀릴 여유분 + 오늘의 책 후보가 들어가게 합쳐서, 순서는 정렬 그대로 보낸다
    const notMine = ranked.filter((c) => !myBookSet.has(c.bookId))
    // 오늘의 책 후보 — 내 기록 포함/제외 두 상태 모두 채워지게(같은 시드라 앞쪽 순서는 같음, 제외 상태용 후보를 뒤에 덧붙임)
    const dailyPool = [...new Set([...dailyPickPool(ranked, g.label), ...dailyPickPool(notMine, g.label)])]
    const pick = new Set([
      ...[
        ...interleaveCurated(ranked).slice(0, HOME_CARDS_PER_GROUP + HOME_PREVIEW_EXTRA),
        ...interleaveCurated(notMine).slice(0, HOME_CARDS_PER_GROUP + HOME_PREVIEW_EXTRA),
      ].map((c) => c.bookId),
      ...dailyPool,
    ])
    const top = ranked.filter((c) => pick.has(c.bookId))
    return {
      value: g.value,
      label: g.label,
      ageRange: g.ageRange,
      cards: withBookmarks(top, mine), // 노출되는 카드에만 덧씌움
      dailyPool,
    }
  })

  // 주제를 하나 이상 골랐으면, 걸린 책 전체(시기 12권 자르기 전)의 주제 — 필터 바가 더 고를 칩을 이것만 남김
  // '내 기록 제외'(기본 켬)일 때는 내 기록 책을 뺀 쪽 — 내 책에만 붙은 주제를 눌러 0권이 되지 않게
  // 홈 시기 섹션에 들어가는 책만(시기가 없는 책은 홈에 안 나옴)
  const picking = Boolean(filter.tags?.length)
  const shownBooks = filtered.filter((c) => c.groups.some((l) => RECOMMEND_GROUPS.some((g) => g.label === l)))
  const availableTags = picking ? availableSlugs(shownBooks, feed?.operatorTags ?? []) : null
  const availableTagsNotMine = picking
    ? availableSlugs(shownBooks.filter((c) => !myBookSet.has(c.bookId)), feed?.operatorTags ?? [])
    : null

  return { operatorTags: feed?.operatorTags ?? [], sections, myBookIds, availableTags, availableTagsNotMine }
}

// 그룹 전체보기: 해당 시기 카드 전체(캡 없음)를 홈과 동일한 랭킹으로 정렬해 반환.
// 잘못된 그룹 value면 null.
export async function getGroupCards(
  supabase: SupabaseClient,
  groupValue: string,
  userId?: string
): Promise<GroupCardsData | null> {
  const group = RECOMMEND_GROUPS.find((g) => g.value === groupValue)
  if (!group) return null

  const [feed, mine] = await Promise.all([loadPublicFeed(), fetchMyBookmarkIds(supabase, userId)])
  const inGroup = (feed?.cards ?? []).filter((c) => c.groups.includes(group.label))
  const sorted = sortByGroupRanking(inGroup, feed?.groupRecordCounts[group.label] ?? 0, group.label)

  return {
    value: group.value,
    label: group.label,
    ageLabel: group.ageLabel,
    cards: withBookmarks(sorted, mine),
  }
}

// ---------- 시기 × 주제 조합 페이지 (SEO 2번 묶음, 2026.12.16 운영자) ----------
// '돌아기 동물 그림책'처럼 시기+주제로 묻는 검색·AI 질문에 맞는 페이지(/group/[group]/[topic]).
// 공개 피드 캐시에서 고르므로 추가 DB 조회가 없다. 얇은 페이지(책이 너무 적음)는 만들지 않는다.
export const TOPIC_PAGE_MIN_BOOKS = 3

export interface GroupTopicPage {
  group: string // 시기 value
  label: string // 시기 한글
  slug: string // 주제 slug
  name: string // 주제 이름
  count: number
}

// 활성 '주제'(세부 제외) 중 그 시기에 책이 TOPIC_PAGE_MIN_BOOKS권 이상인 조합 — 책 많은 순
function topicPagesFrom(feed: PublicFeed, groupValue?: string): GroupTopicPage[] {
  const topics = feed.operatorTags.filter((t) => t.level === 'topic' && t.isActive)
  const out: GroupTopicPage[] = []
  for (const g of RECOMMEND_GROUPS) {
    if (groupValue && g.value !== groupValue) continue
    const inGroup = feed.cards.filter((c) => c.groups.includes(g.label))
    for (const t of topics) {
      const match = matchingGroups({ tags: [t.slug] }, feed.operatorTags)
      const count = inGroup.filter((c) => passesAll(c.tagSlugs, match)).length
      if (count >= TOPIC_PAGE_MIN_BOOKS) out.push({ group: g.value, label: g.label, slug: t.slug, name: t.name, count })
    }
  }
  return out.sort((a, b) => b.count - a.count)
}

export async function listGroupTopicPages(groupValue?: string): Promise<GroupTopicPage[]> {
  const feed = await loadPublicFeed()
  return feed ? topicPagesFrom(feed, groupValue) : []
}

// 한 조합 페이지의 카드(시기 정렬 그대로) — 없는 시기·주제이거나 책이 기준 미만이면 null(페이지 없음)
export async function getGroupTopicCards(
  supabase: SupabaseClient,
  groupValue: string,
  slug: string,
  userId?: string
): Promise<{ page: GroupTopicPage; ageLabel: string; cards: BookCard[] } | null> {
  const group = RECOMMEND_GROUPS.find((g) => g.value === groupValue)
  if (!group) return null
  const [feed, mine] = await Promise.all([loadPublicFeed(), fetchMyBookmarkIds(supabase, userId)])
  // 피드 조회 실패는 '없는 페이지'(404)가 아니라 오류로 — 검색엔진이 일시 장애를 삭제로 오해하지 않게
  if (!feed) throw new Error('public feed unavailable')
  const page = topicPagesFrom(feed, groupValue).find((p) => p.slug === slug)
  if (!page) return null
  const match = matchingGroups({ tags: [slug] }, feed.operatorTags)
  const inGroup = feed.cards.filter((c) => c.groups.includes(group.label) && passesAll(c.tagSlugs, match))
  const sorted = sortByGroupRanking(inGroup, feed.groupRecordCounts[group.label] ?? 0, group.label)
  return { page, ageLabel: group.ageLabel, cards: withBookmarks(sorted, mine) }
}

// ---------- 운영자 '서비스 규모' 경고용 (마이페이지) ----------
// 캐시된 공개 피드에서 계산하므로 추가 DB 조회가 없다. 기준을 넘기 전에 구조 전환(CLAUDE.md 성능 단계 2)을 하기 위한 신호.

// Next 데이터 캐시 항목 한도(node_modules/next .../incremental-cache: 2MB 초과 시 운영=저장 생략·경고, 개발=오류).
export const FEED_CACHE_LIMIT = 2 * 1024 * 1024
// 그룹 더보기는 한 시기의 카드를 한 번에 보낸다 — 이 이상이면 모바일에서 무거워져 '더 불러오기' 전환 필요.
export const GROUP_PAGE_BOOK_LIMIT = 1000

export interface FeedScale {
  feedBooks: number // 피드에 노출 자격이 있는 책 수(캐시 카드 수)
  cacheSize: number // Next가 한도를 재는 방식과 같은 기준의 크기
  largestGroup: { label: string; books: number }
}

export async function getFeedScale(): Promise<FeedScale | null> {
  const feed = await loadPublicFeed()
  if (!feed) return null
  // Next는 결과를 JSON 문자열로 담은 캐시 항목 전체를 다시 직렬화해 그 길이로 한도를 잰다 → 이중 직렬화로 맞춘다.
  const cacheSize = JSON.stringify(JSON.stringify(feed)).length
  const largestGroup = RECOMMEND_GROUPS.map((g) => ({
    label: g.label,
    books: feed.cards.filter((c) => c.groups.includes(g.label)).length,
  })).reduce((a, b) => (b.books > a.books ? b : a))
  return { feedBooks: feed.cards.length, cacheSize, largestGroup }
}

// ---------- 홈 검색 '주제로 찾은 책' (DECISIONS 15장) ----------
// 공개 피드 캐시의 카드에서 그 태그(주제면 세부 포함)가 달린 책을 고른다 — 추가 DB 조회 없음.
export async function getCardsByTag(tagSlug: string): Promise<BookCard[]> {
  const feed = await loadPublicFeed()
  if (!feed) return []
  const match = matchingSlugs({ tag: tagSlug }, feed.operatorTags)
  return feed.cards
    .filter((c) => passesFilter(c.tagSlugs, match))
    .sort((a, b) => b.recordCount - a.recordCount || b.recommendUserCount - a.recommendUserCount)
}
