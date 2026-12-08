// 홈 상단 띠 자리 규칙 — 서버·브라우저 공용 (2026.12.08, home-stats Step 2 — home-stats/WORK_ORDER.md 4·5장)
// 자리는 하나. 서버가 처음부터 정해서 그린다(뜬 뒤 브라우저에서 정하면 피드가 튐):
//   ① 약관(책 정보 출처) 공지가 열려 있으면 → 공지 띠(정원 소식과 함께 넘기기) — 운영자 결정: 약관 공지가 먼저
//   ② 비로그인 1~3번째 방문 → 숫자 띠
//   ③ 그 밖 → 정원 소식 띠(보여줄 글이 있고 닫지 않았을 때)
//   ④ 없으면 아무것도 없음(빈 자리도 차지하지 않음)
// ⚠️ 서버 전용 API를 import하지 말 것 — 브라우저 컴포넌트도 가져간다.

// 방문 횟수 — 같은 날(KST) 여러 번 와도 1번. 값 '횟수.YYYY-MM-DD', 1년 보관. 개인을 알아볼 수 없는 화면 표시용 값.
export const VISITS_COOKIE = 'bg_visits'
// 닫은 홈 공지 — 공지 id 목록(최근 20개). 서버가 읽어 닫은 공지를 처음부터 빼고 그린다.
export const CLOSED_NOTICES_COOKIE = 'bg_notice_closed'
export const STATS_BAND_MAX_VISIT = 3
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

export const kstToday = () => new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)

export function parseVisits(raw: string | undefined | null): { count: number; lastDate: string } {
  const m = /^(\d{1,6})\.(\d{4}-\d{2}-\d{2})$/.exec(safeDecode(raw))
  return m ? { count: Number(m[1]), lastDate: m[2] } : { count: 0, lastDate: '' }
}

// 이번 방문이 몇 번째인지 — 오늘 이미 왔으면 그대로, 아니면 +1 (서버 판단과 브라우저 기록이 같은 규칙)
export function visitNumber(raw: string | undefined | null, today = kstToday()): number {
  const v = parseVisits(raw)
  return v.lastDate === today ? Math.max(v.count, 1) : v.count + 1
}

export function visitsCookieValue(raw: string | undefined | null, today = kstToday()): string {
  return `${visitNumber(raw, today)}.${today}`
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

// today = 서버가 이 화면을 정할 때 쓴 날짜 — 자정 직전에 연 화면도 서버 판단과 같은 날로 기록
export function recordVisit(today = kstToday()) {
  writeCookie(VISITS_COOKIE, visitsCookieValue(readCookie(VISITS_COOKIE), today))
}

// 홈 공지 id(닫기 쿠키에 쓰는 값) — 예전 localStorage 키와 같은 문자열이라 옛 닫기 기록을 그대로 옮길 수 있다
export type NoticeRef = { type: 'source'; source: 'yes24' | 'nl'; startLabel: string } | { type: 'news'; id: string }
export function noticeId(n: NoticeRef): string {
  if (n.type === 'news') return `news:${n.id}`
  return n.source === 'nl' ? `notice-book-source-nl-${n.startLabel}` : `notice-book-source-${n.startLabel}`
}
