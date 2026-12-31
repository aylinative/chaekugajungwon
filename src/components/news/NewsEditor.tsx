'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import BookCover from '@/components/BookCover'
import NewsPhotoPicker from '@/components/news/NewsPhotoPicker'
import {
  NEWS_BODY_MAX,
  NEWS_KIND_LABEL,
  NEWS_NOTE_MAX,
  NEWS_TITLE_MAX,
  STORE_SITE_LABEL,
  type ExtractResult,
  type NewsBookPayload,
  type NewsCatalogBook,
  type NewsKind,
  type NewsPayload,
  type NewsPhoto,
  type StoreSite,
} from '@/lib/newsShared'

// 정원 소식 글쓰기·수정 (운영자 전용, 2026.12.01) — 시안 docs/news-board + 운영자 확정
//   책 소식: 서점 링크(이벤트·상품)에서 책 찾기 → 넣을 책 체크 → 그 자리에서 저자·출판사 + 한 줄 소개(40자)
//            링크 없는 신간은 책 이름으로 검색해 넣기. 이벤트 링크 자체는 글에 보이지 않고 출처(체크 시)만.
//   공지: 제목 + 내용. 책육아(2027.01.01 열림): 내용 + 사진 + 책(선택) — 붙여넣기 자동 정리는 아직 없음.

export interface EditorInitial {
  id: string
  kind: NewsKind
  title: string
  body: string
  showSource: boolean
  sourceText: string
  isPinned: boolean
  showOnHome: boolean
  books: { bookId: string; title: string; author: string; publisher: string; cover: string; note: string }[]
  photos: NewsPhoto[]
}

type ResolveState = 'loading' | 'ok' | 'fail'

interface PageItem {
  storeId: string
  title: string
  state?: ResolveState
  book?: NewsCatalogBook | null
}

interface StorePage {
  url: string
  site: StoreSite
  pageTitle: string
  items: PageItem[]
}

// 넣은 책 한 권 — 고른 순서대로 글에 나온다
interface Picked {
  key: string // p:site:storeId(이벤트 목록) / m:book_key(검색·상품 링크) / b:bookId(수정 화면에서 불러온 책)
  bookId?: string
  book?: NewsCatalogBook
  display: { title: string; author: string; publisher: string; cover: string }
  pageUrl?: string // 이벤트 목록에서 고른 책이면 그 페이지 (출처 표기)
  failed?: boolean // 책 검색에서 못 찾음 — 발행 때 빠진다
}

const bookKeyOf = (b: NewsCatalogBook) => b.isbn13 || b.link || b.title
const displayOf = (b: NewsCatalogBook) => ({ title: b.title, author: b.author, publisher: b.publisher, cover: b.cover })
const PAGE_LIST_PREVIEW = 20 // 이벤트 책 목록은 처음 20권만, 나머지는 '더 보기'

