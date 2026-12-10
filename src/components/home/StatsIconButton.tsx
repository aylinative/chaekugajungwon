'use client'

import { useEffect, useState } from 'react'
import { STATS_ICON_ID, STATS_LANDED_EVENT, STATS_OPEN_EVENT } from './DailyStatsBanner'

// 홈 공지 띠 옆 '숫자 보기' 아이콘 (2026.12.11 운영자) — 하루 숫자 배너가 5초 뒤 이 아이콘으로 날아 들어가고,
// 언제든 누르면 배너를 다시 띄운다(DailyStatsBanner). 공지 띠와 같은 높이·모양(흰 카드).
export default function StatsIconButton() {
  const [pulse, setPulse] = useState(false)
  useEffect(() => {
    let t: number | undefined
    const on = () => {
      setPulse(true)
      window.clearTimeout(t)
      t = window.setTimeout(() => setPulse(false), 450)
    }
    window.addEventListener(STATS_LANDED_EVENT, on)
    return () => {
      window.removeEventListener(STATS_LANDED_EVENT, on)
      window.clearTimeout(t)
    }
  }, [])
  return (
    <button
      id={STATS_ICON_ID}
      type="button"
      onClick={() => window.dispatchEvent(new Event(STATS_OPEN_EVENT))}
      aria-label="책육아정원 기록 숫자 보기"
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-[#4F6B43] shadow-[0_1px_0_rgba(47,42,38,0.06)] transition-transform duration-300 ${
        pulse ? 'scale-110' : 'scale-100'
      }`}
    >
      {/* 게시판(클립보드) 아이콘 */}
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="4" width="14" height="17" rx="2" />
        <path d="M9 4.5V3.5h6v1" />
        <path d="M8.5 10h7M8.5 13.5h7M8.5 17h4" />
      </svg>
    </button>
  )
}
