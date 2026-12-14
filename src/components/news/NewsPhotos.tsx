'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSwipe } from '@/lib/useSwipe'
import type { NewsPhoto } from '@/lib/newsShared'

// 정원 소식 본문 사진 (2026.12.15) — 본문 폭 가득·원본 비율(자르지 않음), 설명은 사진 아래 작은 글씨.
// 누르면 검은 배경 전체 화면, 좌우로 밀어 넘기기·아래로 밀기·✕·Esc로 닫기(기록 상세 PostPhotos와 같은 동작)
export default function NewsPhotos({ photos }: { photos: NewsPhoto[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const count = photos.length
  const prev = () => setOpen((i) => (i === null || i === 0 ? i : i - 1))
  const next = () => setOpen((i) => (i === null || i >= count - 1 ? i : i + 1))
  const close = () => setOpen(null)
  const swipe = useSwipe({ onLeft: next, onRight: prev, onDown: close })

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      else if (e.key === 'ArrowLeft') setOpen((i) => (i === null || i === 0 ? i : i - 1))
      else if (e.key === 'ArrowRight') setOpen((i) => (i === null || i >= count - 1 ? i : i + 1))
    }
    window.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, count])

  const current = open === null ? null : photos[open]

  return (
    <>
      <div className="space-y-4">
        {photos.map((p, i) => (
          <figure key={p.url} className="space-y-1.5">
            <button type="button" onClick={() => setOpen(i)} className="block w-full" aria-label={`사진 ${i + 1} 크게 보기`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.caption || `사진 ${i + 1}`} loading="lazy" decoding="async" className="h-auto w-full rounded-xl" />
            </button>
            {p.caption && <figcaption className="text-center text-xs text-text/55">{p.caption}</figcaption>}
          </figure>
        ))}
      </div>

      {current &&
        createPortal(
          <div className="fixed inset-0 z-[70] flex flex-col bg-black" role="dialog" aria-modal="true" aria-label="사진 보기" {...swipe}>
            <div className="flex items-center justify-between px-4 pb-3 pt-safe-3 text-white">
              <span className="text-sm text-white/70">{count > 1 ? `${open! + 1} / ${count}` : ''}</span>
              <button type="button" onClick={close} aria-label="닫기" className="flex h-11 w-11 items-center justify-center text-2xl">
                ✕
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center px-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.url} alt={current.caption || '사진'} className="max-h-full max-w-full object-contain" />
            </div>
            <p className="min-h-12 px-4 pb-safe pt-2 text-center text-sm text-white/80">{current.caption}</p>
          </div>,
          document.body
        )}
    </>
  )
}