export default function NewsEditor({ initial }: { initial?: EditorInitial }) {
  const router = useRouter()
  const editing = Boolean(initial)
  const [kind, setKind] = useState<NewsKind>(initial?.kind ?? 'book')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [body, setBody] = useState(initial?.body ?? '')
  const [showSource, setShowSource] = useState(initial?.showSource ?? false)
  const [isPinned, setIsPinned] = useState(initial?.isPinned ?? false)
  const [showOnHome, setShowOnHome] = useState(initial?.showOnHome ?? !editing)

  const [picked, setPicked] = useState<Picked[]>(
    () =>
      initial?.books.map((b) => ({
        key: `b:${b.bookId}`,
        bookId: b.bookId,
        display: { title: b.title, author: b.author, publisher: b.publisher, cover: b.cover },
      })) ?? []
  )
  const [notes, setNotes] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial?.books.map((b) => [`b:${b.bookId}`, b.note]) ?? [])
  )

  const [linkInput, setLinkInput] = useState('')
  const [pages, setPages] = useState<StorePage[]>([])
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [extracting, setExtracting] = useState(false)
  const [linkMessage, setLinkMessage] = useState('')

  const [query, setQuery] = useState('')
  const [results, setResults] = useState<NewsCatalogBook[]>([])
  const [searching, setSearching] = useState(false)
  // 책 이름 검색 칸 — 넣은 책이 없으면 늘 보이고, 있으면 '+ 책 추가'를 눌렀을 때만(2026.12.10 운영자 — 여러 권 넣을 수 있는 게 안 보였음)
  const [adding, setAdding] = useState(false)

  // 사진(2026.12.15) — 본문 아래에 순서대로. 올리는 동안은 발행을 막는다
  const [photos, setPhotos] = useState<NewsPhoto[]>(initial?.photos ?? [])
  const [photoBusy, setPhotoBusy] = useState(false)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const pickedKeys = useMemo(() => new Set(picked.map((p) => p.key)), [picked])

  const initialSource = initial?.sourceText ?? ''
  // 출처 문구 — 이번에 고른 이벤트 페이지들 + (수정 화면) 원래 책이 남아 있으면 저장돼 있던 출처
  const sourceText = useMemo(() => {
    const parts: string[] = []
    if (initialSource && picked.some((p) => p.key.startsWith('b:'))) parts.push(initialSource)
    for (const pg of pages) {
      if (!picked.some((p) => p.pageUrl === pg.url)) continue
      const label = `${STORE_SITE_LABEL[pg.site]}${pg.pageTitle ? ` 「${pg.pageTitle}」` : ''}`
      if (!parts.some((s) => s.includes(label))) parts.push(label)
    }
    return parts.join(', ')
  }, [pages, picked, initialSource])

  // ---------- 서점 링크에서 책 찾기 ----------
  const extract = async () => {
    const url = linkInput.trim()
    if (!url || extracting) return
    if (pages.some((p) => p.url === url)) {
      setLinkMessage('이미 찾은 링크예요.')
      return
    }
    setExtracting(true)
    setLinkMessage('')
    try {
      const res = await fetch('/api/news/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const data = (await res.json()) as ExtractResult & { error?: string }
      if (!res.ok) throw new Error(data.error || '페이지를 읽지 못했어요.')
      if (data.kind === 'product') {
        if (!data.book) throw new Error('이 책을 책 검색에서 찾지 못했어요. 책 이름으로 검색해 주세요.')
        addBook(data.book)
        setLinkMessage(`「${data.book.title}」을(를) 넣었어요.`)
      } else if (data.items.length === 0) {
        setLinkMessage('이 페이지에서 책 목록을 찾지 못했어요. 아래에서 책 이름으로 검색해 넣어 주세요.')
        setAdding(true) // 넣은 책이 있어도 검색 칸을 연다(안내와 화면이 맞게)
        if (data.pageTitle) setQuery(data.pageTitle.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim())
      } else {
        setPages((ps) => [...ps, { url, site: data.site, pageTitle: data.pageTitle, items: data.items }])
        setShowSource(true) // 서점 큐레이션을 가져오면 출처 표기를 켜 둔다(끌 수 있음)
      }
      setLinkInput('')
    } catch (e) {
      setLinkMessage(e instanceof Error ? e.message : '페이지를 읽지 못했어요.')
    } finally {
      setExtracting(false)
    }
  }

  const updateItem = (url: string, storeId: string, patch: Partial<PageItem>) =>
    setPages((ps) =>
      ps.map((pg) =>
        pg.url !== url ? pg : { ...pg, items: pg.items.map((it) => (it.storeId === storeId ? { ...it, ...patch } : it)) }
      )
    )

  const togglePageItem = async (pg: StorePage, it: PageItem, on: boolean) => {
    const key = `p:${pg.site}:${it.storeId}`
    if (!on) {
      setPicked((ps) => ps.filter((p) => p.key !== key))
      return
    }
    if (it.state === 'ok' && it.book) {
      setPicked((ps) => [...ps, { key, book: it.book!, display: displayOf(it.book!), pageUrl: pg.url }])
      return
    }
    // 처음 고르면 서버가 상품 페이지 ISBN으로 우리 책 검색에서 찾는다
    setPicked((ps) => [...ps, { key, display: { title: it.title, author: '', publisher: '', cover: '' }, pageUrl: pg.url }])
    updateItem(pg.url, it.storeId, { state: 'loading' })
    try {
      const res = await fetch('/api/news/resolve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site: pg.site, storeId: it.storeId, title: it.title }),
      })
      const data = (await res.json()) as { book?: NewsCatalogBook | null; error?: string }
      if (!res.ok || !data.book) throw new Error()
      const book = data.book
      updateItem(pg.url, it.storeId, { state: 'ok', book })
      setPicked((ps) => ps.map((p) => (p.key === key ? { ...p, book, display: displayOf(book) } : p)))
    } catch {
      updateItem(pg.url, it.storeId, { state: 'fail', book: null })
      setPicked((ps) => ps.map((p) => (p.key === key ? { ...p, failed: true } : p))) // 발행 때 빠진다
    }
  }

  // ---------- 책 이름으로 넣기 ----------
  useEffect(() => {
    const keyword = query.replace(/\s+/g, ' ').trim()
    if (!keyword) return
    // 검색어가 바뀌면 앞선 요청은 취소 — 늦게 온 옛 결과가 지금 결과를 덮지 않게
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/books/search?query=${encodeURIComponent(keyword)}`, { signal: controller.signal })
        const data = await res.json()
        setResults(res.ok ? (data.items ?? []).slice(0, 10) : [])
      } catch {
        if (!controller.signal.aborted) setResults([])
      } finally {
        if (!controller.signal.aborted) setSearching(false)
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
      setSearching(false) // 취소한 검색의 '검색 중…'이 남지 않게
    }
  }, [query])

  function addBook(book: NewsCatalogBook) {
    const key = `m:${bookKeyOf(book)}`
    setPicked((ps) => (ps.some((p) => p.key === key) ? ps : [...ps, { key, book, display: displayOf(book) }]))
    // 넣었으면 검색 칸을 닫고 '+ 책 추가'로 — 다음 책을 바로 넣을 수 있게
    setQuery('')
    setResults([])
    setAdding(false)
  }
  const removePicked = (key: string) => setPicked((ps) => ps.filter((p) => p.key !== key))

  // ---------- 발행 ----------
  const pendingResolve = picked.some((p) => !p.bookId && !p.book && !p.failed)
  const submit = async () => {
    if (saving) return
    setError('')
    const books: NewsBookPayload[] =
      kind !== 'notice'
        ? picked
            .filter((p) => p.bookId || p.book)
            .map((p) => (p.bookId ? { bookId: p.bookId, note: notes[p.key] ?? '' } : { book: p.book!, note: notes[p.key] ?? '' }))
        : []
    const payload: NewsPayload = {
      kind,
      title,
      body,
      books,
      showSource: kind !== 'notice' && showSource,
      sourceText: kind !== 'notice' ? sourceText : '',
      isPinned,
      showOnHome,
      photos,
    }
    setSaving(true)
    try {
      const res = await fetch(editing ? `/api/news/${initial!.id}` : '/api/news', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || '저장에 실패했어요.')
      router.push('/admin/news')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장에 실패했어요.')
      setSaving(false)
    }
  }

  // 넣은 책 줄 아래: 저자·출판사 + 한 줄 소개
  const noteRow = (p: Picked, state?: ResolveState) => (
    <div className="mt-1.5 space-y-1.5 pl-[30px]">
      {state === 'loading' ? (
        <p className="text-xs text-text/45">책 정보를 찾는 중…</p>
      ) : state === 'fail' ? (
        <p className="text-xs text-red-500">책을 찾지 못했어요. 체크를 풀고 아래에서 책 이름으로 검색해 넣어 주세요.</p>
      ) : (
        <>
          <p className="truncate text-xs text-text/55">
            {[p.display.author, p.display.publisher].filter(Boolean).join(' · ')}
          </p>
          <div className="flex items-center gap-2">
            <input
              value={notes[p.key] ?? ''}
              onChange={(e) => setNotes((n) => ({ ...n, [p.key]: e.target.value.slice(0, NEWS_NOTE_MAX) }))}
              maxLength={NEWS_NOTE_MAX}
              placeholder="한 줄 소개 (선택)"
              aria-label={`${p.display.title} 한 줄 소개`}
              className="min-w-0 flex-1 rounded-lg border border-black/10 bg-surface px-2.5 py-2 text-sm outline-none focus:border-main"
            />
            <span className="shrink-0 text-[11px] tabular-nums text-text/40">
              {(notes[p.key] ?? '').length}/{NEWS_NOTE_MAX}
            </span>
          </div>
        </>
      )}
    </div>
  )

  const otherPicked = picked.filter((p) => !p.pageUrl)

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-black/5 bg-bg/90 px-4 pb-3 pt-safe-3 backdrop-blur">
        <Link href="/admin/news" className="text-sm text-main">
          ‹ 소식 관리
        </Link>
        <span className="text-base font-semibold text-text">{editing ? '소식 수정' : '새 소식 쓰기'}</span>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-5 px-4 pb-32 pt-4">
        {/* 분류 */}
        <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="분류">
          {(['notice', 'book', 'guide'] as NewsKind[]).map((k) => (
            <button
              key={k}
              type="button"
              disabled={editing && k !== kind}
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={`min-h-11 rounded-xl border text-sm ${
                kind === k ? 'border-main font-semibold text-main' : 'border-black/10 bg-surface text-text/60'
              } disabled:opacity-40`}
            >
              {NEWS_KIND_LABEL[k]}
            </button>
          ))}
        </div>

        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-text">제목</span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value.slice(0, NEWS_TITLE_MAX))}
            placeholder={kind === 'book' ? '예: 이번 주 겨울 신간' : '예: 12월 책 검색이 바뀌었어요'}
            className="w-full rounded-xl border border-black/10 bg-surface px-3 py-2.5 text-sm outline-none focus:border-main"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-sm font-semibold text-text">{kind === 'book' ? '소개 글' : '내용'}</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, NEWS_BODY_MAX))}
            rows={kind === 'book' ? 3 : 8}
            placeholder={kind === 'book' ? '예: 겨울 그림책들이 하나둘 나오고 있어서 소식 알려드려요.' : ''}
            className="w-full resize-y rounded-xl border border-black/10 bg-surface px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-main"
          />
        </label>

        {/* 사진 — 공지·책 소식 모두. 글에서는 본문 바로 아래 */}
        <NewsPhotoPicker photos={photos} onChange={setPhotos} onBusyChange={setPhotoBusy} />

        {kind !== 'notice' && (
          <section className="space-y-3 rounded-2xl border border-dashed border-black/15 bg-surface p-3">
            <h2 className="text-sm font-semibold text-text">
              책 넣기{kind === 'guide' && <span className="font-normal text-text/45"> (선택)</span>}
            </h2>

            {/* 서점 링크 */}
            <div className="flex gap-1.5">
              <input
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && extract()}
                inputMode="url"
                placeholder="알라딘·예스24 이벤트나 책 링크"
                aria-label="서점 링크"
                className="min-w-0 flex-1 rounded-lg border border-black/10 bg-bg px-2.5 py-2 text-sm outline-none focus:border-main"
              />
              <button
                type="button"
                onClick={extract}
                disabled={!linkInput.trim() || extracting}
                className="shrink-0 rounded-lg border border-main/40 px-3 text-sm font-medium text-main disabled:opacity-40"
              >
                {extracting ? '찾는 중…' : '책 찾기'}
              </button>
            </div>
            {linkMessage && <p className="text-xs text-text/60">{linkMessage}</p>}

            {/* 찾은 이벤트 페이지별 책 목록 — 체크하면 바로 아래 저자·출판사·한 줄 소개 */}
            {pages.map((pg) => {
              const all = expanded[pg.url]
              const shown = all ? pg.items : pg.items.slice(0, PAGE_LIST_PREVIEW)
              return (
                <div key={pg.url} className="space-y-1">
                  <p className="text-xs text-text/55">
                    {STORE_SITE_LABEL[pg.site]} · {pg.pageTitle || '이벤트'} · 책 {pg.items.length}권
                  </p>
                  <ul className="divide-y divide-black/5">
                    {shown.map((it) => {
                      const key = `p:${pg.site}:${it.storeId}`
                      const p = picked.find((x) => x.key === key)
                      return (
                        <li key={it.storeId} className={`py-2 ${p ? 'rounded-lg bg-surface-muted px-2' : 'px-2'}`}>
                          <label className="flex cursor-pointer items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={Boolean(p)}
                              onChange={(e) => togglePageItem(pg, it, e.target.checked)}
                              className="h-[18px] w-[18px] shrink-0 accent-[var(--main)]"
                            />
                            {p && it.book && (
                              <BookCover src={it.book.cover} title={it.book.title} size="sm" className="h-10 w-7 shrink-0 rounded-sm" />
                            )}
                            <span className="min-w-0 flex-1 text-sm text-text">
                              {it.title}
                              {p && it.book && it.book.title !== it.title && (
                                <span className="block text-[11px] text-text/45">책 검색: {it.book.title}</span>
                              )}
                            </span>
                          </label>
                          {p && noteRow(p, it.state)}
                        </li>
                      )
                    })}
                  </ul>
                  {pg.items.length > PAGE_LIST_PREVIEW && (
                    <button
                      type="button"
                      onClick={() => setExpanded((x) => ({ ...x, [pg.url]: !all }))}
                      className="w-full py-1.5 text-xs text-text/50"
                    >
                      {all ? '접기' : `${pg.items.length - PAGE_LIST_PREVIEW}권 더 보기`}
                    </button>
                  )}
                </div>
              )
            })}

            {/* 책 이름으로 넣은 책(검색·상품 링크·수정 화면의 기존 책) — 넣은 순서대로 글에 나옴, 줄마다 [삭제] */}
            {otherPicked.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-text/55">넣은 책 {otherPicked.length}권 · 넣은 순서대로 글에 나와요</p>
                <ul className="space-y-1.5">
                  {otherPicked.map((p) => (
                    <li key={p.key} className="rounded-lg bg-surface-muted px-2 py-2">
                      <div className="flex items-center gap-2.5">
                        <BookCover src={p.display.cover} title={p.display.title} size="sm" className="h-10 w-7 shrink-0 rounded-sm" />
                        <span className="min-w-0 flex-1 text-sm text-text">{p.display.title}</span>
                        <button
                          type="button"
                          onClick={() => removePicked(p.key)}
                          aria-label={`${p.display.title} 삭제`}
                          className="shrink-0 rounded-full border border-black/10 bg-surface px-3 py-1.5 text-xs text-text/60"
                        >
                          삭제
                        </button>
                      </div>
                      {noteRow(p)}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* 책 추가 — 넣은 책이 있으면 버튼을 눌러 검색 칸 열기 */}
            {picked.length > 0 && !adding && (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="w-full rounded-lg border border-main/40 py-2.5 text-sm font-medium text-main"
              >
                + 책 추가
              </button>
            )}

            {/* 책 이름 검색 */}
            {(picked.length === 0 || adding) && (
            <div className="space-y-1.5">
              <div className="relative">
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    if (!e.target.value.trim()) setResults([])
                  }}
                  placeholder="책 이름으로 넣기 (신간 소개)"
                  aria-label="책 이름 검색"
                  autoComplete="off"
                  autoFocus={adding}
                  className="w-full rounded-lg border border-black/10 bg-bg px-2.5 py-2 pr-16 text-sm outline-none focus:border-main"
                />
                {searching && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-text/40">검색 중…</span>}
              </div>
              {query.trim() && results.length > 0 && (
                <ul className="max-h-72 divide-y divide-black/5 overflow-y-auto rounded-lg border border-black/5 bg-bg">
                  {results.map((b) => {
                    const inKey = `m:${bookKeyOf(b)}`
                    const added = pickedKeys.has(inKey)
                    return (
                      <li key={inKey} className="flex items-center gap-2.5 px-2 py-2">
                        <BookCover src={b.cover} title={b.title} size="sm" className="h-12 w-9 shrink-0 rounded-sm" />
                        <div className="min-w-0 flex-1">
                          <p className="line-clamp-2 text-sm text-text">{b.title}</p>
                          <p className="truncate text-xs text-text/45">{[b.author, b.publisher].filter(Boolean).join(' · ')}</p>
                        </div>
                        <button
                          type="button"
                          disabled={added}
                          onClick={() => addBook(b)}
                          className="shrink-0 rounded-full border border-main/40 px-3 py-1.5 text-xs font-medium text-main disabled:border-transparent disabled:bg-main/10"
                        >
                          {added ? '추가됨 ✓' : '추가'}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
              {adding && (
                <button
                  type="button"
                  onClick={() => {
                    setAdding(false)
                    setQuery('')
                    setResults([])
                  }}
                  className="w-full py-1.5 text-xs text-text/50"
                >
                  추가 취소
                </button>
              )}
            </div>
            )}
          </section>
        )}

        {/* 노출 설정 */}
        <div className="space-y-2.5 px-1">
          {kind !== 'notice' && (
            <label className="flex items-center gap-2.5 text-sm text-text">
              <input
                type="checkbox"
                checked={showSource}
                onChange={(e) => setShowSource(e.target.checked)}
                className="h-[18px] w-[18px] accent-[var(--main)]"
              />
              출처 표기
            </label>
          )}
          <label className="flex items-center gap-2.5 text-sm text-text">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
              className="h-[18px] w-[18px] accent-[var(--main)]"
            />
            목록 맨 위에 고정
          </label>
          <label className="flex items-center gap-2.5 text-sm text-text">
            <input
              type="checkbox"
              checked={showOnHome}
              onChange={(e) => setShowOnHome(e.target.checked)}
              className="h-[18px] w-[18px] accent-[var(--main)]"
            />
            홈 상단 띠에 올리기
          </label>
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-black/5 bg-bg px-4 pb-safe pt-3">
        <div className="mx-auto max-w-md pb-3">
          {error && <p className="mb-2 text-sm text-red-500">{error}</p>}
          <button
            type="button"
            onClick={submit}
            disabled={saving || pendingResolve || photoBusy}
            className="min-h-12 w-full rounded-xl bg-main text-base font-semibold text-white disabled:opacity-50"
          >
            {saving
              ? '저장 중…'
              : photoBusy
                ? '사진 올리는 중…'
                : pendingResolve
                  ? '책 정보를 찾는 중…'
                  : editing
                    ? '수정 저장'
                    : '발행하기'}
          </button>
        </div>
      </div>
    </div>
  )
}
