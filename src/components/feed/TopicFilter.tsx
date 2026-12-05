'use client'

import { useMemo } from 'react'
import { TAG_CATEGORIES } from '@/lib/tagCategories'
import { findTag, type FilterTag, type TopicFilterValue } from '@/lib/topicDisplay'

// 주제 필터 — 큰 분류(가로 스크롤) → 그 안의 주제 칩 → (고른 주제에 세부가 있으면) 세부 칩.
// 큰 분류만 고르면 그 큰 분류 전체(개편 전 숨김 태그 기록 포함)를 보여줌. 고르는 곳이라 '#' 없음.
// 홈(주소 이동, 서버 필터)과 시기 더보기(화면 안 필터)가 같이 씀 — 동작은 onSelect로 받는다.
// 2026.12.04 운영자: 주제를 여러 개 고를 수 있다(조합 찾기 — 고른 주제를 모두 가진 책, lib/topicDisplay matchingGroups).
//   큰 분류 탭을 옮겨도 고른 주제는 유지, 아래 '선택' 줄에서 하나씩 빼거나 모두 지움.
// 2026.12.05 운영자: 하나 이상 고른 뒤에는 '지금 걸린 책에 붙은 주제'(available, lib/topicDisplay availableSlugs)만 남김
//   — 눌러도 책이 안 바뀌는(기록 없는) 칩이 보이지 않게. 고른 칩은 늘 보임. 아무것도 안 골랐을 때는 전부 보임.
export default function TopicFilter({
  tags,
  value,
  onSelect,
  available,
  lockAdd = false,
}: {
  tags: FilterTag[]
  value: TopicFilterValue
  onSelect: (next: TopicFilterValue) => void
  available?: string[] | null
  lockAdd?: boolean // 더 고르기를 잠깐 막음(홈: 고른 뒤 서버의 새 목록이 오기 전) — 고른 칩 빼기는 그대로
}) {
  const active = useMemo(() => tags.filter((t) => t.isActive), [tags])
  const availableSet = useMemo(() => (available ? new Set(available) : null), [available])

  // 고른 것(옛 링크의 태그 이름도 slug로)
  const picked = (value.tags ?? []).map((s) => findTag(s, tags)).filter((t): t is FilterTag => Boolean(t))
  const pickedSlugs = picked.map((t) => t.slug)
  // 주제가 골라졌는지: 그 주제 또는 그 세부가 골라져 있으면
  const topicOn = (slug: string) => picked.some((t) => t.slug === slug || t.parent === slug)
  // 더 고를 수 있는 칩인지 — 고른 게 없거나(첫 선택) 목록을 못 받았으면 전부
  const narrowing = picked.length > 0 && availableSet !== null
  const canPick = (slug: string) => !narrowing || availableSet!.has(slug)
  const shownTopic = (t: FilterTag) => topicOn(t.slug) || canPick(t.slug)
  const shownDetail = (d: FilterTag) => pickedSlugs.includes(d.slug) || canPick(d.slug)

  const cat = value.cat ?? picked[picked.length - 1]?.category
  // 큰 분류 탭: 남은 주제가 있는 분류만(지금 펼친 탭은 그대로 둠 — 탭이 갑자기 사라지지 않게)
  const cats = TAG_CATEGORIES.filter(
    (c) => c === cat || active.some((t) => t.category === c && t.level === 'topic' && shownTopic(t))
  )
  const topics = active
    .filter((t) => t.category === cat && t.level === 'topic' && shownTopic(t))
    .sort((a, b) => a.sortOrder - b.sortOrder)
  // 세부 줄: 지금 탭에서 고른 주제 중 (남은) 세부가 있는 것
  const detailRows = topics
    .filter((t) => topicOn(t.slug))
    .map((t) => ({
      topic: t,
      details: active.filter((d) => d.parent === t.slug && shownDetail(d)).sort((a, b) => a.sortOrder - b.sortOrder),
    }))
    .filter((r) => r.details.length > 0)

  if (cats.length === 0) return null

  const set = (slugs: string[], nextCat = cat) => onSelect({ cat: nextCat, tags: slugs })
  const toggleTopic = (slug: string) =>
    topicOn(slug)
      ? set(pickedSlugs.filter((s) => s !== slug && findTag(s, tags)?.parent !== slug)) // 주제와 그 세부 모두 빼기
      : set([...pickedSlugs, slug])
  const toggleDetail = (d: FilterTag) => {
    const parent = d.parent!
    if (pickedSlugs.includes(d.slug)) {
      const rest = pickedSlugs.filter((s) => s !== d.slug)
      // 그 주제의 마지막 세부를 빼면 주제 고름으로 돌아감
      const stillDetail = rest.some((s) => findTag(s, tags)?.parent === parent)
      set(stillDetail ? rest : [...rest, parent])
    } else {
      set([...pickedSlugs.filter((s) => s !== parent), d.slug]) // 세부를 고르면 '주제 전체' 대신 그 세부(여러 개면 모두 가진 책)
    }
  }
  const remove = (t: FilterTag) => set(pickedSlugs.filter((s) => s !== t.slug))

  const scroll = 'flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
  const catChip = (on: boolean) =>
    `flex-shrink-0 rounded-full px-3 py-1.5 text-xs font-medium ${on ? 'bg-main text-white' : 'bg-surface-muted text-text/70'}`
  const tagChip = (on: boolean) =>
    `flex-shrink-0 rounded-full px-3 py-1 text-xs disabled:opacity-50 ${on ? 'bg-main text-white' : 'bg-surface-accent text-text/70'}`
  // 큰 분류에 고른 주제가 있으면 표시 점
  const catHasPick = (c: string) => picked.some((t) => t.category === c)

  return (
    <div>
      <div className={`${scroll} pb-2`}>
        <button type="button" onClick={() => onSelect({})} className={catChip(!cat && picked.length === 0)}>
          전체
        </button>
        {cats.map((c) => (
          <button
            key={c}
            type="button"
            // 고른 주제가 없을 때는 예전처럼 큰 분류 전체 보기(같은 분류를 다시 누르면 해제), 있으면 탭만 옮김
            onClick={() => (picked.length === 0 && c === cat ? onSelect({}) : set(pickedSlugs, c))}
            aria-pressed={c === cat}
            className={`${catChip(c === cat)} relative`}
          >
            {c}
            {catHasPick(c) && c !== cat && (
              <span aria-hidden className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-main" />
            )}
          </button>
        ))}
      </div>

      {cat && topics.length > 0 && (
        <div className="flex flex-wrap gap-2 pb-2">
          {topics.map((t) => (
            <button
              key={t.slug}
              type="button"
              onClick={() => toggleTopic(t.slug)}
              disabled={lockAdd && !topicOn(t.slug)}
              aria-pressed={topicOn(t.slug)}
              className={tagChip(topicOn(t.slug))}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {detailRows.map(({ topic, details }) => (
        <div key={topic.slug} className={`${scroll} pb-2`}>
          <span className="flex-shrink-0 self-center text-[11px] text-text/45">{topic.name} ›</span>
          {details.map((d) => {
            const on = pickedSlugs.includes(d.slug)
            return (
              <button
                key={d.slug}
                type="button"
                onClick={() => toggleDetail(d)}
                disabled={lockAdd && !on}
                aria-pressed={on}
                className={tagChip(on)}
              >
                {d.name}
              </button>
            )
          })}
        </div>
      ))}

      {/* 고른 주제 — 여러 분류에 걸쳐 고른 것도 한눈에, 하나씩 빼기·모두 지우기 */}
      {picked.length > 0 && (
        <div className={`${scroll} items-center border-t border-black/5 py-2`}>
          <span className="flex-shrink-0 text-[11px] text-text/45">
            {picked.length > 1 ? '모두 포함' : '선택'}
          </span>
          {picked.map((t) => (
            <button
              key={t.slug}
              type="button"
              onClick={() => remove(t)}
              aria-label={`${t.name} 빼기`}
              className="flex flex-shrink-0 items-center gap-1 rounded-full border border-main/40 px-2.5 py-0.5 text-xs text-main"
            >
              {t.name}
              <span aria-hidden className="text-main/60">✕</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSelect({ cat })}
            className="flex-shrink-0 px-1 text-[11px] text-text/45 underline underline-offset-2"
          >
            모두 지우기
          </button>
        </div>
      )}
    </div>
  )
}
