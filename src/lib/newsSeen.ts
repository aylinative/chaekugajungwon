'use client'

import { useSyncExternalStore } from 'react'

// 정원 소식 — 이 기기에서 본 것 기억 (2026.12.01, 브라우저 전용)
//   news:lastSeen  = 정원 소식 목록을 마지막으로 열었을 때의 가장 최근 글 시각 → 헤더 새 글 점
//   news:stripClosed = 홈 띠에서 닫은 글 id → 같은 글은 다시 안 띄움
// 저장이 막힌 브라우저(사생활 보호 모드 등)에서도 화면이 깨지지 않게 모두 try/catch.

const SEEN_KEY = 'news:lastSeen'
const STRIP_KEY = 'news:stripClosed'
const EVENT = 'news-seen-change'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // 저장 불가 — 다음에 또 보일 뿐
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

// 서버 렌더·첫 화면에서는 '없음'(점·띠를 기본 상태로) → 브라우저에서 기억한 값으로 바뀐다
const useStored = (key: string) => useSyncExternalStore(subscribe, () => read(key), () => undefined)

// 새 글 점: 가장 최근 글이 마지막으로 본 시각보다 새로우면 true. 서버 렌더 중엔 false(점 없음)
export function useHasNewNews(latestAt: string | null): boolean {
  const seen = useStored(SEEN_KEY)
  if (!latestAt || seen === undefined) return false
  return !seen || new Date(latestAt).getTime() > new Date(seen).getTime()
}

export function markNewsSeen(latestAt: string) {
  const seen = read(SEEN_KEY)
  if (!seen || new Date(latestAt).getTime() > new Date(seen).getTime()) write(SEEN_KEY, latestAt)
}

// 닫은 띠 글 id 목록(최근 20개) — 예전에 닫은 글을 다시 띠로 올려도 이 기기에선 안 보이게
function closedIds(raw: string | null | undefined): string[] {
  try {
    const v = JSON.parse(raw ?? '[]')
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []
  } catch {
    return raw ? [raw] : [] // 예전 형식(글 id 하나)
  }
}

// 홈 띠: 닫은 글이면 true. 서버 렌더 중엔 undefined(아직 모름)
export function useStripClosed(id: string): boolean | undefined {
  const closed = useStored(STRIP_KEY)
  return closed === undefined ? undefined : closedIds(closed).includes(id)
}

export function closeStrip(id: string) {
  const ids = closedIds(read(STRIP_KEY)).filter((x) => x !== id)
  write(STRIP_KEY, JSON.stringify([id, ...ids].slice(0, 20)))
}
