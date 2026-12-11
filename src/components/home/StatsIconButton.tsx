'use client'

import { useEffect, useState } from 'react'
import { STATS_ICON_ID, STATS_LANDED_EVENT, STATS_OPEN_EVENT } from './DailyStatsBanner'

// 홈 헤더 '어제까지 기록' 아이콘 — 확성기(정원 소식)와 돋보기 사이 (2026.12.11 운영자)
// 하루 숫자 배너가 3초 뒤 이 아이콘으로 날아 들어가고(도착하면 살짝 튐), 누르면 배너를 다시 띄운다(DailyStatsBanner).
// 모양은 옆 헤더 아이콘들과 같은 선 아이콘(22px·회색).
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
      aria-label="어제까지 책육아정원 기록 보기"
      className={`p-1 text-text/60 transition-transform duration-300 ${pulse ? 'scale-125' : 'scale-100'}`}
    >
      {/* 게시판(클립보드) 아이콘 */}
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="5" y="3.5" width="14" height="17.5" rx="2.5" />
        <path d="M9 9h6M9 13h6M9 17h3.5" />
      </svg>
    </button>
  )
}
