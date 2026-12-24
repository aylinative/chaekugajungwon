'use client'

import { useState } from 'react'
import Bookshelf, { type ShelfItem } from './Bookshelf'
import { TOPIC_CATEGORY_ORDER } from '@/lib/tags'

// 우리집 책장 = 같은 데이터(내 책), 뷰만 토글: 최근순 전면책장 ↔ 주제(대표 카테고리)별 전면책장.
// 세부 기록은 안 보이고 표지만. 한 책이 여러 카테고리에 속하면 각 섹션에 중복 노출(다중 태그).
export interface ShelfBook extends ShelfItem {
  categories: string[] // 이 책의 대표 카테고리들(주제 태그 기반)
}

const UNTAGGED = '주제 없음'

// 제목 검색용 — 띄어쓰기·문장부호·대소문자 무시('달님안녕' ↔ '달님 안녕', '눈사람' ↔ '눈, 사람')
const norm = (s: string) => s.replace(/[\s\p{P}\p{S}]+/gu, '').toLowerCase()

export default function MyShelfView({ books: allBooks }: { books: ShelfBook[] }) {
  const [view, setView] = useState<'recent' | 'topic' | 'title'>('recent')
  // 내 책 제목 검색(2026.12.24 운영자 — 기록이 많아 직접 찾을 일이 생김). 정렬 줄 오른쪽 돋보기 → 아래 입력 칸, 지금 보기(최근·주제·제목순) 안에서 거름
  const [searchOpen, setSearchOpen] = useState(false)
  const [query, setQuery] = useState('')
  const q = norm(query)
  const books = q ? allBooks.filter((b) => norm(b.title).includes(q)) : allBooks
  const emptyText = q ? `‘${query.trim()}’ 제목의 책이 없어요.` : '아직 기록한 책이 없어요.'

  // 제목 오름차순(한글 우선 로케일). 원본 불변 유지 위해 복사 후 정렬.
  const byTitle =
    view === 'title'
      ? [...books].sort((a, b) => a.title.localeCompare(b.title, 'ko'))
      : books

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1 text-xs font-medium ${
      active ? 'bg-main text-white' : 'bg-surface-muted text-text/60'
    }`

  // 주제별: 카테고리 순서대로 섹션. 마지막에 주제 없는 책.
  const sections =
    view === 'topic'
      ? [
          ...TOPIC_CATEGORY_ORDER.map((cat) => ({
            category: cat,
            items: books.filter((b) => b.categories.includes(cat)),
          })),
          { category: UNTAGGED, items: books.filter((b) => b.categories.length === 0) },
        ].filter((s) => s.items.length > 0)
      : []

  return (
    <div>
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => setView('recent')} className={chip(view === 'recent')}>
          최근순
        </button>
        <button type="button" onClick={() => setView('topic')} className={chip(view === 'topic')}>
          주제별
        </button>
        <button type="button" onClick={() => setView('title')} className={chip(view === 'title')}>
          제목순
        </button>
        <button
          type="button"
          onClick={() => {
            if (searchOpen) setQuery('')
            setSearchOpen((v) => !v)
          }}
          aria-label={searchOpen ? '책 검색 닫기' : '내 책 제목 검색'}
          aria-expanded={searchOpen}
          className={`ml-auto flex h-7 w-7 items-center justify-center rounded-full ${searchOpen ? 'bg-main/10 text-main' : 'text-text/55'}`}
        >
          <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
        </button>
      </div>
      {searchOpen && (
        <div className="mb-3">
          <div className="flex items-center gap-2 rounded-full border border-black/10 bg-surface px-3 py-1.5">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="내가 기록한 책 제목"
              aria-label="내가 기록한 책 제목 검색"
              autoFocus
              className="min-w-0 flex-1 bg-transparent text-base text-text outline-none placeholder:text-text/35"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="검색어 지우기" className="shrink-0 px-1 text-text/40">
                ✕
              </button>
            )}
          </div>
          {q && <p className="mt-1.5 px-1 text-xs text-text/55">{books.length}권</p>}
        </div>
      )}

      {view === 'recent' ? (
        <Bookshelf items={books} emptyText={emptyText} />
      ) : view === 'title' ? (
        <Bookshelf items={byTitle} emptyText={emptyText} />
      ) : (
        <div className="space-y-5">
          {sections.length === 0 && <p className="text-sm text-text/50">{emptyText}</p>}
          {sections.map((s) => (
            <div key={s.category}>
              <p className="mb-2 text-sm font-bold text-text/80">
                {s.category} <span className="font-normal text-text/40">· {s.items.length}</span>
              </p>
              {/* 주제마다 1줄(4권)까지, 더 있으면 펼쳐보기 (2026.11.30 운영자 — 주제가 많아져 전체가 너무 길어짐) */}
              <Bookshelf items={s.items} emptyText="" rows={1} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
