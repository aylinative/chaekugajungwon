// 홈 공지 띠 닫기 기록 — 서버·브라우저 공용 (2026.12.08, home-stats)
// 닫은 공지를 서버가 쿠키로 읽어 처음부터 빼고 그린다(뜬 뒤 브라우저에서 빼면 피드가 튐).
// ⚠️ 서버 전용 API를 import하지 말 것 — 브라우저 컴포넌트도 가져간다.

// 닫은 홈 공지 — 공지 id 목록(최근 20개). 서버가 읽어 닫은 공지를 처음부터 빼고 그린다.
export const CLOSED_NOTICES_COOKIE = 'bg_notice_closed'
const YEAR_SECONDS = 365 * 24 * 60 * 60
const CLOSED_MAX = 20

// 쿠키 값 풀기 — 서버(cookies())는 이미 풀어서 주고 브라우저 document.cookie는 안 풀어서 준다. 깨진 값(%만 등)은 그대로(오류로 홈이 멈추지 않게)
function safeDecode(raw: string | undefined | null): string {
  try {
    return decodeURIComponent(raw ?? '')
  } catch {
    return raw ?? ''
  }
}

export function parseClosedNotices(raw: string | undefined | null): string[] {
  return safeDecode(raw)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

// 브라우저에서 쿠키 쓰기(1년, 사이트 전체, 같은 사이트에서만)
export function writeCookie(name: string, value: string) {
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${YEAR_SECONDS}; Path=/; SameSite=Lax`
  } catch {
    // 쿠키를 못 쓰는 환경 — 이번 화면에서만 반영
  }
}

function readCookie(name: string): string | null {
  try {
    const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
    return hit ? hit.slice(name.length + 1) : null
  } catch {
    return null
  }
}

export function addClosedNotice(id: string) {
  const ids = parseClosedNotices(readCookie(CLOSED_NOTICES_COOKIE)).filter((x) => x !== id)
  writeCookie(CLOSED_NOTICES_COOKIE, [id, ...ids].slice(0, CLOSED_MAX).join(','))
}


// 홈 공지 id(닫기 쿠키에 쓰는 값) — 예전 localStorage 키와 같은 문자열이라 옛 닫기 기록을 그대로 옮길 수 있다
export type NoticeRef = { type: 'source'; source: 'yes24' | 'nl'; startLabel: string } | { type: 'news'; id: string }
export function noticeId(n: NoticeRef): string {
  if (n.type === 'news') return `news:${n.id}`
  return n.source === 'nl' ? `notice-book-source-nl-${n.startLabel}` : `notice-book-source-${n.startLabel}`
}
