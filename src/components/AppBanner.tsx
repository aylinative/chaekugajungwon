'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'

// 앱 안내 띠 배너 (2026.11.27 운영자) — 페이지 맨 위 한 줄, 스크롤하면 위로 사라짐(상단 헤더는 sticky라 그대로).
// 띄우는 곳: 아이폰(사파리·앱 안 브라우저·크롬 등)·안드로이드의 모든 화면(쓰는 중·로그인 화면 제외) — SNS 글을 보고 책·기록 페이지로 바로 들어오는 사람도 보게
//   (2026.12.18 운영자: 안드로이드 앱 출시. 아이폰 사파리도 애플 스마트 앱 배너(크림색, 색 변경 불가) 대신 이 올리브 띠로 — layout itunes 삭제).
// 안 띄우는 곳: PC·우리 앱 안(아이폰 UA BookgardeningApp / 안드로이드 TWA = referrer android-app://, 그 탭 동안 기억)·홈 화면 추가(PWA).
// 버튼은 스토어로 — 웹에서는 앱 설치 여부를 알 수 없고, 스토어가 설치돼 있으면 '열기', 아니면 '받기'를 보여준다.

const IOS_STORE_URL = 'https://apps.apple.com/kr/app/id6830438312'
const ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=kr.co.bookgardening.android'
// 안드로이드 앱(TWA)은 크롬으로 열려 UA로 구분이 안 됨 — 앱이 연 첫 화면의 referrer로 판단해 그 탭(sessionStorage) 동안 기억(GoogleAnalytics와 같은 방식)
const ANDROID_APP_HOSTS = ['kr.co.bookgardening.android', 'kr.co.bookgardening.app']
const ANDROID_APP_KEY = 'appBanner:androidApp'

function inAndroidApp(): boolean {
  let fromApp = false
  try {
    const r = new URL(document.referrer)
    fromApp = r.protocol === 'android-app:' && ANDROID_APP_HOSTS.includes(r.host)
  } catch {
    // referrer 없음
  }
  try {
    if (fromApp) sessionStorage.setItem(ANDROID_APP_KEY, '1')
    return fromApp || sessionStorage.getItem(ANDROID_APP_KEY) === '1'
  } catch {
    return fromApp
  }
}

const DISMISS_KEY = 'appBannerDismissedAt'
const DISMISS_DAYS = 14
// 쓰는 중이거나 로그인 흐름인 화면에선 띄우지 않는다
const HIDDEN_PATHS = ['/recommend/create', '/onboarding', '/auth']

function storeUrlFor(ua: string): string | null {
  if (/BookgardeningApp/.test(ua)) return null
  // 아이패드 사파리는 UA가 맥(Macintosh)으로 나옴 — 터치가 되는 맥 = 아이패드
  const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPhone|iPad|iPod/i.test(ua) || iPadOS) return IOS_STORE_URL
  if (/Android/i.test(ua)) return inAndroidApp() ? null : ANDROID_STORE_URL
  return null
}

export default function AppBanner() {
  const pathname = usePathname()
  const [storeUrl, setStoreUrl] = useState<string | null>(null)

  useEffect(() => {
    // 개발 서버 확인용: ?banner=preview면 아이폰 앱 안 브라우저처럼 표시(닫기 기억 무시). 실서비스에선 동작 안 함
    if (process.env.NODE_ENV === 'development' && new URLSearchParams(location.search).get('banner') === 'preview') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStoreUrl(IOS_STORE_URL)
      return
    }
    if (window.matchMedia('(display-mode: standalone)').matches) return
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY))
      if (at && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000) return
    } catch {
      // 저장소를 못 쓰면 닫기 기억 없이 표시
    }
    // 브라우저 정보는 마운트 후에만 알 수 있음(서버·첫 렌더는 null로 같게 — 하이드레이션 안전)
    setStoreUrl(storeUrlFor(navigator.userAgent))
  }, [])

  if (!storeUrl || HIDDEN_PATHS.some((p) => pathname.startsWith(p))) return null

  const dismiss = () => {
    setStoreUrl(null)
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      // 무시 — 이번 방문에서만 닫힘
    }
  }

  // 올리브 배경·크림 버튼 (2026.12.01 운영자 — 홈 배경과 같은 색이라 눈에 안 띄어서)
  return (
    <div className="flex items-center gap-2.5 bg-main px-3 py-2 text-white">
      <button
        type="button"
        onClick={dismiss}
        aria-label="앱 안내 닫기"
        className="-ml-1 flex h-7 w-7 shrink-0 items-center justify-center text-white/70"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon-192.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-lg" />
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate text-sm font-semibold">책육아정원 앱</p>
        <p className="truncate text-xs text-white/80">앱에서 더 편하게 기록해요</p>
      </div>
      <a
        href={storeUrl}
        className="shrink-0 rounded-full bg-bg px-3 py-1 text-xs font-semibold text-main"
      >
        앱 보기
      </a>
    </div>
  )
}
