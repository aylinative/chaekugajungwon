'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSwipe } from '@/lib/useSwipe'
import NewsBadge from '@/components/news/NewsBadge'
import { closeStrip, useStripClosed } from '@/lib/newsSeen'
import type { NewsKind } from '@/lib/newsShared'
import { addClosedNotice, noticeId } from '@/lib/homeStrip'

// 홈 공지 묶음 (2026.12.03 운영자) — 공지가 여러 개여도 '한 줄 넘기기 띠' 하나(높이 고정 → 피드가 밀리지 않음).
// 공지가 2개 이상이면 '1/2' 표시 + 5초마다 다음 공지로(화면 움직임 줄이기 설정이면 자동 넘김 없음), 좌우로 밀어 넘기기.
// 누르면 전문(출처 공지 = 이용약관, 정원 소식 = 그 글), ✕는 지금 보이는 공지만 닫는다.
// (처음엔 카드 겹쳐 쌓기였다가 같은 날 운영자가 한 줄 넘기기로 — 뒤 공지가 잘 안 보이고 닫아야만 다음이 보여서)
// 2026.12.08(home-stats Step 2): 닫은 공지는 쿠키(bg_notice_closed, lib/homeStrip)에 — 서버가 처음부터 빼고 그려서 화면이 튀지 않음.
//   notices는 서버가 이미 닫은 것을 뺀 목록. 예전 localStorage 닫기 기록은 처음 한 번 쿠키로 옮긴다.
//   띠를 보일지·무엇을 보일지(숫자 띠와 자리 하나)는 홈 서버 화면이 lib/homeStrip 규칙으로 정한다.

export type HomeNotice =
  | { type: 'source'; source: 'yes24' | 'nl'; startLabel: string }
  | { type: 'news'; id: string; kind: NewsKind; title: string }

// 예전 출처 공지 닫기 기록(localStorage, 공지 id와 같은 키)
function legacySourceClosed(id: string): boolean {
  try {
    return localStorage.getItem(id) === '1'
  } catch {
    return false
  }
}

export default function HomeNoticeStack({ notices }: { notices: HomeNotice[] }) {
  const news = notices.find((n): n is Extract<HomeNotice, { type: 'news' }> => n.type === 'news')
  const legacyNewsClosed = useStripClosed(news?.id ?? '') // 예전 정원 소식 닫기 기록(localStorage)
  // 이번 화면에서 닫은 공지 — 쿠키를 못 쓰는 환경에서도 ✕가 바로 먹게
  const [closedNow, setClosedNow] = useState<string[]>([])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false) // 이용자가 직접 넘기면 자동 넘김 멈춤

  // 예전 기기 기록(localStorage)으로 닫은 공지 → 쿠키로 옮기고 숨김(옛 기록이 있는 사람만, 처음 한 번)
  useEffect(() => {
    const legacy = notices
      .filter((n) => (n.type === 'news' ? n.id === news?.id && legacyNewsClosed === true : legacySourceClosed(noticeId(n))))
      .map(noticeId)
    if (legacy.length === 0) return
    legacy.forEach(addClosedNotice)
    setClosedNow((ids) => [...ids, ...legacy]) // eslint-disable-line react-hooks/set-state-in-effect -- 옛 기록 1회 이전
  }, [notices, news?.id, legacyNewsClosed])

  const open: HomeNotice[] = notices.filter((n) => !closedNow.includes(noticeId(n)))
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
    const id = noticeId(current)
    setClosedNow((ids) => [...ids, id])
    addClosedNotice(id) // 서버가 다음부터 처음부터 빼고 그림
    if (current.type === 'news') closeStrip(current.id) // 정원 소식 쪽 기록도 맞춰 둠
  }
  const href = current.type === 'source' ? '/terms' : `/news/${current.id}`

  return (
    <div
      className="flex h-12 min-w-0 flex-1 items-center overflow-hidden rounded-2xl bg-surface shadow-[0_1px_0_rgba(47,42,38,0.06)]"
      {...swipe}
      aria-roledescription={count > 1 ? '공지 넘기기' : undefined}
    >
      <Link
        key={noticeId(current)}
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
