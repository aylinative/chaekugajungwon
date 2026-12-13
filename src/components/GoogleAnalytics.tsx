'use client'

import { useEffect } from 'react'
import { createClient } from '@/lib/supabase'
import { isGaOptedOut } from '@/lib/gaOptOut'
import { gaSendingAllowed } from '@/lib/gaStart'

// 구글 애널리틱스(GA4) — 활성 사용자·재방문을 이용 환경별로 보기 위해 (2026.12.04 운영자)
// - 측정 ID: 환경변수 NEXT_PUBLIC_GA_ID(G-…). 없거나 개발 서버면 아무것도 안 함. NEXT_PUBLIC_*라 값 바꾸면 재배포.
// - 이용 환경: 사용자 속성 app_platform = ios_app | android_app | web
//     · ios_app: 우리 아이폰 앱(UA에 BookgardeningApp/iOS — capacitor.config appendUserAgent)
//     · android_app: 우리 안드로이드 앱(TWA — 크롬으로 열려 UA로는 구분 불가). 앱이 열 때 referrer가 android-app://패키지 →
//       그 탭(세션) 동안 sessionStorage에 기억. localStorage는 같은 크롬의 일반 탭과 공유되므로 쓰지 않음.
//     · web: 나머지(모바일·PC 브라우저, 앱 안 브라우저, 홈 화면 추가). 아이폰/안드로이드/PC 구분은 GA 기본 '운영체제'로.
//   ⚠️ GA 관리 → 맞춤 정의에 사용자 범위 측정기준 app_platform을 등록해야 보고서에서 나눠 볼 수 있다.
// - 운영자 계정(users.is_operator)은 보내지 않음 — 운영자가 관리 화면을 자주 열어 숫자가 부풀지 않게.
//   로그인은 카카오·구글·Apple 모두 페이지를 새로 불러오므로 마운트 때 한 번 확인하면 충분하다.
// - 이 기기에서 수집 끄기(localStorage ga:optout=1)면 스크립트를 아예 불러오지 않음 — 개인정보처리방침의 거부 방법.
// - 구글 신호·광고 개인화(2026.12.14 운영자 — GA에서 켜 둠): 웹에서만 GA 설정을 따르고, 우리 앱(아이폰·안드로이드)에서는 끔.
//   앱에서 켜면 애플 기준 '추적'이라 앱 추적 허용 팝업(ATT)·앱 수정·재심사가 필요하고, 앱스토어 신고('추적 안 함')와도 어긋난다.
//   ⚠️ 앱에서도 켜려면 앱스토어 신고·ATT·플레이 데이터 보안을 먼저 바꿀 것. 개인정보처리방침에 이 구분이 적혀 있음.
// - 화면 이동(page_view)은 GA4 '향상된 측정'의 브라우저 기록 변경으로 자동 집계.

const GA_ID = process.env.NEXT_PUBLIC_GA_ID
// 구글 태그 관리자(GTM) 컨테이너 (2026.12.07 운영자 — 나중에 다른 태그용). GA와 같은 조건(운영자 제외·수집 끄기·시행일)으로 함께 불러옴.
// ⚠️ GA는 위 GA_ID로 이미 직접 보내므로 이 컨테이너 안에 GA4 태그(G-06B7SEE8ZL)를 또 넣으면 방문이 두 번 집계된다.
const GTM_ID = 'GTM-WHM7TW7S'
// 안드로이드 앱 패키지 — 실제 출시 앱은 .android(2026.11.27 새 앱), .app은 출시 안 한 옛 앱(assetlinks와 같은 두 개)
const ANDROID_APP_HOSTS = ['kr.co.bookgardening.android', 'kr.co.bookgardening.app']
const PLATFORM_KEY = 'ga:platform'

type Gtag = (...args: unknown[]) => void

function fromAndroidApp(): boolean {
  try {
    const r = new URL(document.referrer)
    return r.protocol === 'android-app:' && ANDROID_APP_HOSTS.includes(r.host)
  } catch {
    return false
  }
}

function detectPlatform(): 'ios_app' | 'android_app' | 'web' {
  if (/BookgardeningApp\/iOS/.test(navigator.userAgent)) return 'ios_app'
  const fromApp = fromAndroidApp()
  try {
    if (fromApp) sessionStorage.setItem(PLATFORM_KEY, 'android_app')
    if (sessionStorage.getItem(PLATFORM_KEY) === 'android_app') return 'android_app'
  } catch {
    // 저장소를 못 쓰면 첫 화면의 referrer로만 판단
  }
  return fromApp ? 'android_app' : 'web'
}

// 보내도 되면 true. 로그인했는데 운영자인지 확인하지 못하면 이번엔 보내지 않는다(운영자 숫자가 섞이지 않게, 다음 방문에 다시 확인)
async function allowedToTrack(): Promise<boolean> {
  if (isGaOptedOut()) return false
  try {
    const supabase = createClient()
    const { data, error } = await supabase.auth.getSession()
    if (error) return false
    const uid = data.session?.user.id
    if (!uid) return true // 로그인 전(게스트)
    const cacheKey = `ga:op:${uid}`
    let cached: string | null = null
    try {
      cached = sessionStorage.getItem(cacheKey)
    } catch {}
    if (cached) return cached === '0'
    const { data: row, error: rowError } = await supabase.from('users').select('is_operator').eq('id', uid).maybeSingle()
    if (rowError || !row) return false
    const op = Boolean(row.is_operator)
    try {
      sessionStorage.setItem(cacheKey, op ? '1' : '0')
    } catch {}
    return !op
  } catch {
    return false
  }
}

export default function GoogleAnalytics() {
  useEffect(() => {
    // 방침 시행 1시간 뒤부터 보냄(lib/gaStart) — /privacy가 1시간마다 새로 만들어져 새 문구로 바뀐 뒤 + 기기 시계 오차 여유
    if (!GA_ID || process.env.NODE_ENV !== 'production' || !gaSendingAllowed()) return
    let cancelled = false
    // 플랫폼 판단은 referrer가 남아 있는 첫 화면에서 바로
    const platform = detectPlatform()
    allowedToTrack().then((ok) => {
      if (cancelled || !ok) return
      const w = window as unknown as { dataLayer: unknown[]; gtag?: Gtag }
      if (w.gtag) return
      w.dataLayer = w.dataLayer || []
      // gtag.js는 arguments 객체 형태를 기대한다
      w.gtag = function gtag() {
        // eslint-disable-next-line prefer-rest-params
        w.dataLayer.push(arguments)
      }
      w.gtag('js', new Date())
      w.gtag('set', 'user_properties', { app_platform: platform })
      w.gtag('config', GA_ID, {
        // 앱에서는 구글 신호·광고 개인화 끔(위 설명), 웹은 GA 관리 설정을 따름
        ...(platform === 'web' ? {} : { allow_google_signals: false, allow_ad_personalization_signals: false }),
      })
      const s = document.createElement('script')
      s.async = true
      s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`
      document.head.appendChild(s)
      // GTM 컨테이너 — 위와 같은 dataLayer를 씀(운영자가 준 설치 코드: gtm.js + gtag('js'), 'js'는 위에서 이미 넣음).
      // 웹에서만 — GTM에 나중에 넣는 광고 태그 등이 앱에서 돌면 애플 '추적'(ATT 필요)이 될 수 있어서(2026.12.14)
      if (platform === 'web') {
        const t = document.createElement('script')
        t.async = true
        t.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`
        document.head.appendChild(t)
      }
    })
    return () => {
      cancelled = true
    }
  }, [])
  return null
}
