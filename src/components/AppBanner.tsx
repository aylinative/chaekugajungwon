'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { isInAppBrowser } from '@/lib/inAppBrowser'

// 앱 안내 띠 배너 (2026.11.27 운영자) — 페이지 맨 위 한 줄, 스크롤하면 위로 사라짐(상단 헤더는 sticky라 그대로).
// 띄우는 곳: 아이폰(사파리·앱 안 브라우저·크롬 등)·안드로이드의 모든 화면(쓰는 중·로그인 화면 제외) — SNS 글을 보고 책·기록 페이지로 바로 들어오는 사람도 보게
//   (2026.12.18 운영자: 안드로이드 앱 출시). 단 아이폰·아이패드 사파리 탭은 애플 스마트 앱 배너(layout itunes, 앱이 있으면 바로 '열기')를 쓰고 이 띠는 안 띄움.
// 안 띄우는 곳: 우리 앱 안(아이폰 UA BookgardeningApp / 안드로이드 TWA = referrer android-app://, 그 탭 동안 기억)뿐. PC(두 스토어 버튼)·홈 화면에 추가한 웹앱에도 띄움(2026.12.18 운영자 — 앱을 받아 쓸 때까지).
// ✕로 닫으면 그날만 숨김, 다음 날 다시.
// 버튼은 스토어로 — 웹에서는 앱 설치 여부를 알 수 없고, 스토어가 설치돼 있으면 '열기', 아니면 '받기'를 보여준다.

const IOS_STORE_URL = 'https://apps.apple.com/kr/app/id6830438312'
const ANDROID_PACKAGE = 'kr.co.bookgardening.android'
const ANDROID_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`

// 안드로이드 '앱 보기' — 앱이 있으면 스토어를 거치지 않고 지금 보던 화면을 앱으로 바로 열고, 없으면 플레이 스토어로(2026.12.18 운영자).
// intent:// + package: 앱(TWA, assetlinks로 이 도메인 링크를 받음)이 있으면 그 주소로 앱 실행, 없으면 브라우저가 browser_fallback_url(스토어)로 보낸다.
// 주소는 누르는 순간의 것(필터를 바꿔 주소만 바뀐 경우도 그 화면 그대로).
// intent를 못 다루는 앱 안 웹뷰 대비: 1.5초 뒤에도 이 화면이 그대로 보이면(앱도 스토어도 안 열림) 스토어 https 주소로.
function openAndroidApp() {
  const { host, pathname, search } = window.location
  const startedAt = Date.now()
  window.setTimeout(() => {
    if (document.visibilityState === 'visible' && Date.now() - startedAt < 3000) window.location.href = ANDROID_STORE_URL
  }, 1500)
  const path = `${host}${pathname}${search}`
  // 스레드·인스타·카톡 등 앱 안 브라우저(2026.12.18 실기기 — 스레드에선 앱이 있어도 스토어로 감): 패키지·스토어 대체 주소 없이 '이 주소 열기'만 요청 →
  // 안드로이드가 이 도메인 링크를 맡은 우리 앱(assetlinks 인증)을 열고, 앱이 없으면 기본 브라우저로(구글 로그인 때 기본 브라우저로 넘기는 방식과 같음)
  window.location.href = isInAppBrowser(navigator.userAgent)
    ? `intent://${path}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`
    : `intent://${path}#Intent;scheme=https;package=${ANDROID_PACKAGE};S.browser_fallback_url=${encodeURIComponent(ANDROID_STORE_URL)};end`
}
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

const DISMISS_KEY = 'appBannerDismissedDay'
// 쓰는 중이거나 로그인 흐름인 화면에선 띄우지 않는다
const HIDDEN_PATHS = ['/recommend/create', '/onboarding', '/auth']

type Target = 'ios' | 'android' | 'pc'

function targetFor(ua: string): Target | null {
  if (/BookgardeningApp/.test(ua)) return null
  // 아이패드 사파리는 UA가 맥(Macintosh)으로 나옴 — 터치가 되는 맥 = 아이패드
  const iPadOS = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPhone|iPad|iPod/i.test(ua) || iPadOS) {
    // 사파리(브라우저 탭)는 애플 스마트 앱 배너(layout itunes)가 맡음 — 앱이 있으면 바로 '열기'(2026.12.18 운영자). 홈 화면 웹앱엔 애플 배너가 안 떠서 우리 띠
    const otherBrowser = /CriOS|FxiOS|EdgiOS|OPiOS|Whale|YaBrowser|DuckDuckGo/i.test(ua)
    // 진짜 사파리 UA는 'Version/… Safari/…' — Safari/만 붙인 앱 안 브라우저를 사파리로 오인하지 않게 Version/까지 확인
    const isSafari = /Version\/[\d.]+.*Safari\//.test(ua) && !otherBrowser && !isInAppBrowser(ua)
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
    return isSafari && !standalone ? null : 'ios'
  }
  if (/Android/i.test(ua)) return inAndroidApp() ? null : 'android'
  return 'pc'
}

// 닫으면 그날(기기 날짜)만 — 다음 날 다시 뜸(2026.12.18 운영자: 앱을 받을 때까지 매일)
const today = () => new Date().toLocaleDateString('sv')

export default function AppBanner() {
  const pathname = usePathname()
  const [target, setTarget] = useState<Target | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    // 개발 서버 확인용: ?banner=preview|android|pc(닫기 기억 무시). 실서비스에선 동작 안 함
    const preview = process.env.NODE_ENV === 'development' ? new URLSearchParams(location.search).get('banner') : null
    if (preview) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setTarget(preview === 'android' || preview === 'pc' ? preview : 'ios')
      return
    }
    // 브라우저 정보는 마운트 후에만 알 수 있음(서버·첫 렌더는 null로 같게 — 하이드레이션 안전).
    // 닫기 확인보다 먼저 — 안드로이드 앱이 연 첫 화면 기억(inAndroidApp)을 놓치지 않게
    setTarget(targetFor(navigator.userAgent))
    // 닫은 날인지 — 들어올 때 + 화면으로 다시 돌아올 때마다(탭·웹앱을 켜 둔 채 날이 바뀌어도 다음 날 다시 뜨게)
    const check = () => {
      if (document.visibilityState !== 'visible') return
      try {
        setDismissed(localStorage.getItem(DISMISS_KEY) === today())
      } catch {
        setDismissed(false) // 저장소를 못 쓰면 닫기 기억 없이 표시
      }
    }
    check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])

  if (!target || dismissed || HIDDEN_PATHS.some((p) => pathname.startsWith(p))) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, today())
    } catch {
      // 무시 — 이번 방문에서만 닫힘
    }
  }

  const btn = 'shrink-0 rounded-full bg-bg px-3 py-1 text-xs font-semibold text-main'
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
        <p className="truncate text-xs text-white/80">{target === 'pc' ? '앱으로 더 편하게' : '앱에서 더 편하게 기록해요'}</p>
      </div>
      {target === 'pc' ? (
        // PC — 어느 휴대폰인지 모르니 두 스토어 모두
        <>
          <a href={IOS_STORE_URL} target="_blank" rel="noopener noreferrer" className={btn}>
            App Store
          </a>
          <a href={ANDROID_STORE_URL} target="_blank" rel="noopener noreferrer" className={btn}>
            Google Play
          </a>
        </>
      ) : (
        <a
          href={target === 'ios' ? IOS_STORE_URL : ANDROID_STORE_URL}
          onClick={(e) => {
            if (target !== 'android') return
            e.preventDefault()
            openAndroidApp()
          }}
          className={btn}
        >
          앱 보기
        </a>
      )}
    </div>
  )
}
