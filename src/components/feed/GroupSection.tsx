'use client'

import Link from 'next/link'
import { RECOMMEND_GROUPS } from '@/lib/groups'
import BookCardItem from './BookCard'
import type { GroupSectionData } from '@/lib/feedShared'

const BADGE_BY_VALUE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.selectedClass])
)

const EMOJI_BY_VALUE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.emoji])
)

const LABEL_BY_VALUE: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.label])
)

// 시기별 연령 설명 — lib/groups.ts의 ageLabel 단일 소스 사용 (기록 폼 칩과 동일 표기)
const AGE_LABEL: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.ageLabel])
)

export default function GroupSection({
  section,
  moreQuery = '',
  tourTarget = false,
}: {
  section: GroupSectionData
  moreQuery?: string // 더보기 주소에 붙일 홈 상태(주제·정렬·내 기록 제외) — 시기 더보기가 같은 조건으로 열리게(2026.12.10 운영자)
  tourTarget?: boolean // 첫 방문 튜토리얼 1단계 표적(책이 있는 첫 섹션) — data-tour로 표시, 위치는 튜토리얼이 잰다(2026.12.31)
}) {
  // 책 페이지에서 좌우로 넘길 목록 = 이 섹션에 보이는 순서 그대로
  const navIsbns = section.cards.map((c) => c.isbn)
  return (
    // 섹션 머리·사이 여백 조금 줄임(2026.12.23 운영자 — 첫 화면에 시기 3개)
    <section className="pt-2 pb-1" data-tour={tourTarget ? 'group' : undefined}>
      {/* 섹션 헤더 */}
      <div className="mb-1.5 flex items-end justify-between px-4">
        <div className="flex items-center gap-2">
          <span
            aria-label={LABEL_BY_VALUE[section.value] ?? section.label}
            className={`flex h-7 w-7 items-center justify-center rounded-full text-base ${
              BADGE_BY_VALUE[section.value] ?? 'bg-surface-muted'
            }`}
          >
            {EMOJI_BY_VALUE[section.value] ?? section.label}
          </span>
          <span className="text-xs text-text/50">{AGE_LABEL[section.value] ?? ''}</span>
        </div>
        {section.cards.length > 0 && (
          <Link href={`/group/${section.value}${moreQuery ? `?${moreQuery}` : ''}`} data-tour={tourTarget ? 'group-more' : undefined} className="text-xs text-text/40">
            더보기 ›
          </Link>
        )}
      </div>

      {/* 카드 가로 스크롤 */}
      {section.cards.length === 0 ? (
        <p className="px-4 text-xs text-text/30">아직 추천이 없어요.</p>
      ) : (
        <div className="flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {section.cards.map((card) => (
            <BookCardItem
              key={card.bookId}
              card={card}
              showBoardBook={section.value === 'seed' || section.value === 'sprout'}
              navIsbns={navIsbns}
            />
          ))}
        </div>
      )}
    </section>
  )
}
