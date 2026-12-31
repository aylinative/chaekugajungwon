'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { clearTutorialStep, endTutorial, finishGroupStep, getTutorialStep, leaveGroupToHome } from '@/lib/tutorial'
import { track } from '@/lib/ga'
import styles from './tutorial.module.css'

// 첫 방문 튜토리얼 1/4 '더보기 화면'(지시서 3-2·3-3) — 시기 더보기(/group/[group]) 아래쪽 종이만.
// 이 단계는 뒤 화면을 막지 않는다(목록 스크롤·주제 선택이 실제로 되어야 함) → aria-modal 없음. 마지막 책이 종이에 가리지 않게 같은 높이의 여백을 흐름에 둔다.
// '다음'·상단 '‹ 홈'(GroupHomeLink) = 홈 2단계로(lib/tutorial finishGroupStep). 책 페이지·다른 탭으로 나가면 튜토리얼을 끝낸 것으로.
const SHEET_HEIGHT = 268 // 시안 844px 화면 기준(576→844)

export default function GroupTutorialSheet() {
  const router = useRouter()
  const [on, setOn] = useState(false)
  const leavingRef = useRef(false) // 책·다른 탭 링크를 눌렀음 — 실제로 화면이 바뀌면(언마운트) 끝낸 것으로

  useEffect(() => {
    if (getTutorialStep() !== 'group') return
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOn(true)
    track('tutorial_step', { step: 'group' })
    // 책을 눌러 책 페이지로 가거나 다른 탭으로 가면 튜토리얼을 끝낸 것으로(홈으로 가는 링크·‹ 홈은 제외 — 홈이 이어 준다).
    // 누른 것만으로 지우지 않고(새 탭 열기·작성 중 확인창 취소·로그인 시트처럼 이동이 안 날 수 있음), 실제로 화면이 바뀌었을 때(아래 cleanup) 지운다.
    // ※ 개발 모드(StrictMode) 효과 이중 실행 때는 leavingRef가 false라 지워지지 않는다
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank') return
      const to = new URL(a.href, window.location.href)
      if (to.origin !== window.location.origin || to.pathname === '/' || to.pathname === window.location.pathname) return
      leavingRef.current = true
    }
    document.addEventListener('click', onClick, true)
    return () => {
      document.removeEventListener('click', onClick, true)
      if (leavingRef.current && getTutorialStep() === 'group') endTutorial()
    }
  }, [])

  if (!on) return null

  const skip = () => {
    track('tutorial_skip', { step: 'group' })
    clearTutorialStep() // 이동 표시는 leaveGroupToHome이 읽은 뒤 지운다
    setOn(false)
    leaveGroupToHome(router)
  }
  const next = () => {
    setOn(false)
    finishGroupStep(router)
  }

  return (
    <>
      <div aria-hidden style={{ height: SHEET_HEIGHT }} />
      <section
        aria-label="튜토리얼 4단계 중 1단계, 더보기 화면"
        className={`${styles.sheet} ${styles.up} fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[430px]`}
        style={{
          boxSizing: 'border-box',
          padding: '26px 24px calc(34px + env(safe-area-inset-bottom))',
          background: '#2F4526',
          color: '#FFFFFF',
          letterSpacing: '-0.02em',
          wordBreak: 'keep-all',
        }}
      >
        <p style={{ margin: '0 0 6px', fontSize: 14, fontWeight: 600, color: '#C6D6AE' }}>1 / 4</p>
        <h2 style={{ margin: 0, fontSize: 27, fontWeight: 800, lineHeight: 1.28, letterSpacing: '-0.04em' }}>이 시기 책이 여기 다 있어요</h2>
        <p style={{ margin: '10px 0 0', fontSize: 16, lineHeight: 1.55, color: '#DDE6D1' }}>
          위로 밀어 더 살펴보고,<br />주제를 골라 좁혀 볼 수도 있어요.
        </p>
        <nav aria-label="튜토리얼 이동" style={{ marginTop: 22, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <button type="button" onClick={skip} className={styles.btn} style={{ height: 52, paddingRight: 16, display: 'flex', alignItems: 'center', fontSize: 16, fontWeight: 500, color: '#DDE6D1' }}>
            건너뛰기
          </button>
          <button
            type="button"
            onClick={next}
            className={styles.btn}
            style={{ width: 132, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 12, background: '#FCEFDC', color: '#2F4526', fontSize: 17, fontWeight: 700 }}
          >
            다음
          </button>
        </nav>
      </section>
    </>
  )
}
