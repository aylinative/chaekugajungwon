'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import GroupSection from './GroupSection'
import FeedToggle from './FeedToggle'
import { openLoginSheet } from '@/components/auth/LoginSheet'
import {
  sortCardsBy,
  CARD_SORT_LABELS,
  HOME_CARDS_PER_GROUP,
  type CardSort,
  type GroupSectionData,
  EXCLUDE_MINE_EVENT,
} from '@/lib/feedShared'
import { interleaveCurated } from '@/lib/ranking'

// 홈 피드 섹션 정렬 컨트롤 — 한 줄: [우리 아이 시기 먼저] [내 기록 제외] [정렬] (2026.11.30 운영자 — 꼭 한 줄, 좁으면 글자·토글을 줄임)
// - '우리 아이 시기 먼저'·'내 기록 제외'는 들어올 때마다 켠 채로 시작(2026.12.04 운영자 — 끈 것을 기기에 기억하지 않음). 토글은 모두에게 보인다:
//   로그인 안 함 → 로그인 시트 / (아이 시기) 아이 정보 없음 → 마이페이지에서 아이 등록 안내.
// - 아이 시기 먼저 ON: 아이 시기(첫째 순, 중복 제거) 먼저 → 나머지 연령 오름차순(7장). OFF면 연령 오름차순 고정.
// - 내 기록 제외 ON: 내가 기록한 책 카드를 뺀다. 서버가 두 상태 모두의 12권을 보내 줘서 빼고도 12권이 채워진다(lib/feed).
// - 카드 정렬: 추천순(기본, 서버 랭킹 유지) / 신간순 / 제목순 — 그 시기 미리보기 안에서 재정렬(전체 정렬은 시기 더보기).
const SORT_OPTIONS: CardSort[] = ['recommend', 'published', 'title']

export default function FeedSections({
  sections,
  childGroups,
  myBookIds,
  isLoggedIn,
  hideEmpty = false,
  filter,
}: {
  sections: GroupSectionData[]
  childGroups: string[]
  myBookIds: string[] // 내가 기록한 책(삭제 제외) — 로그인 안 했으면 빈 배열
  isLoggedIn: boolean
  hideEmpty?: boolean // 주제를 고른 동안 빈 시기는 숨김(조합하면 빈 시기가 많아져서, 2026.12.04)
  filter?: { cat?: string; tags?: string[] } // 홈에서 고른 주제 — 시기 더보기로 그대로 넘김
}) {
  const hasChild = childGroups.length > 0
  const [byChild, setByChild] = useState(hasChild)
  const [excludeMine, setExcludeMine] = useState(isLoggedIn)
  const [sort, setSort] = useState<CardSort>('recommend')
  const [needChildHint, setNeedChildHint] = useState(false)

  const toggleByChild = () => {
    if (!isLoggedIn) return openLoginSheet('child')
    if (!hasChild) return setNeedChildHint((v) => !v)
    setByChild(!byChild)
  }
  const toggleExcludeMine = () => {
    if (!isLoggedIn) return openLoginSheet('default')
    setExcludeMine(!excludeMine)
  }

  // 주제 필터 바가 더 고를 칩을 맞추도록 알림(내 기록 책에만 붙은 주제 숨김/표시) — 다시 그려질 때(빈 결과 뒤 등)도 알림
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EXCLUDE_MINE_EVENT, { detail: excludeMine }))
  }, [excludeMine])

  // 시기 더보기 주소 = 홈과 같은 조건(시기 더보기 GroupBrowser가 읽는 주소 값과 같은 이름, 2026.12.10 운영자 — 주제가 풀린 채 열리던 문제)
  const moreParams = new URLSearchParams()
  if (filter?.cat) moreParams.set('cat', filter.cat)
  if (filter?.tags?.length) moreParams.set('tags', filter.tags.join(','))
  if (sort !== 'recommend') moreParams.set('sort', sort)
  if (isLoggedIn && !excludeMine) moreParams.set('mine', '0')
  const moreQuery = moreParams.toString()

  const mine = new Set(myBookIds)
  const ordered =
    byChild && hasChild
      ? [
          ...childGroups
            .map((v) => sections.find((s) => s.value === v))
            .filter((s): s is GroupSectionData => Boolean(s)),
          ...sections.filter((s) => !childGroups.includes(s.value)),
        ]
      : sections

  const shownSections = ordered
    .map((s) => {
      // 큐레이션 책은 4칸마다 하나씩(내 기록을 뺀 뒤에 끼워야 4·8·12번째에 옴 — lib/ranking)
      const shown = interleaveCurated(excludeMine ? s.cards.filter((c) => !mine.has(c.bookId)) : s.cards).slice(0, HOME_CARDS_PER_GROUP)
      return { ...s, cards: sortCardsBy(shown, sort) }
    })
    .filter((s) => !hideEmpty || s.cards.length > 0)

  return (
    <>
      <div className="flex flex-nowrap items-center justify-between gap-2 border-b border-black/5 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3 max-[359px]:gap-1.5">
          <FeedToggle label="우리 아이 시기 먼저" on={byChild && hasChild} onClick={toggleByChild} />
          <FeedToggle label="내 기록 제외" on={excludeMine} onClick={toggleExcludeMine} />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as CardSort)}
          aria-label="정렬 방식"
          className="shrink-0 rounded-full border border-black/10 bg-surface px-2 py-1 text-[11px] max-[359px]:px-1 max-[359px]:text-[10px] font-medium text-text/70 outline-none focus:border-main"
        >
          {SORT_OPTIONS.map((s) => (
            <option key={s} value={s}>
              {CARD_SORT_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      {needChildHint && (
        <div className="flex items-center gap-2 border-b border-black/5 bg-main/5 px-4 py-2.5 text-xs text-text/70">
          <span className="min-w-0 flex-1 break-keep">아이 생일을 등록하면 아이의 개월 수 시기에 해당하는 책을 먼저 보여 드려요.</span>
          <Link href="/mypage" className="shrink-0 font-medium text-main underline underline-offset-2">
            마이페이지에서 등록
          </Link>
          <button type="button" onClick={() => setNeedChildHint(false)} aria-label="안내 닫기" className="shrink-0 px-1 text-text/40">
            ✕
          </button>
        </div>
      )}

      <div className="divide-y divide-black/5">
        {shownSections.map((s) => (
          <GroupSection key={s.value} section={s} moreQuery={moreQuery} />
        ))}
      </div>
      {shownSections.length === 0 && (
        <p className="px-6 py-16 text-center text-sm text-text/55">
          고른 주제를 모두 가진 책이 내 기록뿐이에요. &lsquo;내 기록 제외&rsquo;를 끄거나 주제를 하나 빼 보세요.
        </p>
      )}
    </>
  )
}
