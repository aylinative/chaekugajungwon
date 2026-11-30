'use client'

import Link from 'next/link'
import { useHasNewNews } from '@/lib/newsSeen'

// 홈 헤더 오른쪽 확성기 아이콘 → 정원 소식 (2026.12.01). 마지막으로 본 뒤 새 글이 있으면 주황 점
export default function NewsHeaderLink({ latestAt }: { latestAt: string | null }) {
  const hasNew = useHasNewNews(latestAt)
  return (
    <Link
      href="/news"
      aria-label={hasNew ? '정원 소식, 새 글 있음' : '정원 소식'}
      className="relative -my-2 flex h-11 w-11 items-center justify-center text-text/60"
    >
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z" />
        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
        <path d="M18.5 5.5a9 9 0 0 1 0 13" />
      </svg>
      {hasNew && (
        <span className="absolute right-[9px] top-[9px] h-2 w-2 rounded-full bg-point ring-2 ring-bg" aria-hidden />
      )}
    </Link>
  )
}
