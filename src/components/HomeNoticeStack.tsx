'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { useSwipe } from '@/lib/useSwipe'
import NewsBadge from '@/components/news/NewsBadge'
import { closeStrip, useStripClosed } from '@/lib/newsSeen'
import type { NewsKind } from '@/lib/newsShared'

// 홈 공지 묶음 (2026.12.03 운영자) — 공지가 여러 개여도 '한 줄 넘기기 띠' 하나(높이 고정 → 피드가 밀리지 않음).
// 공지가 2개 이상이면 '1/2' 표시 + 5초마다 다음 공지로(화면 움직임 줄이기 설정이면 자동 넘김 없음), 좌우로 밀어 넘기기.
// 누르면 전문(출처 공지 = 이용약관, 정원 소식 = 그 글), ✕는 지금 보이는 공지만 닫는다.
// (처음엔 카드 겹쳐 쌓기였다가 같은 날 운영자가 한 줄 넘기기로 — 뒤 공지가 잘 안 보이고 닫아야만 다음이 보여서)
// 닫은 공지는 이 기기에서 다시 안 보임 — 책 정보 출처 공지는 공지마다 localStorage 키,
// 정원 소식 띠는 lib/newsSeen(정원 소식 띠와 같은 기록). 순서: 책 정보 출처(약관 공지) → 정원 소식.
// (예전 components/BookSourceNotice·news/NewsStrip을 홈에서 대신함)

export type HomeNotice =
  | { type: 'source'; source: 'yes24' | 'nl'; startLabel: string }
  | { type: 'news'; id: string; kind: NewsKind; title: string }

const EVENT = 'home-notice-change'

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // 저장소를 못 쓰는 환경 — 그냥 보여 준다
  }
}

// 예전 BookSourceNotice와 같은 키 — 그때 닫은 공지는 계속 닫힌 채로
const sourceKey = (n: Extract<HomeNotice, { type: 'source' }>) =>
  n.source === 'nl' ? `notice-book-source-nl-${n.startLabel}` : `notice-book-source-${n.startLabel}`

function closeSource(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // 무시 — 이번 화면에서만 닫힘
  }
  window.dispatchEvent(new Event(EVENT))
}

// 닫힘 여부: 서버 렌더·첫 화면은 undefined(아직 모름 → 숨김, 깜빡임 방지)
function useSourceClosed(key: string | null): boolean | undefined {
  const v = useSyncExternalStore(
    subscribe,
    () => (key ? read(key) : '-'),
    () => undefined
  )
  if (v === undefined) return undefined
  return key ? v === '1' : true
}

export default function HomeNoticeStack({ notices }: { notices: HomeNotice[] }) {
  // 훅 개수가 고정되도록 종류별로 최대 1개씩 다룬다(출처 공지 2종 + 정원 소식 1개)
  const yes24 = notices.find((n): n is Extract<HomeNotice, { type: 'source' }> => n.type === 'source' && n.source === 'yes24')
  const nl = notices.find((n): n is Extract<HomeNotice, { type: 'source' }> => n.type === 'source' && n.source === 'nl')
  const news = notices.find((n): n is Extract<HomeNotice, { type: 'news' }> => n.type === 'news')

  const yes24Closed = useSourceClosed(yes24 ? sourceKey(yes24) : null)
  const nlClosed = useSourceClosed(nl ? sourceKey(nl) : null)
  const newsClosed = useStripClosed(news?.id ?? '')
  // 이번 화면에서 닫은 공지 — 저장이 막힌 브라우저(사생활 보호 모드 등)에서도 ✕가 바로 먹게
  const [closedNow, setClosedNow] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false) // 이용자가 직접 넘기면 자동 넘김 멈춤
  const idOf = (n: HomeNotice) => (n.type === 'source' ? sourceKey(n) : `news:${n.id}`)

  // 닫힘 여부를 아직 모르면(첫 화면) 안 보여 준다
  const open: HomeNotice[] = [
    ...(yes24 && yes24Closed === false ? [yes24] : []),
    ...(nl && nlClosed === false ? [nl] : []),
    ...(news && newsClosed === false ? [news] : []),
  ].filter((n) => !closedNow.includes(idOf(n)))
  const count = open.length
  const current = count > 0 ? open[index % count] : null
  const go = (step: number) => {
    setPaused(true)
    setIndex((i) => (i + step + count) % Math.max(count, 1))
  }
  const swipe = useSwipe({ onLeft: () => go(1), onRight: () => go(-1), threshold: 40 })

  // 5초마다 다음 공지 — 2개 이상일 때만, 직접 넘겼거나 '동작 줄이기' 설정이면 멈춤
  useEffect(() => {
    if (count < 2 || paused) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const t = window.setInterval(() => setIndex((i) => (i + 1) % count), 5000)
    return () => window.clearInterval(t)
  }, [count, paused])

  if (!current) return null

  const close = () => {
    setClosedNow((ids) => [...ids, idOf(current)])
    if (current.type === 'source') closeSource(sourceKey(current))
    else closeStrip(current.id)
  }
  const href = current.type === 'source' ? '/terms' : `/news/${current.id}`

  return (
    <div
      className="mx-4 mt-3 flex h-12 items-center overflow-hidden rounded-2xl bg-surface shadow-[0_1px_0_rgba(47,42,38,0.06)]"
      {...swipe}
      aria-roledescription={count > 1 ? '공지 넘기기' : undefined}
    >
      <Link
        key={idOf(current)}
        href={href}
        className="flex h-full min-w-0 flex-1 items-center gap-2 pl-3 pr-1 transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none"
      >
        {current.type === 'source' ? (
          <span className="shrink-0 rounded-md bg-[#EFE8DD] px-1.5 py-0.5 text-[11px] font-bold text-[#4A4238]">약관</span>
        ) : (
          <NewsBadge kind={current.kind} />
        )}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text">
          {current.type === 'source'
            ? // 한 줄에 들어가게 짧게('1월 2일부터 책 정보 출처 변경') — 자세한 내용은 눌러서 이용약관 맨 위 📢 공지에서
              `${current.startLabel.replace(/^\d+년\s*/, '')}부터 책 정보 출처 변경`
            : current.title}
        </span>
        {count > 1 && (
          <span className="shrink-0 text-[11px] tabular-nums text-text/40" aria-label={`공지 ${count}개 중 ${(index % count) + 1}번째`}>
            {(index % count) + 1}/{count}
          </span>
        )}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-text/45" aria-hidden>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </Link>
      <button
        type="button"
        onClick={close}
        aria-label="이 공지 닫기"
        className="flex h-11 w-11 shrink-0 items-center justify-center text-text/45"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M18 6L6 18" />
          <path d="M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}
