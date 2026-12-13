import type { LibrarySearch, LibrarySite } from '@/data/librarySites'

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

// ── 아이폰 앱(BookgardeningApp/iOS) — 도서관 사이트는 진짜 사파리 앱으로 (2026.12.13 운영자)
// 사파리에 저장된 도서관 비밀번호·자동 로그인을 그대로 쓰려는 것. 앱 안 브라우저 창(SFSafariViewController·웹뷰)은 공유가 안 돼서 쓰지 않는다.
// i.  새 앱: ExternalBrowser 플러그인(store 탭이 추가·심사 예정)으로 사파리에서 연다. POST 지역은 /api/library-go를 열어 사파리 안에서 폼을 보낸다.
// ii. 옛 앱(플러그인 없음): GET·폴백은 지금처럼 새 창(앱이 바깥 주소를 사파리로 넘김 — URL만 넘어가서 POST는 본문이 빠짐).
//     POST 지역은 x-safari-https://…/api/library-go(iOS 17 이상, lib/inAppBrowser와 같은 방식), 그 미만·버전 모름은 폴백(첫 화면 + 제목 복사).
const SITE = 'https://bookgardening.co.kr' // 사파리에서 열 우리 주소(앱 웹뷰도 이 도메인)

interface ExternalBrowserPlugin {
  open(options: { url: string }): Promise<unknown>
}

function externalBrowserPlugin(): ExternalBrowserPlugin | undefined {
  const cap = (window as unknown as { Capacitor?: { Plugins?: { ExternalBrowser?: ExternalBrowserPlugin } } }).Capacitor
  return cap?.Plugins?.ExternalBrowser
}

function isIosApp(): boolean {
  return /BookgardeningApp\/iOS/.test(navigator.userAgent)
}

// 'iPhone OS 17_2' / 'CPU OS 16_6'(아이패드) → 17 / 16. 데스크톱 모양 UA(아이패드 기본) 등은 null
function iosMajor(): number | null {
  const m = navigator.userAgent.match(/OS (\d+)_\d+/)
  return m ? Number(m[1]) : null
}

function libraryGoUrl(area: string, keyword: string): string {
  return `${SITE}/api/library-go?${new URLSearchParams({ area, q: keyword })}`
}

// GET·TEMPLATE 검색 결과 주소 (POST·폴백은 null)
function searchUrl(s: LibrarySearch | undefined, keyword: string): string | null {
  if (!s || s.method === 'POST') return null
  if (s.method === 'TEMPLATE') return s.template.replace('{keyword}', encodeURIComponent(keyword))
  const url = new URL(s.action)
  for (const [name, value] of Object.entries({ ...(s.extraFields ?? {}), [s.keywordField]: keyword })) {
    url.searchParams.set(name, value)
  }
  return url.toString()
}

// 폴백: 복사를 먼저 — 새 창이 먼저 열리면 이 화면이 포커스를 잃어 브라우저가 복사를 막는다
function copyTitle(keyword: string, toast: (text: string) => void) {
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
}

function modeOf(s: LibrarySearch | undefined): LibraryOpenMode {
  if (!s) return 'fallback'
  return s.method === 'POST' ? 'post' : s.method === 'TEMPLATE' ? 'template' : 'get'
}

// 아이폰 앱에서 처리했으면 그 방식, 웹·안드로이드처럼 열면 되면 null
function openInIosApp(
  site: Pick<LibrarySite, 'area' | 'home' | 'search'>,
  keyword: string,
  toast: (text: string) => void
): LibraryOpenMode | null {
  const s = site.search
  const plugin = externalBrowserPlugin()
  const url = s?.method === 'POST' ? libraryGoUrl(site.area, keyword) : searchUrl(s, keyword) ?? site.home
  // 플러그인은 https만 연다(store 탭 ExternalBrowserPlugin) — http 사이트(도봉구)는 아래 옛 앱 방식(새 창 → 앱이 사파리로)
  if (plugin && url.startsWith('https://')) {
    if (!s) copyTitle(keyword, toast)
    plugin.open({ url }).catch(() => {
      // 실패(드묾): 도서관 첫 화면을 새 창으로(바깥 주소라 앱이 사파리로 넘김) + 제목 안내.
      // library-go는 우리 도메인이라 새 창으로 열면 앱 안에서 열려 POST 본문이 빠질 수 있어 쓰지 않는다
      toast(`도서관 사이트에서 '${keyword}'을(를) 검색해 주세요`)
      window.open(site.home, '_blank', 'noopener')
    })
    return modeOf(s)
  }
  if (s?.method !== 'POST') return null // GET·TEMPLATE·폴백: 지금처럼 새 창(앱이 사파리로 넘김)
  const major = iosMajor()
  if (major !== null && major >= 17) {
    window.location.href = `x-safari-${libraryGoUrl(site.area, keyword)}`
    return 'post'
  }
  copyTitle(keyword, toast)
  window.open(site.home, '_blank', 'noopener')
  return 'fallback'
}

export function openLibrarySearch(
  site: Pick<LibrarySite, 'area' | 'home' | 'search'>,
  keyword: string,
  toast: (text: string) => void
): LibraryOpenMode {
  if (isIosApp()) {
    const mode = openInIosApp(site, keyword, toast)
    if (mode) return mode
  }
  const s = site.search
  if (!s) {
    copyTitle(keyword, toast)
    window.open(site.home, '_blank', 'noopener')
    return 'fallback'
  }
  if (s.method === 'POST') {
    const form = document.createElement('form')
    form.method = 'post'
    form.action = s.action
    form.target = '_blank'
    form.acceptCharset = 'UTF-8'
    form.style.display = 'none'
    for (const [name, value] of Object.entries({ ...(s.extraFields ?? {}), [s.keywordField]: keyword })) {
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
  window.open(searchUrl(s, keyword)!, '_blank', 'noopener')
  return modeOf(s)
}
