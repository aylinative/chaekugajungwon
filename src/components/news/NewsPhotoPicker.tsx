'use client'

import { useRef, useState } from 'react'
import { createClient } from '@/lib/supabase'
import { shrinkImage } from '@/lib/imageShrink'
import { NEWS_CAPTION_MAX, NEWS_IMAGES_BUCKET, NEWS_PHOTOS_MAX, type NewsPhoto } from '@/lib/newsShared'

// 정원 소식 글쓰기 — 사진 넣기 (2026.12.15)
//   고르는 즉시 줄여서(1600px·80%·위치 정보 제거) news-images 버킷에 올리고, 사진마다 설명(선택)·순서 바꾸기·삭제.
//   글에는 본문 아래에 이 순서대로 나온다. 빠진 사진 파일은 저장할 때 서버가 지운다.
export default function NewsPhotoPicker({
  photos,
  onChange,
  onBusyChange,
}: {
  photos: NewsPhoto[]
  onChange: (next: NewsPhoto[] | ((prev: NewsPhoto[]) => NewsPhoto[])) => void
  onBusyChange: (busy: boolean) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  // 이번에 새로 올린 사진 — 저장 전에 삭제하면 파일도 바로 지운다(저장된 사진은 글 저장 때 서버가 지움)
  const freshRef = useRef(new Set<string>())
  const [uploading, setUploading] = useState(0)
  const [error, setError] = useState('')
  const left = NEWS_PHOTOS_MAX - photos.length

  const pick = async (files: FileList | null) => {
    const list = Array.from(files ?? []).filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name))
    if (inputRef.current) inputRef.current.value = '' // 같은 사진을 다시 고를 수 있게
    if (list.length === 0) return
    setError('')
    const take = list.slice(0, Math.max(0, left))
    if (list.length > take.length) setError(`사진은 ${NEWS_PHOTOS_MAX}장까지 넣을 수 있어요.`)
    if (take.length === 0) return

    setUploading((n) => n + take.length)
    onBusyChange(true)
    const supabase = createClient()
    let failed = 0
    // 고른 순서를 지키려고 한 장씩 올린다(한 장당 1초 안팎)
    for (const file of take) {
      try {
        const blob = await shrinkImage(file)
        const path = `posts/${crypto.randomUUID()}.jpg`
        const { error: upError } = await supabase.storage
          .from(NEWS_IMAGES_BUCKET)
          .upload(path, blob, { contentType: 'image/jpeg' })
        if (upError) throw upError
        const url = supabase.storage.from(NEWS_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl
        freshRef.current.add(url)
        onChange((prev) => [...prev, { url, caption: '' }])
      } catch (e) {
        console.error('정원 소식 사진 올리기 실패:', e)
        failed += 1
      } finally {
        setUploading((n) => n - 1)
      }
    }
    onBusyChange(false)
    if (failed) setError(`사진 ${failed}장을 올리지 못했어요. 다시 골라 주세요.`)
  }

  const update = (i: number, patch: Partial<NewsPhoto>) =>
    onChange((prev) => prev.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const move = (i: number, d: -1 | 1) =>
    onChange((prev) => {
      const next = [...prev]
      const j = i + d
      if (j < 0 || j >= next.length) return prev
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  const remove = (i: number) => {
    const url = photos[i]?.url
    onChange((prev) => prev.filter((_, j) => j !== i))
    if (url && freshRef.current.has(url)) {
      freshRef.current.delete(url)
      const path = url.split(`/${NEWS_IMAGES_BUCKET}/`)[1]
      if (path) {
        createClient()
          .storage.from(NEWS_IMAGES_BUCKET)
          .remove([path])
          .then(({ error: e }) => e && console.error('정원 소식 사진 지우기 실패:', e))
      }
    }
  }

  return (
    <section className="space-y-2.5 rounded-2xl border border-dashed border-black/15 bg-surface p-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-text">
          사진 <span className="font-normal text-text/45">(선택 · {photos.length}/{NEWS_PHOTOS_MAX})</span>
        </h2>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={left <= 0 || uploading > 0}
          className="rounded-lg border border-main/40 px-3 py-1.5 text-sm font-medium text-main disabled:opacity-40"
        >
          {uploading > 0 ? `올리는 중… (${uploading})` : '사진 선택'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => pick(e.target.files)}
        />
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}

      {photos.length > 0 && (
        <ul className="space-y-2">
          {photos.map((p, i) => (
            <li key={p.url} className="flex gap-2.5 rounded-lg bg-surface-muted p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={p.caption || `사진 ${i + 1}`} className="h-16 w-16 shrink-0 rounded-md object-cover" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    value={p.caption}
                    onChange={(e) => update(i, { caption: e.target.value.slice(0, NEWS_CAPTION_MAX) })}
                    maxLength={NEWS_CAPTION_MAX}
                    placeholder="사진 설명 (선택)"
                    aria-label={`사진 ${i + 1} 설명`}
                    className="min-w-0 flex-1 rounded-lg border border-black/10 bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-main"
                  />
                </div>
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label={`사진 ${i + 1} 앞으로`}
                    className="rounded-full border border-black/10 bg-surface px-2.5 py-1 text-text/60 disabled:opacity-30"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(i, 1)}
                    disabled={i === photos.length - 1}
                    aria-label={`사진 ${i + 1} 뒤로`}
                    className="rounded-full border border-black/10 bg-surface px-2.5 py-1 text-text/60 disabled:opacity-30"
                  >
                    ↓
                  </button>
                  <span className="flex-1" />
                  <button
                    type="button"
                    onClick={() => remove(i)}
                    aria-label={`사진 ${i + 1} 삭제`}
                    className="rounded-full border border-black/10 bg-surface px-3 py-1 text-text/60"
                  >
                    삭제
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
