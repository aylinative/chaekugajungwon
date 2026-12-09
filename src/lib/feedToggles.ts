'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { FEED_TOGGLE_COOKIES, toggleOn, type FeedToggleName } from './feedToggleCookies'
export type { FeedTogglePrefs } from './feedToggleCookies'

// 홈·시기 더보기 토글('우리 아이 시기 먼저'·'내 기록 제외')을 세션 동안 기억 (2026.12.10 운영자)
// - 세션을 시작하면 둘 다 켬. 끄거나 켜면 그 세션(브라우저를 닫기 전까지) 동안 홈·시기 더보기·뒤로 가기 어디서든 마지막 선택 그대로.
// - 세션 쿠키(Max-Age 없음 — 브라우저를 닫으면 사라짐) → 서버가 읽어 처음부터 같은 상태로 그림(켜졌다 꺼지는 깜빡임 없음).
// - 값: '0' = 끔, 없음/'1' = 켬. 이 값은 '좋아하는 상태'만 — 로그인·아이 정보가 없으면 화면은 꺼진 채로 보인다(호출한 쪽에서 판단).
// (2026.12.04 '들어올 때마다 켠 채로 시작'을 세션 단위로 바꿈 — 그때는 시기 더보기·뒤로 가기에서 끈 상태가 풀렸다)

const EVENT = 'feed-toggle-change'
// 이 탭에서 바꾼 값 — 쿠키를 못 쓰는 환경에서만 쓰는 대신 값(쿠키가 있으면 쿠키 = 다른 탭에서 바꾼 최신 값이 우선)
const memory: Record<string, string> = {}

function readCookie(name: string): string | null {
  try {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
    return hit ? hit.slice(name.length + 1) : null
  } catch {
    return null
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  return () => window.removeEventListener(EVENT, onChange)
}

// [켬 여부, 바꾸기] — serverOn = 서버가 쿠키로 읽은 값(첫 화면을 서버와 같게)
export function useFeedToggle(name: FeedToggleName, serverOn: boolean): [boolean, (on: boolean) => void] {
  const cookie = FEED_TOGGLE_COOKIES[name]
  const on = useSyncExternalStore(
    subscribe,
    () => toggleOn(readCookie(cookie) ?? memory[cookie]),
    () => serverOn
  )
  const set = useCallback(
    (next: boolean) => {
      memory[cookie] = next ? '1' : '0'
      try {
        document.cookie = `${cookie}=${next ? '1' : '0'}; Path=/; SameSite=Lax`
      } catch {
        // 쿠키를 못 쓰는 환경 — 아래 이벤트로 이번 화면만 반영되지 않을 수 있음
      }
      window.dispatchEvent(new Event(EVENT))
    },
    [cookie]
  )
  return [on, set]
}
