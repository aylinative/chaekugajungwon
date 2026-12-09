'use client'

import { useMemo, useState } from 'react'
import FeedToggle from './FeedToggle'
import { useSearchParams } from 'next/navigation'
import { useFeedToggle } from '@/lib/feedToggles'
import BookCardItem from './BookCard'
import TopicFilter from '@/components/feed/TopicFilter'
import { openLoginSheet } from '@/components/auth/LoginSheet'
import { availableSlugs, matchingGroups, parseTopicTags, passesAll, type TopicFilterValue } from '@/lib/topicDisplay'
import {
  sortCardsBy,
  CARD_SORT_LABELS,
  type CardSort,
  type BookCard,
  type OperatorTag,
} from '@/lib/feedShared'

// 그룹(시기) 전체보기 브라우저 — 3번 개편.
// - 주제 필터: 홈과 같은 큰 분류 → 주제 → 세부 (TopicFilter, 여기선 화면 안에서 필터).
// - 내 기록 제외 토글: 내가 이미 기록(posts)한 책 카드를 목록에서 뺀다.
// - 정렬 드롭다운: 추천순(기본, 서버 랭킹 유지)/신간순/제목순. lib/feed.ts sortCardsBy 공용.
// - 표지 3열 그리드(홈 카드 크기감).
// - 토글·정렬·주제 필터는 주소(?mine=1&sort=…&cat=…&tag=…)에 남긴다 — 책을 보고 뒤로가기로 돌아와도 그대로 (2026.11.05 운영자)
const SORT_OPTIONS: CardSort[] = ['recommend', 'published', 'title']

// 주소 갱신만(화면 이동 없음) — 뒤로가기로 돌아오면 이 주소로 다시 그려진다
function saveToUrl(state: { filter: TopicFilterValue; sort: CardSort }) {
  const url = new URL(window.location.href)
  const set = (k: string, v: string | undefined) => (v ? url.searchParams.set(k, v) : url.searchParams.delete(k))
  url.searchParams.delete('mine') // '내 기록 제외'는 주소 대신 세션 쿠키(lib/feedToggles, 2026.12.10)
  set('sort', state.sort === 'recommend' ? undefined : state.sort)
  set('cat', state.filter.cat)
  set('tags', state.filter.tags?.length ? state.filter.tags.join(',') : undefined)
  url.searchParams.delete('tag') // 옛 한 개 주소는 tags로 옮김
  window.history.replaceState(window.history.state, '', url.pathname + url.search)
}

export default function GroupBrowser({
  cards,
  operatorTags,
  myBookIds,
  isLoggedIn,
  showBoardBook,
  excludeMinePref: serverExcludeMine,
}: {
  cards: BookCard[]
  operatorTags: OperatorTag[]
  myBookIds: string[]
  isLoggedIn: boolean
  showBoardBook: boolean
  excludeMinePref: boolean // 서버가 세션 쿠키로 읽은 '내 기록 제외'
}) {
  const params = useSearchParams()
  const [filter, setFilterState] = useState<TopicFilterValue>(() => ({
    cat: params.get('cat') ?? undefined,
    tags: parseTopicTags(params.getAll('tags'), params.getAll('tag')),
  }))
  // '내 기록 제외' — 세션 시작 땐 켬, 그 세션 동안은 홈과 같은 마지막 선택(lib/feedToggles 세션 쿠키, 2026.12.10 운영자)
  const [excludeMinePref, setExcludeMinePref] = useFeedToggle('excludeMine', serverExcludeMine)
  const excludeMine = isLoggedIn && excludeMinePref
  const [sort, setSortState] = useState<CardSort>(() => {
    const v = params.get('sort') as CardSort | null
    return v && SORT_OPTIONS.includes(v) ? v : 'recommend'
  })
  const setFilter = (v: TopicFilterValue) => {
    setFilterState(v)
    saveToUrl({ filter: v, sort })
  }
  const setSort = (v: CardSort) => {
    setSortState(v)
    saveToUrl({ filter, sort: v })
  }

  const match = useMemo(() => matchingGroups(filter, operatorTags), [filter, operatorTags])
  const mineSet = useMemo(() => new Set(myBookIds), [myBookIds])
  const visible = useMemo(() => {
    const filtered = cards.filter(
      (c) =>
        passesAll(c.tagSlugs, match) &&
        (!excludeMine || !mineSet.has(c.bookId))
    )
    return sortCardsBy(filtered, sort)
  }, [cards, match, excludeMine, mineSet, sort])
  // 책 페이지에서 좌우로 넘길 목록 = 지금 보이는 순서(필터·정렬 반영)
  const navIsbns = useMemo(() => visible.map((c) => c.isbn), [visible])
  // 주제를 고른 뒤에는 지금 보이는 책(내 기록 제외 반영)에 붙은 주제만 더 고를 수 있게 (2026.12.05)
  const available = useMemo(
    () => (filter.tags?.length ? availableSlugs(visible, operatorTags) : null),
    [filter.tags, visible, operatorTags]
  )

  return (
    <div>
      {/* 주제 필터 — 큰 분류 → 주제 → 세부 (홈과 같은 UI, 화면 안 필터) */}
      <div className="mb-1">
        <TopicFilter tags={operatorTags} value={filter} onSelect={setFilter} available={available} />
      </div>
      {/* 내 기록 제외 토글 + 정렬 드롭다운 (한 줄) */}
      <div className="flex items-center justify-between gap-2 py-2">
        {/* 항상 보여 준다 (2026.11.05 운영자 — 이 시기에 내 기록이 없으면 숨겨서 '토글이 사라졌다'로 보였다).
            로그인 안 했으면 누를 때 로그인 시트 */}
        <FeedToggle
          label="내 기록 제외"
          on={excludeMine}
          onClick={() => (isLoggedIn ? setExcludeMinePref(!excludeMine) : openLoginSheet('default'))}
        />

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as CardSort)}
          aria-label="정렬 방식"
          className="rounded-full border border-black/10 bg-surface px-3 py-1 text-xs font-medium text-text/70 outline-none focus:border-main"
        >
          {SORT_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {CARD_SORT_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <p className="mb-3 text-xs text-text/40">총 {visible.length}권</p>

      {visible.length === 0 ? (
        <p className="py-16 text-center text-sm text-text/50">조건에 맞는 책이 없어요.</p>
      ) : (
        <div className="grid grid-cols-3 gap-x-3 gap-y-5">
          {visible.map((card) => (
            <BookCardItem
              key={card.bookId}
              card={card}
              fullWidth
              showBoardBook={showBoardBook}
              navIsbns={navIsbns}
            />
          ))}
        </div>
      )}
    </div>
  )
}
