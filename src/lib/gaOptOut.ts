// 이 기기에서 구글 애널리틱스 수집 끄기 — 개인정보처리방침의 '수집 거부' 방법 (2026.12.04)
// 켜 두면 components/GoogleAnalytics가 스크립트를 아예 불러오지 않는다. 웹·아이폰 앱·안드로이드 앱 모두 같은 방법.
export const GA_OPTOUT_KEY = 'ga:optout'

export function isGaOptedOut(): boolean {
  try {
    return localStorage.getItem(GA_OPTOUT_KEY) === '1'
  } catch {
    return false
  }
}

export function setGaOptOut(off: boolean): void {
  try {
    if (off) localStorage.setItem(GA_OPTOUT_KEY, '1')
    else localStorage.removeItem(GA_OPTOUT_KEY)
  } catch {
    // 저장소를 못 쓰면 기억할 수 없음 — 호출한 쪽이 안내
  }
}
