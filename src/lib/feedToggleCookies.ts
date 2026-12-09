// 홈·시기 더보기 토글 세션 쿠키 — 서버·브라우저 공용 값 (2026.12.10 운영자, 훅은 lib/feedToggles)
// 값: '0' = 끔, 없음/'1' = 켬(세션 시작 땐 켬). 브라우저를 닫으면 사라지는 세션 쿠키.
export const FEED_TOGGLE_COOKIES = {
  byChild: 'bg_t_child',
  excludeMine: 'bg_t_mine',
} as const
export type FeedToggleName = keyof typeof FEED_TOGGLE_COOKIES
export type FeedTogglePrefs = Record<FeedToggleName, boolean>

// 쿠키 값 → 켬/끔
export const toggleOn = (raw: string | undefined | null) => raw !== '0'
