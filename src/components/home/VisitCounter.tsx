'use client'

import { useEffect } from 'react'
import { recordVisit } from '@/lib/homeStrip'

// 홈 방문 횟수 기록(bg_visits 쿠키, 같은 날은 1번) — 화면에는 아무것도 그리지 않는다 (2026.12.08, home-stats Step 2)
// 이번 방문에 띠를 무엇으로 보일지는 서버가 같은 규칙(lib/homeStrip visitNumber)으로 이미 정했다. 여기서는 다음 방문을 위해 기록만.
export default function VisitCounter({ today }: { today: string }) {
  useEffect(() => {
    recordVisit(today) // 서버가 정한 날짜로 — 자정을 사이에 두고 화면 판단과 기록이 어긋나지 않게
  }, [today])
  return null
}
