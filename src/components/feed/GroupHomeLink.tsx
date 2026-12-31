'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { finishGroupStep, getTutorialStep } from '@/lib/tutorial'

// 시기 더보기 '‹ 홈' — 지금 고른 주제(주소의 cat·tags, GroupBrowser가 고를 때마다 갱신)를 가지고 홈으로 (2026.12.10 운영자)
export default function GroupHomeLink() {
  const router = useRouter()
  return (
    <Link
      href="/"
      className="text-sm text-main"
      onClick={(e) => {
        // 첫 방문 튜토리얼 '더보기 화면' 단계면 '다음'과 같게(홈 2단계로, 2026.12.31)
        if (getTutorialStep() === 'group') {
          e.preventDefault()
          finishGroupStep(router)
          return
        }
        const cur = new URLSearchParams(window.location.search)
        const p = new URLSearchParams()
        const cat = cur.get('cat')
        const tags = cur.get('tags')
        if (cat) p.set('cat', cat)
        if (tags) p.set('tags', tags)
        const q = p.toString()
        if (!q) return
        e.preventDefault()
        router.push(`/?${q}`)
      }}
    >
      ‹ 홈
    </Link>
  )
}
