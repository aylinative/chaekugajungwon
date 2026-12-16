'use client'

import BookCardItem from './BookCard'
import type { BookCard } from '@/lib/feedShared'

// 서버 화면(시기 × 주제 페이지 등)에서 책 카드 3열 그리드를 그릴 때 — 카드의 누르기 처리(이전/다음 책 기억)가
// 브라우저에서 돌아야 해서 이 작은 클라이언트 묶음으로 감싼다 (2026.12.16 SEO 2번 묶음, Codex 지적)
export default function BookGrid({ cards, showBoardBook }: { cards: BookCard[]; showBoardBook?: boolean }) {
  const navIsbns = cards.map((c) => c.isbn)
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-5">
      {cards.map((card) => (
        <BookCardItem key={card.bookId} card={card} fullWidth showBoardBook={showBoardBook} navIsbns={navIsbns} />
      ))}
    </div>
  )
}
