'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { isOpenRegion, type LibraryRegion } from '@/lib/libraryRegion'

// 도서관 찾기 지역 — 이 기기(localStorage 'bg_library_region')에만 저장. 서버·DB·프로필에 보내지 않는다. (작업지시서 5절)
// 저장이 막힌 브라우저(사생활 보호 모드 등)에서도 깨지지 않게 모두 try/catch + 이번 방문 동안은 메모리에 기억.
// 로그아웃은 localStorage를 비우지 않으므로 그대로 남는다(2026.12 확인).

const STORAGE_KEY = 'bg_library_region'
const EVENT = 'library-region-change'
let memoryRaw: string | null = null
let writeFailed = false // 저장에 실패했으면 이번 방문 동안은 메모리 값이 우선(옛 저장값이 남아 있어도)

function readRaw(): string | null {
  if (writeFailed) return memoryRaw
  try {
    return localStorage.getItem(STORAGE_KEY) ?? memoryRaw
  } catch {
    return memoryRaw
  }
}

function parse(raw: string | null): LibraryRegion | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw)
    return isOpenRegion(v) ? { sido: v.sido, area: v.area } : null
  } catch {
    return null
  }
}

export function saveLibraryRegion(region: LibraryRegion) {
  memoryRaw = JSON.stringify({ sido: region.sido, area: region.area })
  try {
    localStorage.setItem(STORAGE_KEY, memoryRaw)
    writeFailed = false
  } catch {
    writeFailed = true // 저장 불가 — memoryRaw로 이번 방문 동안만
  }
  window.dispatchEvent(new Event(EVENT))
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

// 서버 렌더·첫 화면에서는 '없음' → 브라우저에서 저장된 지역으로 바뀐다
export function useLibraryRegion(): LibraryRegion | null {
  const raw = useSyncExternalStore(subscribe, readRaw, () => null)
  return useMemo(() => parse(raw), [raw])
}
