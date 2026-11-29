'use client'

import { useState } from 'react'
import Bookshelf, { type ShelfItem } from './Bookshelf'

// 아이와 읽고 싶은 책 — 우리집 책장(MyShelfView)과 같은 정렬 버튼: 등록순(내가 담은 날 최신순, 기본) / 제목순 (2026.11.30 운영자)
// items는 서버에서 담은 날 최신순(bookmarks.created_at desc)으로 온다.
export default function WishShelfView({ items, emptyText }: { items: ShelfItem[]; emptyText: string }) {
  const [view, setView] = useState<'recent' | 'title'>('recent')
  const shown = view === 'title' ? [...items].sort((a, b) => a.title.localeCompare(b.title, 'ko')) : items

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium ${active ? 'bg-main text-white' : 'bg-surface-muted text-text/60'}`

  return (
    <div>
      {items.length > 0 && (
        <div className="mb-3 flex gap-2">
          <button type="button" onClick={() => setView('recent')} className={chip(view === 'recent')}>
            등록순
          </button>
          <button type="button" onClick={() => setView('title')} className={chip(view === 'title')}>
            제목순
          </button>
        </div>
      )}
      <Bookshelf items={shown} emptyText={emptyText} />
    </div>
  )
}
