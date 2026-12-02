'use client'

import { useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import NewsBadge from '@/components/news/NewsBadge'
import { closeStrip, useStripClosed } from '@/lib/newsSeen'
import type { NewsKind } from '@/lib/newsShared'

// 홈 공지 묶음 (2026.12.03 운영자) — 공지가 여러 개면 아래로 늘어놓지 않고 카드처럼 겹겹이 쌓는다.
// 맨 위 하나만 보이고, 뒤에 남은 공지는 카드 가장자리만 살짝(최대 2장). ✕로 닫으면 다음 공지가 올라온다.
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
  const idOf = (n: HomeNotice) => (n.type === 'source' ? sourceKey(n) : `news:${n.id}`)

  // 닫힘 여부를 아직 모르면(첫 화면) 안 보여 준다
  const open: HomeNotice[] = [
    ...(yes24 && yes24Closed === false ? [yes24] : []),
    ...(nl && nlClosed === false ? [nl] : []),
    ...(news && newsClosed === false ? [news] : []),
  ].filter((n) => !closedNow.includes(idOf(n)))
  if (open.length === 0) return null

  const top = open[0]
  const behind = Math.min(open.length - 1, 2) // 뒤에 보이는 카드 가장자리 수
  const close = () => {
    setClosedNow((ids) => [...ids, idOf(top)])
    if (top.type === 'source') closeSource(sourceKey(top))
    else closeStrip(top.id)
  }

  return (
    <div className="relative mx-4 mt-3" style={{ paddingBottom: behind * 8 }}>
      {/* 뒤에 쌓인 공지 — 가장자리만 */}
      {behind >= 2 && (
        <div aria-hidden className="absolute inset-x-5 bottom-0 top-4 rounded-2xl border border-black/[0.07] bg-surface shadow-sm" />
      )}
      {behind >= 1 && (
        <div
          aria-hidden
          className="absolute inset-x-2.5 top-2 rounded-2xl border border-black/[0.07] bg-surface shadow-sm"
          style={{ bottom: behind >= 2 ? 8 : 0 }}
        />
      )}

      <div className="relative flex items-center rounded-2xl border border-black/[0.05] bg-surface shadow-sm">
        {top.type === 'source' ? (
          <p className="min-w-0 flex-1 break-keep py-2.5 pl-3 pr-1 text-xs leading-relaxed text-text/70">
            {top.source === 'nl' ? (
              <>📢 {top.startLabel}부터 예스24에 없는 책 정보는 <b>국립중앙도서관</b>에서 받아 와요.{' '}</>
            ) : (
              <>📢 {top.startLabel}부터 책 정보(표지·소개 등)를 <b>예스24</b>에서 받아 와요.{' '}</>
            )}
            <Link href="/terms" className="whitespace-nowrap text-main underline underline-offset-2">
              약관 보기
            </Link>
          </p>
        ) : (
          <Link href={`/news/${top.id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 pr-1">
            <NewsBadge kind={top.kind} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text">{top.title}</span>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-text/45" aria-hidden>
              <path d="M9 6l6 6-6 6" />
            </svg>
          </Link>
        )}
        <button
          type="button"
          onClick={close}
          aria-label={open.length > 1 ? `이 공지 닫기 (남은 공지 ${open.length - 1}개)` : '이 공지 닫기'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center text-text/45 ${top.type === 'source' ? 'self-start' : ''}`}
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
