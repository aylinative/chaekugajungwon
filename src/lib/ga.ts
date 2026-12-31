// GA4 이벤트 보내기 — 브라우저 전용. GA가 켜진 경우에만(수집 거부·운영자는 GoogleAnalytics가 gtag를 만들지 않음). 개인정보는 보내지 않는다.
type Gtag = (cmd: 'event', name: string, params?: Record<string, string | number>) => void

export function track(name: string, params: Record<string, string | number> = {}) {
  try {
    ;(window as unknown as { gtag?: Gtag }).gtag?.('event', name, params)
  } catch {
    // 무시
  }
}
