// 우리 안드로이드 앱(TWA) 안인지 판단 — AppBanner(띠 숨김)·GoogleAnalytics(app_platform) 공용 (2026.12.22 운영자)
// TWA는 크롬으로 열려 UA로 구분이 안 된다. 앱이 화면을 열면 첫 화면의 referrer가 android-app://<패키지>.
// 문제: 카톡 안 브라우저 → 구글 로그인 → 로그인 주소가 앱(TWA)으로 열리면 구글을 거치며 referrer가 사라져 앱 안인데 '웹'으로 보였다.
// 판단:
//   1) referrer가 우리 패키지 → 앱. 그 탭(sessionStorage)과 이 기기(localStorage) 모두에 기억
//   2) 그 탭에서 이미 앱으로 판단됨(sessionStorage) → 앱
//   3) referrer 없어도 안드로이드 + 홈 화면처럼 열림(display-mode: standalone) + 이 기기에서 앱을 연 적 있음(localStorage) → 앱
// ⚠️ localStorage만으로는 판단하지 않는다 — TWA는 크롬 일반 탭과 저장소를 같이 써서, 앱을 한 번 연 뒤 크롬 탭에서도 앱으로 보이게 된다.
//    (크롬 일반 탭·카톡 안 브라우저는 standalone이 아니라 3)에 안 걸림)
// ⚠️ 서버 전용 API를 import하지 말 것 — 브라우저 컴포넌트가 가져간다. 브라우저에서만 호출(마운트 뒤).

// 실제 출시 앱은 .android(2026.11.27 새 앱), .app은 출시 안 한 옛 앱(assetlinks와 같은 두 개)
const ANDROID_APP_HOSTS = ['kr.co.bookgardening.android', 'kr.co.bookgardening.app']
const SESSION_KEY = 'androidApp:session'
const DEVICE_KEY = 'androidApp:seen'

function launchedFromApp(): boolean {
  try {
    const r = new URL(document.referrer)
    return r.protocol === 'android-app:' && ANDROID_APP_HOSTS.includes(r.host)
  } catch {
    return false
  }
}

function read(storage: () => Storage, key: string): boolean {
  try {
    return storage().getItem(key) === '1'
  } catch {
    return false
  }
}

function write(storage: () => Storage, key: string) {
  try {
    storage().setItem(key, '1')
  } catch {
    // 저장소를 못 쓰면 이번 화면만 판단
  }
}

export function isInAndroidApp(): boolean {
  const session = () => window.sessionStorage
  const device = () => window.localStorage
  if (launchedFromApp()) {
    write(session, SESSION_KEY)
    write(device, DEVICE_KEY)
    return true
  }
  if (read(session, SESSION_KEY)) return true
  // 여기부터는 추측(앱이 연 표시가 없음) — 안드로이드에서만. 앞의 두 경우는 UA를 보지 않음(데스크톱 모드 UA인 안드로이드 태블릿도 앱이 연 표시로 판단)
  if (!/Android/i.test(navigator.userAgent)) return false
  let standalone = false
  try {
    standalone = window.matchMedia('(display-mode: standalone)').matches
  } catch {
    // matchMedia가 없으면 standalone 아님으로
  }
  if (standalone && read(device, DEVICE_KEY)) {
    write(session, SESSION_KEY)
    return true
  }
  return false
}
