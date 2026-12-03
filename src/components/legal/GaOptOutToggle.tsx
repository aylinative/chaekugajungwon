'use client'

import { useEffect, useState } from 'react'
import { isGaOptedOut, setGaOptOut } from '@/lib/gaOptOut'

// 개인정보처리방침의 '이용 통계 수집 거부' 버튼 (2026.12.04) — 이 기기(브라우저·앱)에서 구글 애널리틱스를 끄고 켠다.
// 끄면 다음 화면부터 스크립트를 불러오지 않는다(지금 열린 화면은 새로고침해야 완전히 멈춤 → 끌 때 새로고침).
// startLabel: 시행 전이면 '○월 ○일부터 수집 예정'으로 안내(방침 시행 전 문구와 맞춤)
export default function GaOptOutToggle({ startLabel }: { startLabel?: string }) {
  const [off, setOff] = useState<boolean | null>(null)

  useEffect(() => {
    // 기기 저장소는 마운트 후에만 읽을 수 있음
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOff(isGaOptedOut())
  }, [])

  if (off === null) return null

  const toggle = () => {
    const next = !off
    setGaOptOut(next)
    setOff(next)
    if (next) window.location.reload()
  }

  return (
    <div className="mt-2 flex items-center justify-between gap-3 rounded-xl bg-surface-muted p-3 text-xs">
      <span>
        {off
          ? '이 기기에서는 이용 통계를 수집하지 않아요.'
          : startLabel
            ? `${startLabel}부터 이 기기에서 이용 통계를 수집해요.`
            : '이 기기에서 이용 통계를 수집하고 있어요.'}
      </span>
      <button
        type="button"
        onClick={toggle}
        className="shrink-0 rounded-full border border-main/40 px-3 py-1 font-medium text-main"
      >
        {off ? '다시 켜기' : '수집 끄기'}
      </button>
    </div>
  )
}
