// 한 번만 보여주는 짧은 안내(기기 기록, localStorage) — 튜토리얼_작업묶음/WORK_ORDER.md 5·6절 (2026.12.31)
//   bg:calendar-tip  마이 캘린더 '날짜를 누르면 그날 기록이 열려요' (기록 1건일 때, 닫거나 날짜를 누르면 끝)
//   bg:wish-tip      책 페이지·기록 상세에서 처음 저장했을 때 '읽고 싶은 책에 담았어요 · 보러 가기'
export const CALENDAR_TIP_KEY = 'bg:calendar-tip'
export const WISH_TIP_KEY = 'bg:wish-tip'

export function hasSeenTip(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return true // 저장소를 못 쓰면 매번 뜨지 않게 '봤음'으로
  }
}

export function markTipSeen(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // 무시
  }
}
