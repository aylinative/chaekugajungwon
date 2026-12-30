'use client'

import Link from 'next/link'
import { useEffect, useState, type CSSProperties } from 'react'
import { isInAndroidApp } from '@/lib/androidApp'

// 소개 페이지(/about) 스토어 버튼 — 작업지시서 Step 2-1(애플 심사 2.3.10: 앱 안에 다른 플랫폼 이름·아이콘 금지)
// 서버(app/about/page.tsx)가 User-Agent로 variant를 정한다:
//   ios-app = UA에 BookgardeningApp(아이폰·아이패드 앱) / ios = iPhone·iPad·iPod(앱 판별이 실패해도 Google Play가 안 나오게 — 이중 안전장치)
//   android = 안드로이드(앱(TWA)인지는 서버가 모름 → 화면에서 lib/androidApp isInAndroidApp, 판별 전엔 자리만 비움)
//   desktop = 그 밖(PC·아이패드 사파리 데스크톱 모드) → 둘 다. 단 '터치 되는 맥' = 아이패드 사파리면 화면이 뜬 뒤 Google Play를 뺌(2026.12.30 운영자)
// ⚠️ ios-app·ios는 Google Play 버튼을 HTML에 아예 넣지 않는다(CSS로 숨기기 금지). 첫 렌더(서버 HTML)가 그대로 나가므로 아래 초기 상태가 곧 서버 HTML.

export type AboutVariant = 'ios-app' | 'ios' | 'android' | 'desktop'
type Resolved = 'app' | 'ios' | 'android' | 'both' | null // null = 판별 전(안드로이드)

export const IOS_STORE_URL = 'https://apps.apple.com/kr/app/id6830438312'
export const ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=kr.co.bookgardening.android'

function initial(variant: AboutVariant): Resolved {
  if (variant === 'ios-app') return 'app'
  if (variant === 'ios') return 'ios'
  if (variant === 'desktop') return 'both'
  return null
}

function useResolved(variant: AboutVariant): Resolved {
  const [resolved, setResolved] = useState<Resolved>(() => initial(variant))
  useEffect(() => {
    // 화면이 뜬 뒤에만 알 수 있는 것: 안드로이드 앱 안인지 / 아이패드 사파리(맥 UA + 터치)인지
    if (variant === 'android') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResolved(isInAndroidApp() ? 'app' : 'android')
    } else if (variant === 'desktop') {
      // 데스크톱 UA여도 안드로이드 태블릿 앱(TWA)일 수 있음 — 앱이 연 표시가 있으면 앱으로(AppBanner와 같은 판별, Codex 지적)
      if (isInAndroidApp()) setResolved('app')
      else if (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) setResolved('ios')
    }
  }, [variant])
  return resolved
}

const heroButton: CSSProperties = {
  flex: '1 1 0',
  minHeight: 56,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 12,
  background: '#3F5A31',
  color: '#FFFFFF',
  fontWeight: 700,
  textDecoration: 'none',
}

// 첫 화면: [그림책 둘러보기][App으로 받기] 같은 크기·색. 앱 안이면 둘러보기 1개(전체 너비). 판별 전엔 두 번째 자리를 비워 두고(안 보이게) 폭이 튀지 않게
export function AboutHeroButtons({ variant }: { variant: AboutVariant }) {
  const resolved = useResolved(variant)
  return (
    <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
      <Link href="/" style={heroButton}>
        그림책 둘러보기
      </Link>
      {resolved !== 'app' && (
        <a href="#download" style={{ ...heroButton, visibility: resolved === null ? 'hidden' : 'visible' }}>
          App으로 받기
        </a>
      )}
    </div>
  )
}

const storeButton: CSSProperties = {
  minHeight: 60,
  padding: '0 20px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: 12,
  background: '#26221D',
  color: '#FFFFFF',
  fontWeight: 700,
  fontSize: 18,
  textDecoration: 'none',
}

// 하단 다운로드 영역의 설명 + 버튼들. 앱 안이면 스토어 버튼·'설치 없이 웹에서 보기' 없이 '그림책 둘러보기' 1개
export function AboutDownloadButtons({ variant }: { variant: AboutVariant }) {
  const resolved = useResolved(variant)
  if (resolved === null) {
    // 안드로이드 판별 전 — 설명 1줄 + 버튼 1개 + 웹 링크 높이만큼 자리만(깜빡임 방지)
    return <div aria-hidden style={{ minHeight: 26 + 30 + 60 + 12 + 48 }} />
  }
  const inApp = resolved === 'app'
  return (
    <>
      <p style={{ margin: '0 0 30px', color: '#574F45' }}>
        {inApp ? '우리 아이와 함께 읽을 그림책 한 권을 찾아보세요.' : '책육아정원 앱에서 우리 아이와 함께 읽을 그림책 한 권을 찾아보세요.'}
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {inApp ? (
          <Link href="/" style={storeButton}>
            그림책 둘러보기
          </Link>
        ) : (
          <>
            {(resolved === 'ios' || resolved === 'both') && (
              <a href={IOS_STORE_URL} style={storeButton}>
                App Store에서 받기
              </a>
            )}
            {(resolved === 'android' || resolved === 'both') && (
              <a href={ANDROID_STORE_URL} style={storeButton}>
                Google Play에서 받기
              </a>
            )}
          </>
        )}
      </div>
      {!inApp && (
        <Link
          href="/"
          style={{
            minHeight: 48,
            marginTop: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 600,
            fontSize: 16,
            textUnderlineOffset: 4,
          }}
        >
          설치 없이 웹에서 보기
        </Link>
      )}
    </>
  )
}
