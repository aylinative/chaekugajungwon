'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  COMING_SOON_TEXT,
  LIBRARY_AREAS,
  OPEN_SIDOS,
  SOON_SIDOS,
  type LibraryRegion,
  type LibrarySido,
} from '@/lib/libraryRegion'

// 도서관 지역 시트 (작업지시서 2절, 프로토타입 기준) — 1단계 시·도, 2단계 시·군·구(가나다순 전체)
// - 시트를 열 때 history에 한 칸 넣고, 뒤로 가기(안드로이드·브라우저)는 시트만 닫는다. 책 화면은 그대로.
// - onPick은 칩 클릭 안에서 동기로 부른다(바로 도서관 사이트를 새 창으로 열어야 해서 — 팝업 차단 방지).
// - counts: 그 책의 시·군·구별 소장 도서관 수(1곳 이상만 숫자). 숫자가 없어도 고를 수 있다.
export default function LibraryRegionSheet({
  initialSido,
  loadCounts,
  onPick,
  onClose,
  onToast,
}: {
  initialSido: LibrarySido | null
  loadCounts: (sido: LibrarySido) => Promise<Record<string, number>>
  onPick: (region: LibraryRegion) => void
  onClose: () => void
  onToast: (text: string) => void
}) {
  const [sido, setSido] = useState<LibrarySido | null>(initialSido)
  const [counts, setCounts] = useState<Partial<Record<LibrarySido, Record<string, number>>>>({})
  const closedRef = useRef(false)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // 뒤로 가기 = 시트만 닫기. Next 라우터가 쓰는 history.state를 그대로 복사해 한 칸 추가한다(같은 주소).
  // 칸마다 고유 번호 — 닫을 때 지금 칸이 '이 시트가 넣은 칸'일 때만 되돌린다.
  const entryId = useRef('')
  useEffect(() => {
    // 한 번만(개발 모드의 StrictMode는 이 효과를 두 번 실행 — 칸이 두 개 생기지 않게)
    if (!entryId.current) {
      const base = { ...(window.history.state ?? {}) }
      delete base.__librarySheet
      entryId.current = `${Date.now()}-${Math.random()}`
      window.history.pushState({ ...base, __librarySheet: entryId.current }, '')
    }
    const onPop = () => {
      // 아직 이 시트의 칸에 있으면(앞서 닫은 시트의 늦은 뒤로 가기 등) 무시
      if (closedRef.current || window.history.state?.__librarySheet === entryId.current) return
      closedRef.current = true
      onCloseRef.current()
    }
    window.addEventListener('popstate', onPop)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('popstate', onPop)
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // 화면 안에서 닫을 때(바깥 누름·고르기) — 넣어 둔 한 칸을 되돌려 뒤로 가기가 두 번 필요하지 않게
  const close = () => {
    if (closedRef.current) return
    closedRef.current = true
    if (window.history.state?.__librarySheet === entryId.current) window.history.back()
    onCloseRef.current()
  }

  useEffect(() => {
    if (!sido || counts[sido]) return
    let alive = true
    loadCounts(sido)
      .then((c) => alive && setCounts((prev) => ({ ...prev, [sido]: c })))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [sido, counts, loadCounts])

  const chip =
    'min-h-[44px] rounded-xl border border-black/10 bg-bg px-3 text-sm text-text active:scale-[0.97]'

  return createPortal(
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="도서관 지역 선택"
      // 포털이어도 React 이벤트는 책 카드(BookSwipeNav)로 올라간다 — 시트 안 밀기가 책 넘기기가 되지 않게 막는다
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
    >
      <div className="absolute inset-0 bg-black/40" onClick={close} aria-hidden />
      <div className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[85vh] max-w-md flex-col rounded-t-3xl bg-surface px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2.5 shadow-lg">
        <div className="mx-auto mb-3.5 h-1 w-10 shrink-0 rounded-full bg-black/10" aria-hidden />
        {!sido ? (
          <>
            <p className="text-base font-bold text-text">어느 지역 도서관에서 찾을까요?</p>
            <p className="mb-3.5 mt-1 text-xs text-text/55">한 번만 고르면 다음부터는 바로 이동해요.</p>
            <div className="flex min-h-0 flex-wrap gap-2 overflow-y-auto overscroll-contain">
              {OPEN_SIDOS.map((s) => (
                <button key={s} type="button" onClick={() => setSido(s)} className={chip}>
                  {s}
                </button>
              ))}
              <p className="mb-0.5 mt-1.5 w-full text-xs text-text/45">{COMING_SOON_TEXT}</p>
              {SOON_SIDOS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-disabled="true"
                  onClick={() => onToast(COMING_SOON_TEXT)}
                  className={`${chip} text-text/30`}
                >
                  {s}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="text-base font-bold text-text">
              {sido === '서울' ? '서울 어느 구인가요?' : '경기 어느 시·군인가요?'}
            </p>
            <p className="mb-2 mt-1 text-xs text-text/55">숫자는 이 책이 있는 도서관 수예요.</p>
            <button
              type="button"
              onClick={() => setSido(null)}
              className="mb-1.5 self-start py-1 text-[13px] text-main"
            >
              ‹ 시·도 다시 고르기
            </button>
            <div className="flex min-h-0 flex-wrap gap-2 overflow-y-auto overscroll-contain pb-1">
              {LIBRARY_AREAS[sido].map((area) => {
                const n = counts[sido]?.[area] ?? 0
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => {
                      onPick({ sido, area })
                      close()
                    }}
                    className={chip}
                  >
                    {area}
                    {n > 0 && <span className="ml-1 font-bold text-main">{n}</span>}
                  </button>
                )
              })}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  )
}
