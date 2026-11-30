'use client'

import Link from 'next/link'
import NewsBadge from '@/components/news/NewsBadge'
import { closeStrip, useStripClosed } from '@/lib/newsSeen'
import type { NewsKind } from '@/lib/newsShared'

// 홈 상단 한 줄 띠 — 운영자가 '홈 상단 띠에 올리기'를 켠 글 하나 (2026.12.01).
// ×로 닫으면 이 기기에서 같은 글은 다시 안 보인다(새 글을 띠로 올리면 다시 보임)
export default function NewsStrip({ id, kind, title }: { id: string; kind: NewsKind; title: string }) {
  const closed = useStripClosed(id)
  if (closed) return null
  return (
    <div className="mx-4 mt-3 flex items-center rounded-2xl bg-surface shadow-[0_1px_0_rgba(47,42,38,0.06)]">
      <Link href={`/news/${id}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2 pl-3 pr-1">
        <NewsBadge kind={kind} />
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-text">{title}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-text/45" aria-hidden>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </Link>
      <button
        type="button"
        onClick={() => closeStrip(id)}
        aria-label="이 소식 닫기"
        className="flex h-11 w-11 shrink-0 items-center justify-center text-text/45"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <path d="M18 6L6 18" />
          <path d="M6 6l12 12" />
        </svg>
      </button>
    </div>
  )
}
