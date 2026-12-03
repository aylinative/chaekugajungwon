// 구글 애널리틱스 시작 시각 (2026.12.04 운영자 — 공지 없이 12.04 바로 시행. 앱 재심사가 아니라 공지 문제임을 확인한 뒤 결정)
// 이 시각 전: 방침은 지금 문구 + 변경 예정 공지, GA는 아무것도 안 보냄 / 이 시각 뒤: 새 방침 시행 + GA 전송 시작.
// NEXT_PUBLIC_GA_START_AT로 바꿀 수 있음(NEXT_PUBLIC이라 브라우저·서버 모두 같은 값, 바꾸면 재배포).
const GA_DEFAULT_START = '2026-12-04T00:00:00+09:00'

export function gaStartAt(): Date {
  const d = new Date(process.env.NEXT_PUBLIC_GA_START_AT || GA_DEFAULT_START)
  return Number.isNaN(d.getTime()) ? new Date(GA_DEFAULT_START) : d
}

// GA 전송은 시행 1시간 뒤부터 — /privacy(revalidate 3600)가 새 문구로 바뀌기 전에 보내지 않게, 기기 시계가 조금 빨라도 안전하게
const SEND_DELAY_MS = 60 * 60 * 1000

export function gaSendingAllowed(now: Date = new Date()): boolean {
  return now.getTime() >= gaStartAt().getTime() + SEND_DELAY_MS
}

export function gaPhase(now: Date = new Date()): { phase: 'upcoming' | 'active'; startLabel: string } {
  const start = gaStartAt()
  const k = new Date(start.getTime() + 9 * 60 * 60 * 1000) // KST 날짜로 표기
  const startLabel = `${k.getUTCFullYear()}년 ${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`
  return { phase: now >= start ? 'active' : 'upcoming', startLabel }
}
