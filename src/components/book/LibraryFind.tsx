'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { libraryKeyword, type LibraryRegion, type LibrarySido } from '@/lib/libraryRegion'
import { saveLibraryRegion, useLibraryRegion } from '@/lib/libraryRegionStore'
import { openLibrarySearch, type LibraryOpenMode } from '@/lib/libraryOpen'
import type * as SitesModule from '@/data/librarySites'

// 책 정보 카드 '📚 도서관에서 찾기 ›' (2026.12, 도서관찾기_작업지시서 1·3·4·5·8절)
// - 책육아정원은 '어느 지역 도서관에 있는지(소장)'까지만. 대출 가능·예약·상호대차는 도서관 사이트에서.
// - 누르면 중간 페이지 없이 지역 통합 도서관 사이트의 제목 검색 결과를 새 창으로. 지역은 처음 한 번만 시트로 묻는다.
// - 링크는 오른쪽 칸 '책 정보 보기 ›' 다음 줄, 소장 줄·교육청 링크는 표지 줄 아래 카드 전체 폭
//   (오른쪽 칸은 360px 화면에서 169px라 소장 줄이 한 줄로 안 들어감 — 2026.12.11 실측)
// - 소장 줄: 지역이 있을 때만. 1곳 이상 '금천구 도서관 3곳에 있어요 · 지역 변경', 0곳·실패는 '금천구 · 지역 변경'
//   (0곳이라고 말하지 않음 — 정보나루에 없는 구판이 있을 수 있어서). 마이페이지 설정이 없으므로 '지역 변경'은 늘 보임.
// - 교육청 소속 도서관은 구·시 통합검색에 안 나와서, 그런 지역은 '교육청 도서관에서도 찾기 ›'를 함께 (운영자 2026.12.11)
// - 사이트 목록(src/data/librarySites.ts)과 시트는 첫 로딩에 넣지 않고 화면이 뜬 뒤 불러온다.
const LibraryRegionSheet = dynamic(() => import('./LibraryRegionSheet'), { ssr: false })

type Sites = typeof SitesModule
type Gtag = (cmd: 'event', name: string, params: Record<string, string>) => void

function track(name: string, params: Record<string, string>) {
  // GA가 켜진 경우에만(수집 거부·운영자는 GoogleAnalytics가 gtag를 만들지 않음). 위치 정보는 보내지 않는다.
  try {
    ;(window as unknown as { gtag?: Gtag }).gtag?.('event', name, params)
  } catch {}
}

const HOLDINGS_TIMEOUT_MS = 5000

type Ctx = {
  region: LibraryRegion | null
  count: number | null
  hasEdu: boolean
  find: () => void
  change: () => void
  edu: () => void
}
const LibraryFindContext = createContext<Ctx | null>(null)

