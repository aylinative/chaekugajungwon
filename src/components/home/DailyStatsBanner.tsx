'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'

// 하루 한 번 숫자 배너 (2026.12.10 운영자, home-stats — 처음엔 홈 상단 띠였다가 '계속 보일 필요 없이 날짜별 첫 진입 때 가운데 잠깐'으로)
// - 그날(KST) 처음 홈에 오면 화면 가운데에 '어제까지 책육아 기록 N개 · 그림책 N권'을 5초 보여 주고,
//   공지 띠 옆 아이콘(StatsIconButton)으로 날아 들어가며 사라짐(2026.12.11 운영자). ✕도 같은 동작. 아이콘을 누르면 언제든 다시 봄.
//   같은 날 다시 와도 저절로는 안 뜸, 다음 날 첫 진입에 다시. 로그인 여부와 상관없이 모두.
// - 이 기기에서 본 날짜는 localStorage(bg:stats-seen). 저장소를 못 쓰면 그 화면에서 한 번만.
// - 화면을 가리지 않음: 배경 막 없음, 카드 밖은 그대로 누를 수 있음(피드 자리도 차지하지 않음 → 튐 없음).
// - 시작 화면(스플래시)·안내 팝업·로그인 시트(aria-modal)가 열려 있으면 닫힐 때까지 기다렸다가 보여 주고, 그동안은 안 사라짐.
//   숫자는 서버의 하루 캐시(lib/siteStats). '동작 줄이기' 설정이면 날아가지 않고 그냥 사라짐.
const SEEN_KEY = 'bg:stats-seen'
const SHOW_MS = 5000
const FLY_MS = 550
export const STATS_ICON_ID = 'stats-icon'
export const STATS_OPEN_EVENT = 'stats-banner-open' // 아이콘을 누르면
export const STATS_LANDED_EVENT = 'stats-banner-landed' // 아이콘에 도착하면(아이콘이 살짝 튐)
const kstToday = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
// 가리는 것 — 안내 팝업·로그인 시트(aria-modal)·시작 화면(스플래시, data-splash)
const modalOpen = () => Boolean(document.querySelector('[aria-modal="true"], [data-splash]'))

export default function DailyStatsBanner({ recordCount, bookCount }: { recordCount: number; bookCount: number }) {
  const [open, setOpen] = useState(false)
  const [fly, setFly] = useState<CSSProperties | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const shownAt = useRef(0)

  // 아이콘 쪽으로 작아지며 날아가 사라짐
  const flyAway = useCallback(() => {
    window.clearTimeout(hideTimer.current)
    const card = cardRef.current
    const icon = document.getElementById(STATS_ICON_ID)
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!card || !icon || reduce) {
      setOpen(false)
      return
    }
    const a = card.getBoundingClientRect()
    const b = icon.getBoundingClientRect()
    const dx = b.left + b.width / 2 - (a.left + a.width / 2)
    const dy = b.top + b.height / 2 - (a.top + a.height / 2)
    setFly({
      transform: `translate(${dx}px, ${dy}px) scale(0.12)`,
      opacity: 0.25,
      transition: `transform ${FLY_MS}ms cubic-bezier(0.55, 0, 0.7, 0.4), opacity ${FLY_MS}ms ease-in`,
    })
    hideTimer.current = window.setTimeout(() => {
      setOpen(false)
      setFly(null)
      window.dispatchEvent(new Event(STATS_LANDED_EVENT))
    }, FLY_MS)
  }, [])

  // 보여 주고 5초 뒤 날아감 — 그사이 팝업·시트가 열려 있으면 닫힐 때까지 미룸(시트 뒤에서 시간이 다 지나지 않게)
  const show = useCallback(() => {
    window.clearTimeout(hideTimer.current)
    setFly(null)
    setOpen(true)
    shownAt.current = Date.now()
    const tryHide = () => {
      if (modalOpen() || Date.now() - shownAt.current < SHOW_MS) {
        hideTimer.current = window.setTimeout(tryHide, 1000)
        return
      }
      flyAway()
    }
    hideTimer.current = window.setTimeout(tryHide, SHOW_MS)
  }, [flyAway])

  // 하루 첫 진입 — 첫 화면이 자리 잡은 뒤(1초), 가리는 것이 있으면 닫힐 때까지 1초마다 다시 확인. 그사이 다른 탭에서 봤으면 안 띄움
  useEffect(() => {
    const seenToday = () => {
      try {
        return localStorage.getItem(SEEN_KEY) === kstToday()
      } catch {
        return false // 저장소를 못 쓰는 환경 — 이번에만 보여 준다
      }
    }
    if (seenToday()) return
    let timer: number | undefined
    const tryShow = () => {
      if (seenToday()) return
      if (modalOpen()) {
        timer = window.setTimeout(tryShow, 1000)
        return
      }
      try {
        localStorage.setItem(SEEN_KEY, kstToday()) // 띄우는 순간의 날짜(자정을 넘겨 띄워도 그날로)
      } catch {
        // 무시
      }
      show()
    }
    timer = window.setTimeout(tryShow, 1000)
    return () => window.clearTimeout(timer)
  }, [show])

  // 아이콘을 누르면 다시 보기
  useEffect(() => {
    window.addEventListener(STATS_OPEN_EVENT, show)
    return () => {
      window.removeEventListener(STATS_OPEN_EVENT, show)
      window.clearTimeout(hideTimer.current)
    }
  }, [show])

  if (!open) return null
  const num = 'font-extrabold text-[#2F3B26]'
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[38%] z-40 flex justify-center px-4">
      <div
        ref={cardRef}
        role="status"
        style={fly ?? undefined}
        className="pointer-events-auto flex w-full max-w-[340px] items-center gap-2 rounded-2xl bg-[#E6EDE0] py-3.5 pl-4 pr-1.5 text-[#3F4D36] shadow-[0_8px_24px_rgba(47,42,38,0.18)] transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none"
      >
        <div className="min-w-0 flex-1 tabular-nums">
          <p className="text-xs text-[#3F4D36]/75">어제까지 책육아정원에</p>
          <p className="mt-0.5 text-[15px]">
            책육아 기록 <b className={num}>{recordCount.toLocaleString('ko-KR')}</b>개
            <span aria-hidden className="mx-1.5 text-[#8FA084]">·</span>
            그림책 <b className={num}>{bookCount.toLocaleString('ko-KR')}</b>권
          </p>
        </div>
        <button
          type="button"
          onClick={flyAway}
          aria-label="닫기"
          className="flex h-11 w-11 shrink-0 items-center justify-center text-[#3F4D36]/55"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M18 6L6 18" />
            <path d="M6 6l12 12" />
          </svg>
        </button>
      </div>
    </div>
  )
}
