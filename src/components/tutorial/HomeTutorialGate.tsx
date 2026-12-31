'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import {
  clearTutorialStep,
  getTutorialStep,
  hasSeenLegacyOnboarding,
  hasSeenTutorial,
  postOnboarded,
} from '@/lib/tutorial'
import { markStatsSeenToday } from '@/lib/siteStatsSeen'

// 홈 첫 방문 튜토리얼 — 띄울지 결정하는 문지기 (2026.12.31, 지시서 2절). 띄울 때만 본체(HomeTutorial)를 불러와 홈 첫 로딩에 영향이 없게.
// 서버(app/page.tsx)가 넘겨주는 것:
//   who      guest = 비회원 / member = 회원인데 onboarded_at이 비어 있고 기록 0건 / null = 그 외(기존 회원) → 자동으로 띄우지 않음
//   onboardedPending = 회원인데 onboarded_at이 비어 있음 — 비회원 때 이미 본 기기면 띄우지 않고 POST /api/onboarding만 조용히
//   replay   /?tutorial=1 — 조건을 무시하고 1단계부터, '봤음' 기록은 바꾸지 않음
//   blocked  ?login=…(로그인 시트)·cat·tags가 있는 주소 → 이번에는 띄우지 않음
// 진행 중(sessionStorage 단계가 남아 있음 — 시기 더보기에 다녀옴)이면 조건과 상관없이 그 단계로 이어 간다.
const HomeTutorial = dynamic(() => import('./HomeTutorial'), { ssr: false })

export type TutorialWho = 'guest' | 'member' | 'replay'
export type HomeStep = 'welcome' | 1 | 2 | 3 | 4

export default function HomeTutorialGate({
  who,
  onboardedPending,
  replay,
  blocked,
  isLoggedIn,
}: {
  who: 'guest' | 'member' | null
  onboardedPending: boolean
  replay: boolean
  blocked: boolean
  isLoggedIn: boolean
}) {
  const [start, setStart] = useState<{ step: HomeStep; who: TutorialWho } | null>(null)

  useEffect(() => {
    const decide = (): { step: HomeStep; who: TutorialWho } | null => {
      if (replay) {
        // 주소의 tutorial은 읽은 뒤 바로 지움(새로고침·공유 때 다시 안 뜨게)
        try {
          const u = new URL(window.location.href)
          u.searchParams.delete('tutorial')
          window.history.replaceState(window.history.state, '', u.pathname + (u.search || '') + u.hash)
        } catch {
          // 무시
        }
        return { step: 1, who: 'replay' }
      }
      const saved = getTutorialStep()
      if (saved && blocked) {
        // 더보기에서 기록하기 탭을 눌러 로그인 시트와 함께 홈으로 왔을 때(/?login=…) 등 — 시트와 겹치지 않게 진행을 접는다
        clearTutorialStep()
        return null
      }
      if (saved) {
        // 더보기에 다녀오는 중: 'group'인 채 돌아왔으면(휴대폰 뒤로 가기) 1단계를 다시, '다음'으로 왔으면 2단계부터
        const step: HomeStep = saved === 'home-2' ? 2 : saved === 'home-3' ? 3 : saved === 'home-4' ? 4 : 1
        return { step, who: who === 'member' ? 'member' : 'guest' }
      }
      if (blocked) return null
      if (who === 'guest') return hasSeenTutorial() || hasSeenLegacyOnboarding() ? null : { step: 'welcome', who: 'guest' }
      if (who === 'member') {
        if (hasSeenTutorial()) {
          if (onboardedPending) void postOnboarded() // 비회원 때 본 사람이 가입 — 띄우지 않고 계정에만 기록
          return null
        }
        return { step: 'welcome', who: 'member' }
      }
      if (onboardedPending && hasSeenTutorial()) void postOnboarded()
      return null
    }
    const plan = decide()
    if (!plan) return
    // 띄우기로 했으면 스플래시가 끝나길 기다리는 동안 본체 코드를 미리 받아 둔다(2026.12.31 운영자 — 실서비스에서 3~4초 뒤에야 떠서)
    import('./HomeTutorial').catch(() => {}) // 미리 받기 실패는 무시(띄울 때 dynamic이 다시 시도)
    // 튜토리얼을 띄우는 날은 '어제까지 쌓인 기록' 배너가 저절로 뜨지 않게(헤더 아이콘으로 여는 건 그대로)
    markStatsSeenToday()
    // 시작 화면(스플래시)이 사라진 뒤에
    let cancelled = false
    let timer: number | undefined
    const tick = () => {
      if (cancelled) return
      if (document.querySelector('[data-splash]')) {
        timer = window.setTimeout(tick, 200)
        return
      }
      setStart(plan)
    }
    tick()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [who, onboardedPending, replay, blocked])

  if (!start) return null
  return <HomeTutorial initialStep={start.step} who={start.who} isLoggedIn={isLoggedIn} onClose={() => setStart(null)} />
}
