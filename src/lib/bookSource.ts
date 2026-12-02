// 책 정보 검색처 전환 스위치 — 카카오 → 예스24 (2026.11.17 결정)
//
// 환경변수 YES24_START_AT(예: 2026-11-25T00:00:00+09:00)의 시각부터 새 검색은 예스24를 쓴다.
//   · 값이 없거나 그 전이면 지금처럼 카카오.
//   · 예스24 키(YES24_API_KEY)가 없어도 카카오.
//   · 예스24가 점검·장애·한도 초과면 그 요청은 카카오로 대신한다(/api/books/search).
// 약관·개인정보처리방침도 같은 시각을 시행일로 쓴다(시행 7일 전 공지 — /terms '약관의 변경').
// ⚠️ 서버 전용. 클라이언트에서 import하지 말 것(키 노출 방지 — 예스24 약관).

export function yes24StartAt(): Date | null {
  const raw = process.env.YES24_START_AT
  if (!raw) return null
  const d = new Date(raw)
  return Number.isNaN(d.getTime()) ? null : d
}

export function isYes24Active(now: Date = new Date()): boolean {
  const start = yes24StartAt()
  return Boolean(start && process.env.YES24_API_KEY && now >= start)
}

// 약관·개인정보처리방침·홈 공지용 단계 — 시행 7일 전 공지(/terms '약관의 변경')
//   none: 전환 일정 없음 / upcoming: 시행 전(공지 중) / active: 시행 후(새 문구)
export type BookSourcePhase = 'none' | 'upcoming' | 'active'

export function bookSourcePhase(now: Date = new Date()): { phase: BookSourcePhase; startLabel: string } {
  const start = yes24StartAt()
  if (!start) return { phase: 'none', startLabel: '' }
  // KST 날짜로 표기 — '2026년 11월 25일'
  const k = new Date(start.getTime() + 9 * 60 * 60 * 1000)
  const startLabel = `${k.getUTCFullYear()}년 ${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`
  return { phase: now >= start ? 'active' : 'upcoming', startLabel }
}

// 저장된 책이 예스24에서 온 것인지 — 출처 표기('도서 DB 제공: 예스24')는 이 책에만
export function isYes24Book(sourceUrl: string | null | undefined): boolean {
  return Boolean(sourceUrl && /(^|\.)yes24\.com\//i.test(sourceUrl.replace(/^https?:\/\//, '')))
}

// ---------- 2순위 검색처 전환 — 카카오 → 국립중앙도서관 (2026.12.02 운영자) ----------
// 카카오(다음) 책 검색 API: 2027-01-02 신규 사용 중단, 2027-04-02 서비스 종료.
// 환경변수 NL_START_AT(없으면 기본 2027-01-02T00:00:00+09:00)부터 예스24가 0건·실패일 때 국립중앙도서관 ISBN 서지정보 API를 쓴다.
//   · 그 전에는 지금처럼 예스24 실패 시 카카오. 이 시각부터 카카오 책 검색은 부르지 않는다(카카오 로그인은 그대로).
//   · 약관·개인정보처리방침도 같은 시각을 시행일로 쓰고, 공지는 시행 10일 전부터(예스24 때는 7일).
export const NL_NOTICE_DAYS = 10

// 환경변수가 없거나 잘못돼도 이 날짜에는 반드시 전환 — 카카오 책 검색은 이날부터 새로 쓸 수 없다(Codex 점검 반영)
const NL_DEFAULT_START = '2027-01-02T00:00:00+09:00'

export function nlStartAt(): Date {
  const d = new Date(process.env.NL_START_AT || NL_DEFAULT_START)
  return Number.isNaN(d.getTime()) ? new Date(NL_DEFAULT_START) : d
}

// 전환 시각이 지났는지 — 키가 없어도 true(카카오는 이 시각부터 쓰면 안 되므로)
export function isNlSwitched(now: Date = new Date()): boolean {
  return now >= nlStartAt()
}

// none: 일정 없음·공지 전 / upcoming: 시행 10일 전 ~ 시행 전(공지) / active: 시행 후
export function nlSourcePhase(now: Date = new Date()): { phase: BookSourcePhase; startLabel: string } {
  const start = nlStartAt()
  const k = new Date(start.getTime() + 9 * 60 * 60 * 1000)
  const startLabel = `${k.getUTCFullYear()}년 ${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일`
  if (now >= start) return { phase: 'active', startLabel }
  const noticeFrom = start.getTime() - NL_NOTICE_DAYS * 24 * 60 * 60 * 1000
  return { phase: now.getTime() >= noticeFrom ? 'upcoming' : 'none', startLabel }
}

// 저장된 책이 국립중앙도서관에서 온 것인지 — 출처 '도서 정보 제공: 국립중앙도서관'
export function isNlBook(sourceUrl: string | null | undefined): boolean {
  return Boolean(sourceUrl && /(^|\.)nl\.go\.kr\//i.test(sourceUrl.replace(/^https?:\/\//, '')))
}

// 책 정보 카드의 출처 표기 — 예스24·국립중앙도서관에서 온 책에만
export type BookSourceName = 'yes24' | 'nl' | null
export function bookSourceName(sourceUrl: string | null | undefined): BookSourceName {
  return isYes24Book(sourceUrl) ? 'yes24' : isNlBook(sourceUrl) ? 'nl' : null
}
