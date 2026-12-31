'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import type { OperatorTag } from '@/lib/feedShared'
import { useFeedToggle } from '@/lib/feedToggles'
import type { TopicFilterValue } from '@/lib/topicDisplay'
import TopicFilter from '@/components/feed/TopicFilter'

// 홈 주제 필터 — 큰 분류 → 주제 → 세부. 고르면 ?cat=&tags=a,b 로 이동해 서버에서 필터링(SSR 유지).
// 2026.12.04: 여러 개 고르기 — 고를 때마다 주소를 바꾸되 기록을 쌓지 않음(replace, 뒤로 가기가 칩마다 걸리지 않게).
//   스크롤 위치 유지(scroll: false) — 칩을 누를 때마다 맨 위로 튀지 않게.
// 2026.12.05: 하나 이상 고른 뒤에는 걸린 책들의 주제(서버 lib/feed getFeedData)만 더 고를 수 있게.
//   - '내 기록 제외'(FeedSections, 기본 켬)가 켜져 있으면 내 기록 책을 뺀 쪽(availableNotMine) — 토글은 창 이벤트로 받음.
//   - 고른 뒤 서버 응답(새 목록)이 오기 전에는 주제 추가를 잠깐 막음 — 연달아 눌러 0권 조합이 되지 않게(빼기는 됨).
const norm = (v: TopicFilterValue) => JSON.stringify({ cat: v.cat ?? null, tags: v.tags ?? [] })

export default function TopicFilterBar({
  tags,
  value,
  available,
  availableNotMine,
  isLoggedIn = false,
  excludeMinePref = true,
}: {
  tags: OperatorTag[]
  value: TopicFilterValue
  available?: string[] | null
  availableNotMine?: string[] | null
  isLoggedIn?: boolean
  excludeMinePref?: boolean // 서버가 세션 쿠키로 읽은 '내 기록 제외'(FeedSections와 같은 값)
}) {
  const router = useRouter()
  // 칩을 빠르게 연달아 눌러도 앞서 고른 것이 빠지지 않게 — 서버 응답 전에도 화면 값(local)을 기준으로 고른다.
  // 서버에서 새 값이 오면(주소가 바뀌면) 그 값으로 맞춘다.
  const key = JSON.stringify(value)
  const [local, setLocal] = useState({ key, value })
  if (local.key !== key) setLocal({ key, value })
  const pending = norm(local.value) !== norm(value)

  // '내 기록 제외' — FeedSections와 같은 세션 쿠키 값을 직접 읽음(첫 화면부터 같게, lib/feedToggles 2026.12.10)
  const [excludeMinePrefNow] = useFeedToggle('excludeMine', excludeMinePref)
  const excludeMine = isLoggedIn && excludeMinePrefNow

  const go = (next: TopicFilterValue) => {
    setLocal({ key: local.key, value: next })
    const p = new URLSearchParams()
    if (next.cat) p.set('cat', next.cat)
    if (next.tags?.length) p.set('tags', next.tags.join(','))
    const q = p.toString()
    router.replace(q ? `/?${q}` : '/', { scroll: false })
  }
  return (
    <div className="border-b border-black/5 px-4 pt-3" data-tour="topics">
      <TopicFilter
        tags={tags}
        value={local.value}
        onSelect={go}
        available={excludeMine ? availableNotMine : available}
        lockAdd={pending}
      />
    </div>
  )
}
