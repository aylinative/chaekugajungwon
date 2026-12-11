'use client'

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'

// 하루 숫자 배너 (2026.12.10~11 운영자, home-stats — 디자인: 운영자 샘플 '어제까지 기록 팝업')
// - 그날(KST) 처음 홈에 오면 화면을 살짝 어둡게 하고 가운데 카드: 로고 닮은 그림 + 'M월 D일까지 함께 쌓았어요' + '어제까지 책육아정원 기록'
//   + 책육아 기록 N개 / 그림책 N권. 3초 뒤(또는 아무 데나 누르면) 헤더 '어제까지 기록' 아이콘(StatsIconButton)으로 날아 들어감.
//   아이콘을 누르면 언제든 다시 봄. 진행바 없음(3초라 짧고, 날아가는 동작이 사라짐·다시 보는 곳을 알려 줌 — 운영자 확인).
// - 같은 날 다시 와도 저절로는 안 뜸, 다음 날 첫 진입에 다시. 로그인 여부 상관없이 모두. 본 날짜 localStorage(bg:stats-seen).
// - 시작 화면(스플래시)·안내 팝업·로그인 시트(aria-modal)가 열려 있으면 닫힐 때까지 기다렸다가 보여 주고, 그동안은 안 사라짐.
//   (이 배너는 aria-modal을 쓰지 않음 — 자기 자신을 기다리지 않게)
// - 숫자는 서버의 하루 캐시(lib/siteStats). '동작 줄이기' 설정이면 날아가지 않고 그냥 사라짐.
const SEEN_KEY = 'bg:stats-seen'
const SHOW_MS = 3000
const FLY_MS = 550
export const STATS_ICON_ID = 'stats-icon'
export const STATS_OPEN_EVENT = 'stats-banner-open' // 헤더 아이콘을 누르면
export const STATS_LANDED_EVENT = 'stats-banner-landed' // 아이콘에 도착하면(아이콘이 살짝 튐)
const kstToday = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
// 가리는 것 — 안내 팝업·로그인 시트(aria-modal)·시작 화면(스플래시, data-splash)
const modalOpen = () => Boolean(document.querySelector('[aria-modal="true"], [data-splash]'))

