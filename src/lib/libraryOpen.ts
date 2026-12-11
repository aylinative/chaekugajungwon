import type { LibrarySite } from '@/data/librarySites'

// 도서관 사이트로 이동 (작업지시서 3-3) — 반드시 클릭 핸들러 안에서 동기로 부를 것(팝업 차단 방지)
// - POST: 보이지 않는 form(target=_blank)을 매번 새로 만들어 제출하고 지움. action 주소의 쿼리(금천 ?selfId=)는 그대로 둔다
// - GET: action에 고정값 + 검색어를 붙여 새 창
// - TEMPLATE: 검색어가 주소 경로·# 뒤에 들어가는 사이트 — {keyword}를 바꿔 새 창
// - 검색 주소 없음(폴백): 사이트 첫 화면을 새 창 + 같은 클릭에서 제목 복사 → 토스트
export type LibraryOpenMode = 'post' | 'get' | 'template' | 'fallback'

// 같은 클릭 안에서 바로 결과를 아는 복사(숨은 입력칸 + execCommand). 앱 웹뷰 등 clipboard API가 막힌 곳 대비
function copySync(text: string): boolean {
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    ta.style.top = '0'
    document.body.appendChild(ta)
    ta.select()
    ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  } catch {
    return false
  }
}

export function openLibrarySearch(
  site: Pick<LibrarySite, 'home' | 'search'>,
  keyword: string,
  toast: (text: string) => void
): LibraryOpenMode {
  const s = site.search
  if (!s) {
    // 복사를 먼저 — 새 창이 먼저 열리면 이 화면이 포커스를 잃어 브라우저가 복사를 막는다
    const okText = '제목을 복사했어요. 도서관 검색창에 붙여넣어 주세요'
    const failText = `도서관 사이트에서 '${keyword}'을(를) 검색해 주세요`
    if (copySync(keyword)) {
      toast(okText)
    } else {
      // clipboard API는 권한을 기다리며 끝나지 않는 경우가 있어 1.5초만 기다린다
      const timeout = new Promise<boolean>((r) => setTimeout(() => r(false), 1500))
      const write = (navigator.clipboard?.writeText(keyword) ?? Promise.reject()).then(() => true, () => false)
      void Promise.race([write, timeout]).then((ok) => toast(ok ? okText : failText))
    }
    window.open(site.home, '_blank', 'noopener')
    return 'fallback'
  }
  if (s.method === 'TEMPLATE') {
    window.open(s.template.replace('{keyword}', encodeURIComponent(keyword)), '_blank', 'noopener')
    return 'template'
  }
  const fields: Record<string, string> = { ...(s.extraFields ?? {}), [s.keywordField]: keyword }
  if (s.method === 'POST') {
    const form = document.createElement('form')
    form.method = 'post'
    form.action = s.action
    form.target = '_blank'
    form.acceptCharset = 'UTF-8'
    form.style.display = 'none'
    for (const [name, value] of Object.entries(fields)) {
      const input = document.createElement('input')
      input.type = 'hidden'
      input.name = name
      input.value = value
      form.appendChild(input)
    }
    document.body.appendChild(form)
    form.submit()
    form.remove()
    return 'post'
  }
  const url = new URL(s.action)
  for (const [name, value] of Object.entries(fields)) url.searchParams.set(name, value)
  window.open(url.toString(), '_blank', 'noopener')
  return 'get'
}
