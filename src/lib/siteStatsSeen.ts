import { kstToday } from './kstDate'

// '어제까지 쌓인 기록' 배너(DailyStatsBanner)를 그날 봤다는 기기 기록. 튜토리얼을 띄우는 날엔 배너가 저절로 뜨지 않게 같은 키를 쓴다(2026.12.31).
export const STATS_SEEN_KEY = 'bg:stats-seen'

export function markStatsSeenToday() {
  try {
    localStorage.setItem(STATS_SEEN_KEY, kstToday())
  } catch {
    // 저장소를 못 쓰면 이번 화면만
  }
}
