'use client'

import { useEffect } from 'react'

// 새로 들어온 화면은 맨 위부터 (2026.12.15 운영자 — 시기 더보기에서 책을 눌렀는데 책 페이지가 중간부터 보이던 문제).
// Next가 이동할 때 맨 위로 올리지만, 휴대폰에서 스크롤 관성이 남은 채 누르면 새 화면까지 이어져 내려간 채로 보일 수 있다.
// 그래서 화면이 그려진 직후 한 번 더(그리고 다음 프레임에 한 번 더) 맨 위로.
// 뒤로·앞으로 가기(popstate)로 돌아온 화면은 건드리지 않는다 — 보던 위치(예: 시기 더보기 목록)가 그대로 남게.
// 마지막 뒤로·앞으로 가기 시각 — 이 컴포넌트가 없는 화면(홈 등)으로 돌아간 기록이 다음 새 이동까지 남지 않게 '방금'(4초 안 — 느린 화면도 덮게)만 본다
// 시트를 닫으며 부르는 history.back()도 popstate라, 그때 머물던 주소와 같을 때만 '돌아온 화면'으로 본다(다른 책으로 넘어가면 맨 위로)
let lastHistoryNav = 0
let lastHistoryUrl = ''
const currentUrl = () => window.location.pathname + window.location.search
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    lastHistoryNav = Date.now()
    lastHistoryUrl = currentUrl()
  })
}

export default function ScrollTopOnEnter() {
  useEffect(() => {
    if (Date.now() - lastHistoryNav < 4000 && currentUrl() === lastHistoryUrl) return
    window.scrollTo(0, 0)
    const raf = requestAnimationFrame(() => window.scrollTo(0, 0))
    return () => cancelAnimationFrame(raf)
  }, [])
  return null
}
