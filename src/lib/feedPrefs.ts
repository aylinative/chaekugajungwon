// 홈·시기 더보기 보기 설정 — '우리 아이 시기 먼저'·'내 기록 제외'는 기본 켬, 직접 끈 경우만 이 기기에 'off'로 기억 (2026.11.30 운영자)
// 기기별 편의 — 저장소를 못 쓰면 늘 기본값(켬)으로 동작한다.
export const PREF_BY_CHILD = 'feed:byChild'
export const PREF_EXCLUDE_MINE = 'feed:excludeMine' // 홈·시기 더보기 공용

export function isPrefOff(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'off'
  } catch {
    return false
  }
}

export function savePref(key: string, on: boolean) {
  try {
    if (on) localStorage.removeItem(key)
    else localStorage.setItem(key, 'off')
  } catch {
    /* 저장소 막힘 — 이번 화면에서만 적용 */
  }
}
