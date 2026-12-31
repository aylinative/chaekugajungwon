'use client'

import { useState } from 'react'
import Link from 'next/link'
import BookCover from '@/components/BookCover'
import { openLoginSheet } from '@/components/auth/LoginSheet'
import SourceLink from '@/components/book/SourceLink'
import type { NewsDetailBook } from '@/lib/news'

// 정원 소식 책 카드 (2026.12.01) — 표지·제목·저자·출판사·책 정보 보기 + 한 줄 소개 + [기록하기][저장하기]
//   읽은 책이면 기록하고, 안 읽은 책이면 '읽고 싶은 책'에 저장(기존 저장 기능 그대로).
//   두 버튼은 같은 무게의 흰 버튼(CLAUDE.md 14.7 — 형제 버튼은 같은 무게, 올리브는 주 행동에만)
export default function NewsBookCard({
  book,
  isLoggedIn,
  initialBookmarked,
  recordedPostId,
}: {
  book: NewsDetailBook
  isLoggedIn: boolean
  initialBookmarked: boolean
  recordedPostId: string | null
}) {
  const [bookmarked, setBookmarked] = useState(initialBookmarked)
  const [pending, setPending] = useState(false)
  const [toast, setToast] = useState('')

  const showToast = (text: string) => {
    setToast(text)
    setTimeout(() => setToast(''), 2500)
  }

  const recordHref = `/recommend/create?book=${encodeURIComponent(book.bookKey)}`

  const toggleSave = async () => {
    if (!isLoggedIn) {
      openLoginSheet('bookmark')
      return
    }
    if (pending) return
    setPending(true)
    const next = !bookmarked
    setBookmarked(next)
    try {
      const res = await fetch(`/api/books/${book.id}/bookmark`, { method: next ? 'POST' : 'DELETE' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || '저장하지 못했어요.')
      setBookmarked(data.bookmarked)
      if (data.bookmarked) showToast('읽고 싶은 책에 저장했어요 · 마이에서 볼 수 있어요')
    } catch (e) {
      setBookmarked(!next)
      showToast(e instanceof Error ? e.message : '저장하지 못했어요.')
    } finally {
      setPending(false)
    }
  }

  const btn =
    'flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-surface text-sm font-semibold text-text disabled:opacity-50'

  return (
    <div className="space-y-3 rounded-2xl border border-black/5 bg-surface p-3.5">
      <div className="flex gap-3">
        <BookCover src={book.cover} title={book.title} size="md" className="h-[90px] w-16 shrink-0 rounded" />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <Link href={`/book/${encodeURIComponent(book.bookKey)}`} className="text-base font-semibold leading-snug text-text">
            {book.title}
          </Link>
          <p className="truncate text-[13px] text-text/55">{[book.author, book.publisher].filter(Boolean).join(' · ')}</p>
          {book.sourceUrl && (
            // 휴대폰에선 예스24 PC 주소를 모바일 주소로(SourceLink, 2027.01.01 — 책 페이지·기록 상세와 같은 링크)
            <SourceLink href={book.sourceUrl} className="mt-0.5 self-start text-xs text-text/50 underline underline-offset-2">
              책 정보 보기
            </SourceLink>
          )}
        </div>
      </div>

      {book.note && <p className="rounded-xl bg-surface-muted px-3 py-2 text-sm leading-relaxed text-text">{book.note}</p>}

      <div className="grid grid-cols-2 gap-2">
        {recordedPostId ? (
          <Link href={`/posts/${recordedPostId}`} className={btn}>
            <PenIcon />내 기록 보기
          </Link>
        ) : isLoggedIn ? (
          <Link href={recordHref} className={btn}>
            <PenIcon />기록하기
          </Link>
        ) : (
          <button type="button" onClick={() => openLoginSheet('record', recordHref)} className={btn}>
            <PenIcon />기록하기
          </button>
        )}
        {recordedPostId ? (
          <span className={`${btn} text-text/40`}>읽은 책</span>
        ) : (
          <button
            type="button"
            onClick={toggleSave}
            disabled={pending}
            aria-pressed={bookmarked}
            className={bookmarked ? `${btn} border-transparent bg-main/10 text-main` : btn}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill={bookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
              <path d="M19 21l-7-4.5L5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
            </svg>
            {bookmarked ? '저장됨' : '저장하기'}
          </button>
        )}
      </div>

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-xl bg-text/90 px-4 py-3 text-center text-sm text-white"
        >
          {toast}
        </div>
      )}
    </div>
  )
}

function PenIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
    </svg>
  )
}