// 책 정보 카드를 감싸 링크(LibraryFindLink)·소장 줄(LibraryFindHoldings)이 같은 지역·소장 수·시트를 쓰게 한다
export default function LibraryFind({ isbn, title, children }: { isbn: string; title: string; children: ReactNode }) {
  const region = useLibraryRegion()
  const regionKey = region ? `${region.sido} ${region.area}` : ''
  // 소장 수는 어느 지역의 답인지 같이 기억 — 지역을 바꾸면 옛 숫자는 무시(새 답이 올 때까지 '금천구 · 지역 변경')
  const [holdings, setHoldings] = useState<{ key: string; count: number | null } | null>(null)
  const count = holdings?.key === regionKey ? holdings.count : null
  const [sheet, setSheet] = useState<null | 'find' | 'change'>(null)
  const [toast, setToast] = useState('')
  const [sites, setSites] = useState<Sites | null>(null) // 사이트 목록(화면이 뜬 뒤 받음)
  const sitesPromise = useRef<Promise<Sites> | null>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadSites = useCallback(() => {
    sitesPromise.current ??= import('@/data/librarySites').then(
      (m) => {
        setSites(m)
        return m
      },
      (e) => {
        sitesPromise.current = null // 받기 실패 — 다음에 다시 시도
        throw e
      }
    )
    return sitesPromise.current
  }, [])

  const showToast = useCallback((text: string) => {
    setToast(text)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2500)
  }, [])

  const fetchCounts = useCallback(
    async (r: LibraryRegion): Promise<{ count: number | null; areas: Record<string, number> }> => {
      const qs = new URLSearchParams({ isbn, sido: r.sido, area: r.area })
      const res = await fetch(`/api/library-holdings?${qs}`, { signal: AbortSignal.timeout(HOLDINGS_TIMEOUT_MS) })
      if (!res.ok) return { count: null, areas: {} }
      return res.json()
    },
    [isbn]
  )

  // 처음: 사이트 목록 미리 받아 두기(누르는 순간 바로 열 수 있게) — 화면이 뜬 직후(첫 로딩 묶음과는 별도 파일)
  useEffect(() => {
    loadSites().catch(() => {})
  }, [loadSites])

  // 소장 수 — 지역이 있을 때 화면이 뜬 뒤 1회(지역을 바꾸면 다시). 실패·5초 초과면 null
  useEffect(() => {
    if (!region) return
    let alive = true
    const key = `${region.sido} ${region.area}`
    fetchCounts(region)
      .then((d) => alive && setHoldings({ key, count: typeof d.count === 'number' ? d.count : null }))
      .catch(() => alive && setHoldings({ key, count: null }))
    return () => {
      alive = false
    }
  }, [region, fetchCounts])

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

  const keyword = libraryKeyword(title)

  // 클릭 안에서 동기로 — 사이트 목록이 아직 없으면(아주 드묾) 받은 뒤 다시 누르게
  const go = (r: LibraryRegion, target: 'main' | 'edu' = 'main') => {
    if (!sites) {
      loadSites().catch(() => {})
      showToast('잠시 후 다시 눌러 주세요')
      return
    }
    const site = sites.LIBRARY_SITES.find((s) => s.sido === r.sido && s.area === r.area)
    const dest = target === 'edu' ? sites.EDU_OFFICE_SITES[r.sido] : site
    if (!dest) return
    const mode: LibraryOpenMode = openLibrarySearch(dest, keyword, showToast)
    track('library_find_click', {
      sido: r.sido,
      area: r.area,
      mode: mode === 'template' ? 'get' : mode,
      ...(target === 'edu' ? { target: 'edu_office' } : {}),
    })
  }

  const hasEdu = Boolean(region && sites?.LIBRARY_SITES.find((s) => s.sido === region.sido && s.area === region.area)?.hasEduOffice)

  const loadAreaCounts = useCallback(
    (sido: LibrarySido) =>
      fetchCounts({ sido, area: sido === '서울' ? '강남구' : '가평군' }).then((d) => d.areas ?? {}),
    [fetchCounts]
  )

  const value: Ctx = {
    region,
    count,
    hasEdu,
    find: () => (region ? go(region) : setSheet('find')),
    change: () => setSheet('change'),
    edu: () => region && go(region, 'edu'),
  }

  return (
    <LibraryFindContext.Provider value={value}>
      {children}

      {sheet && (
        <LibraryRegionSheet
          initialSido={null}
          loadCounts={loadAreaCounts}
          onToast={showToast}
          onClose={() => setSheet(null)}
          onPick={(r) => {
            saveLibraryRegion(r)
            track('library_region_select', { sido: r.sido, area: r.area })
            // 처음 찾기에서 고른 경우만 바로 이동(같은 클릭 안), '지역 변경'은 시트만 닫고 소장 줄 갱신
            if (sheet === 'find') go(r)
          }}
        />
      )}

      {toast && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-md rounded-xl bg-text/90 px-4 py-3 text-center text-sm text-white"
        >
          {toast}
        </div>
      )}
    </LibraryFindContext.Provider>
  )
}

// 오른쪽 칸 '책 정보 보기 ›' 다음 줄
export function LibraryFindLink() {
  const c = useContext(LibraryFindContext)
  if (!c) return null
  return (
    <button type="button" onClick={c.find} className="mt-1 block py-0.5 text-left text-xs font-semibold text-main">
      <span aria-hidden className="mr-0.5 inline-block">📚</span>
      <span className="underline underline-offset-2">도서관에서 찾기 ›</span>
    </button>
  )
}

// 소장 줄 + 교육청 링크 — 오른쪽 칸(360px에서 169px)에는 한 줄로 안 들어가 표지 줄 아래 카드 전체 폭에 둔다
export function LibraryFindHoldings() {
  const c = useContext(LibraryFindContext)
  if (!c?.region) return null
  const { region, count } = c
  return (
    <div className="mt-2 space-y-0.5 text-[11px] leading-snug text-text/55">
      <p className="whitespace-nowrap">
        {count && count > 0 ? `${region.area} 도서관 ${count}곳에 있어요` : region.area}
        {' · '}
        <button type="button" onClick={c.change} className="text-text/45 underline underline-offset-2">
          지역 변경
        </button>
      </p>
      {c.hasEdu && (
        <button type="button" onClick={c.edu} className="block whitespace-nowrap text-left underline underline-offset-2">
          교육청 도서관에서도 찾기 ›
        </button>
      )}
    </div>
  )
}
