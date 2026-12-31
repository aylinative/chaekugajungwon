// 개발 확인용 미리보기(저장 안 되는 화면·흐름)를 열어도 되는 곳인지 — 개발 서버 + Vercel 미리보기(*.vercel.app)만.
// 실서비스(bookgardening.co.kr)에서는 늘 false. 서버 렌더 중에는 false(주소를 모름 — 화면이 뜬 뒤 다시 판단).
export function isDevPreviewHost(): boolean {
  if (process.env.NODE_ENV !== 'production') return true
  if (typeof window === 'undefined') return false
  const h = window.location.hostname
  return h.endsWith('.vercel.app') || h === 'localhost'
}