// 집계 기준(오늘 0시 KST)의 전날 = '어제' → 'M월 D일'
function yesterdayLabel(asOf: string): string | null {
  const t = Date.parse(asOf)
  if (Number.isNaN(t)) return null
  const d = new Date(t - 1 + 9 * 60 * 60 * 1000)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`
}

// 로고(둥근 나무 + 펼친 책 + 하트)를 단순하게 줄인 그림
function GardenMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 40 40" aria-hidden>
      <path d="M20 31 C19.5 26 18.5 22 16.5 18.5 M20 31 C20.5 26 21.5 22 23.5 18.5" stroke="#5F7A4C" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="11" cy="15.5" r="6" fill="#86A26C" />
      <circle cx="29" cy="16.5" r="5.5" fill="#86A26C" />
      <circle cx="20" cy="11" r="8.5" fill="#6F8D58" />
      <path d="M15.5 8.5 C18 6.8 22 6.8 24.5 8.5" stroke="#5A7546" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      <path d="M29.5 23.5 c-1.3-1.2-3-0.2-2.2 1.3 l2.2 2.2 2.2-2.2 c0.8-1.5-0.9-2.5-2.2-1.3 Z" fill="#E08F5B" />
      <path d="M20 34 C15.5 31.5 10.5 30.8 5 31.5 L5 27 C10.5 26.3 15.5 27 20 29.5 Z" fill="#F4E6C8" stroke="#D9C49A" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M20 34 C24.5 31.5 29.5 30.8 35 31.5 L35 27 C29.5 26.3 24.5 27 20 29.5 Z" fill="#F4E6C8" stroke="#D9C49A" strokeWidth="0.8" strokeLinejoin="round" />
      <path d="M4 31.5 C10 31 15 32 20 35.5 C25 32 30 31 36 31.5 L36 33.5 C30 33 25 34 20 37.5 C15 34 10 33 4 33.5 Z" fill="#5F7A4C" />
    </svg>
  )
}

export default function DailyStatsBanner({ recordCount, bookCount, asOf }: { recordCount: number; bookCount: number; asOf: string }) {
  const [open, setOpen] = useState(false)
  const [fly, setFly] = useState<CSSProperties | null>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const hideTimer = useRef<number | undefined>(undefined)
  const shownAt = useRef(0)
  const dateLabel = yesterdayLabel(asOf)

  // 헤더 아이콘 쪽으로 작아지며 날아가 사라짐(어두운 막도 함께 걷힘)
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
      transform: `translate(${dx}px, ${dy}px) scale(0.08)`,
      opacity: 0.2,
      transition: `transform ${FLY_MS}ms cubic-bezier(0.55, 0, 0.7, 0.4), opacity ${FLY_MS}ms ease-in`,
    })
    hideTimer.current = window.setTimeout(() => {
      setOpen(false)
      setFly(null)
      window.dispatchEvent(new Event(STATS_LANDED_EVENT))
    }, FLY_MS)
  }, [])

  // 보여 주고 3초 뒤 날아감 — 그사이 팝업·시트가 열려 있으면 닫힐 때까지 미룸
  const show = useCallback(() => {
    window.clearTimeout(hideTimer.current)
    setFly(null)
    setOpen(true)
    shownAt.current = Date.now()
    const tryHide = () => {
      if (modalOpen() || Date.now() - shownAt.current < SHOW_MS) {
        hideTimer.current = window.setTimeout(tryHide, 500)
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

  // 헤더 아이콘을 누르면 다시 보기
  useEffect(() => {
    window.addEventListener(STATS_OPEN_EVENT, show)
    return () => {
      window.removeEventListener(STATS_OPEN_EVENT, show)
      window.clearTimeout(hideTimer.current)
    }
  }, [show])

  if (!open) return null
  const row = 'flex h-11 items-center justify-between'
  const label = 'text-[13px] font-medium text-[#6E5A4E]'
  const num = 'text-[22px] font-extrabold leading-7 text-[#B05A2C]'
  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center">
      {/* 어두운 막 — 아무 데나 누르면 닫힘(아이콘으로 날아감) */}
      <button
        type="button"
        aria-label="닫기"
        onClick={flyAway}
        className={`absolute inset-0 bg-[rgba(38,24,16,0.32)] transition-opacity duration-500 starting:opacity-0 ${fly ? 'opacity-0' : 'opacity-100'}`}
      />
      <div
        ref={cardRef}
        role="status"
        onClick={flyAway}
        style={fly ?? undefined}
        className="relative w-[272px] cursor-pointer overflow-hidden rounded-[22px] bg-white px-5 pb-[18px] pt-5 text-[#2E211A] shadow-[0_16px_40px_rgba(38,24,16,0.24)] transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none"
      >
        <div className="flex flex-col items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FCEEE3]">
            <GardenMark />
          </span>
          <div className="flex flex-col items-center gap-0.5 text-center">
            {dateLabel && <p className="text-xs font-medium text-[#8A4521]">{dateLabel}까지 함께 쌓았어요</p>}
            <p className="text-[17px] font-extrabold leading-[25px] tracking-[-0.4px]">어제까지 책육아정원 기록</p>
          </div>
          <div className="w-full rounded-[14px] bg-[#FCEEE3] px-4 py-1 tabular-nums">
            <div className={row}>
              <span className={label}>책육아 기록</span>
              <span className="flex items-baseline gap-0.5">
                <b className={num}>{recordCount.toLocaleString('ko-KR')}</b>
                <span className="text-[13px] font-bold">개</span>
              </span>
            </div>
            <div className="h-px bg-[#EFD3BF]" />
            <div className={row}>
              <span className={label}>그림책</span>
              <span className="flex items-baseline gap-0.5">
                <b className={num}>{bookCount.toLocaleString('ko-KR')}</b>
                <span className="text-[13px] font-bold">권</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
