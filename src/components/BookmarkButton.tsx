'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { openLoginSheet } from '@/components/auth/LoginSheet'
import { BOOKMARK_COUNT_MIN_DISPLAY } from '@/lib/constants'
import { WISH_TIP_KEY, hasSeenTip, markTipSeen } from '@/lib/tips'

interface Props {
  bookId: string
  initialBookmarked: boolean
  initialCount: number // books.bookmark_count (트리거 동기화 값)
  isLoggedIn: boolean
  variant?: 'card' | 'detail'
  onToggled?: (bookmarked: boolean) => void // 서버 반영 성공 후 호출
  // 이 기기에서 처음 저장에 성공했을 때 한 번 '읽고 싶은 책에 담았어요 · 보러 가기' (책 페이지·기록 상세만 — 마이 담기 시트는 바로 그 목록이라 제외, 2026.12.31)
  wishTip?: boolean
}

const WISH_TIP_MS = 4000

// 저장(북마크) 버튼 — '나중에 아이와 읽기' 개인 리스트에 추가.
// 저장 수는 BOOKMARK_COUNT_MIN_DISPLAY 이상일 때만 표시(미만이면 영역 자체를 렌더링하지 않음).
export default function BookmarkButton({
  bookId,
  initialBookmarked,
  initialCount,
  isLoggedIn,
  variant = 'detail',
  onToggled,
  wishTip = false,
}: Props) {
  const [bookmarked, setBookmarked] = useState(initialBookmarked)
  const [count, setCount] = useState(initialCount)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  // 첫 저장 알림 — 화면 아래(하단 탭이 있으면 그 위)에 4초. 저장 해제 때는 안 띄움
  const [tip, setTip] = useState<{ bottom: number } | null>(null)
  const tipTimer = useRef<number | undefined>(undefined)
  const mountedRef = useRef(true)
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      window.clearTimeout(tipTimer.current)
    }
  }, [])
  const hideWishTip = () => {
    window.clearTimeout(tipTimer.current)
    setTip(null)
  }
  const showWishTip = () => {
    // 응답이 오기 전에 화면을 떠났으면 보여줄 수 없으니 '봤음'도 남기지 않는다
    if (!wishTip || !mountedRef.current || hasSeenTip(WISH_TIP_KEY)) return
    markTipSeen(WISH_TIP_KEY)
    const bar = document.querySelector('[data-tab-bar]')
    const bottom = bar ? Math.max(0, window.innerHeight - bar.getBoundingClientRect().top) + 12 : 16
    setTip({ bottom })
    tipTimer.current = window.setTimeout(() => setTip(null), WISH_TIP_MS)
  }

  const toggle = async (e: React.MouseEvent) => {
    // 카드(Link 내부)에서 눌러도 페이지 이동하지 않도록 차단
    e.preventDefault()
    e.stopPropagation()

    if (!isLoggedIn) {
      openLoginSheet('bookmark')
      return
    }
    if (pending) return
    setPending(true)
    setMessage('')

    // 낙관적 업데이트
    const prev = { bookmarked, count }
    setBookmarked(!bookmarked)
    setCount((c) => c + (bookmarked ? -1 : 1))

    try {
      const res = await fetch(`/api/books/${bookId}/bookmark`, {
        method: bookmarked ? 'DELETE' : 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || '요청에 실패했습니다.')
      setBookmarked(data.bookmarked)
      setCount(data.count)
      onToggled?.(data.bookmarked)
      // 저장하면 첫 저장 알림(한 번), 4초 안에 다시 해제하면 알림도 거둔다('보러 가기'가 빈 목록으로 가지 않게)
      if (!prev.bookmarked && data.bookmarked) showWishTip()
      else if (!data.bookmarked) hideWishTip()
      // 같은 화면의 '추천이유' 메모(WishMemoNote)이 저장 해제·재저장을 따라가게
      window.dispatchEvent(new CustomEvent('bookmark-change', { detail: { bookId, bookmarked: data.bookmarked } }))
    } catch (err) {
      setBookmarked(prev.bookmarked)
      setCount(prev.count)
      // 거부 사유(예: 이미 기록한 책)를 잠깐 보여준다
      setMessage(err instanceof Error ? err.message : '요청에 실패했습니다.')
      setTimeout(() => setMessage(''), 2500)
    } finally {
      setPending(false)
    }
  }

  const icon = (
    <svg
      width={16}
      height={16}
      viewBox="0 0 24 24"
      fill={bookmarked ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19 21l-7-4.5L5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />
    </svg>
  )

  // 첫 저장 알림(시안 screens/09) — 짙은 초록 띠, 본문 위에 떠야 하므로 body에 그린다
  const tipNode =
    tip &&
    typeof document !== 'undefined' &&
    createPortal(
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4"
        style={{ bottom: `calc(${tip.bottom}px + env(safe-area-inset-bottom))` }}
      >
        <div className="pointer-events-auto flex h-14 w-full max-w-md items-center justify-between rounded-2xl bg-[#2F4526] pl-5 pr-4 text-[15px] font-semibold text-white shadow-lg">
          읽고 싶은 책에 담았어요
          <Link href="/mypage#wish" className="flex h-11 items-center pl-3 text-sm font-bold text-[#DDE6D1]">
            보러 가기 ›
          </Link>
        </div>
      </div>,
      document.body
    )

  if (variant === 'card') {
    // 엄지(추천) 옆 숫자와 동일 패턴 — 아이콘 + 저장 수(임계치 이상일 때만, 명단 비공개 규칙 유지)
    return (
      <span className="relative inline-flex items-center gap-0.5">
        {tipNode}
        <button
          type="button"
          onClick={toggle}
          aria-label={bookmarked ? '저장 해제' : '저장'}
          aria-pressed={bookmarked}
          className={`rounded-full p-1 ${bookmarked ? 'text-main' : 'text-text/30'}`}
        >
          {icon}
        </button>
        {count >= BOOKMARK_COUNT_MIN_DISPLAY && <span className="text-text/40">{count}</span>}
        {message && (
          <span className="absolute bottom-full right-0 z-10 mb-1 whitespace-nowrap rounded-lg bg-text/80 px-2 py-1 text-[10px] text-white">
            {message}
          </span>
        )}
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {tipNode}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={bookmarked}
        className={`flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs ${
          bookmarked ? 'bg-main/10 text-main' : 'bg-surface-muted text-text/60'
        }`}
      >
        {icon}
        {bookmarked ? '저장됨' : '저장'}
        {/* 담은 사람 수 — '추천함 · 🌸 +1'처럼 버튼 안에 간결하게 '저장됨 +5'(2026.12.14 운영자 — 버튼 아래 줄바꿈 'N명이 담았어요' 대신). 5명 미만은 숨김 */}
        {count >= BOOKMARK_COUNT_MIN_DISPLAY && (
          <span className="tabular-nums" aria-label={`${count}명이 담았어요`}>
            +{count}
          </span>
        )}
      </button>
      {message && <span className="text-xs text-point">{message}</span>}
    </div>
  )
}
