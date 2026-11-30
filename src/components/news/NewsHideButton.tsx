'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

// 정원 소식 숨김·복구 버튼 (운영자 관리 목록, 2026.12.01) — 숨김은 확인 한 번(되돌릴 수 있음)
export default function NewsHideButton({ id, hidden }: { id: string; hidden: boolean }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const run = async () => {
    setPending(true)
    setError('')
    try {
      const res = await fetch(`/api/news/${id}/hide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hidden: !hidden }),
      })
      if (!res.ok) throw new Error()
      setConfirming(false)
      router.refresh()
    } catch {
      setError('처리하지 못했어요')
    } finally {
      setPending(false)
    }
  }

  if (!hidden && confirming) {
    return (
      <span className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={run}
          disabled={pending}
          className="rounded-full bg-surface-muted px-3 py-1.5 text-xs font-semibold text-red-500 disabled:opacity-50"
        >
          {pending ? '숨기는 중…' : '숨기기'}
        </button>
        <button type="button" onClick={() => setConfirming(false)} className="px-1 text-xs text-text/50">
          취소
        </button>
      </span>
    )
  }

  return (
    <span className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => (hidden ? run() : setConfirming(true))}
        disabled={pending}
        className="rounded-full bg-surface-muted px-3 py-1.5 text-xs text-text/70 disabled:opacity-50"
      >
        {hidden ? (pending ? '복구 중…' : '복구') : '숨김'}
      </button>
      {error && <span className="text-[11px] text-red-500">{error}</span>}
    </span>
  )
}
