import type { SupabaseClient } from '@supabase/supabase-js'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { findOrCreateBook } from '@/lib/bookUpsert'
import {
  NEWS_BODY_MAX,
  NEWS_BOOKS_MAX,
  NEWS_CAPTION_MAX,
  NEWS_IMAGES_BUCKET,
  NEWS_PHOTOS_MAX,
  NEWS_NOTE_MAX,
  NEWS_PIN_MAX,
  NEWS_SOURCE_MAX,
  NEWS_TITLE_MAX,
  bodyToBlocks,
  introOf,
  photosOf,
  type NewsBlock,
  type NewsKind,
  type NewsPayload,
} from '@/lib/newsShared'

// 정원 소식 저장 공용 (2026.12.01, 서버 전용) — 글쓰기(POST /api/news)·수정(PATCH /api/news/[id])

// 운영자 확인 — 아니면 null
export async function operatorClient(): Promise<{ supabase: SupabaseClient; userId: string } | null> {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user || !(await getIsOperator(supabase, user.id))) return null
  return { supabase, userId: user.id }
}

const KINDS: NewsKind[] = ['notice', 'book', 'guide']
const str = (v: unknown) => (typeof v === 'string' ? v : '')

// 요청 값 검사·정리. 문제가 있으면 { error }
export function parseNewsPayload(raw: unknown): (NewsPayload & { keepPhotos: boolean }) | { error: string } {
  const r = (raw ?? {}) as Record<string, unknown>
  const kind = r.kind as NewsKind
  if (!KINDS.includes(kind)) return { error: '분류를 골라 주세요.' }
  if (kind === 'guide') return { error: '책육아 글은 아직 준비 중이에요.' }

  const body = str(r.body).replace(/\r\n/g, '\n').trim()
  if (body.length > NEWS_BODY_MAX) return { error: `본문은 ${NEWS_BODY_MAX}자까지 쓸 수 있어요.` }
  // 제목을 비우면 본문 첫 문장(40자 이내)으로 채운다 (WORK_ORDER 4장)
  const title = (str(r.title).trim() || introOf(body).slice(0, 40)).trim()
  if (!title) return { error: '제목이나 본문을 써 주세요.' }
  if (title.length > NEWS_TITLE_MAX) return { error: `제목은 ${NEWS_TITLE_MAX}자까지예요.` }

  const rawBooks = Array.isArray(r.books) ? r.books : []
  if (kind === 'notice' && rawBooks.length > 0) return { error: '공지에는 책을 넣지 않아요.' }
  if (kind === 'book' && rawBooks.length === 0) return { error: '책을 한 권 이상 넣어 주세요.' }
  if (rawBooks.length > NEWS_BOOKS_MAX) return { error: `책은 ${NEWS_BOOKS_MAX}권까지 넣을 수 있어요.` }
  const books: NewsPayload['books'] = []
  for (const b of rawBooks as Record<string, unknown>[]) {
    const note = str(b?.note).trim()
    if (note.length > NEWS_NOTE_MAX) return { error: `한 줄 소개는 ${NEWS_NOTE_MAX}자까지예요.` }
    const bookId = str(b?.bookId)
    const book = b?.book as NewsPayload['books'][number]['book']
    if (bookId) books.push({ bookId, note })
    else if (book && typeof book.title === 'string' && book.title.trim() && book.title.length <= 300)
      books.push({ book: { ...book, title: book.title.trim() }, note })
    else return { error: '책 정보가 올바르지 않아요.' }
  }

  // 사진 — 우리 news-images 버킷에 올린 파일 주소만 받는다(외부 이미지 주소 차단)
  // photos 칸이 아예 없으면(사진 기능 전 화면이 보낸 요청) null → 수정 API가 기존 사진을 그대로 둔다
  if (r.photos !== undefined && !Array.isArray(r.photos)) return { error: '사진 정보가 올바르지 않아요.' }
  const keepPhotos = r.photos === undefined
  const rawPhotos = Array.isArray(r.photos) ? r.photos : []
  if (rawPhotos.length > NEWS_PHOTOS_MAX) return { error: `사진은 ${NEWS_PHOTOS_MAX}장까지 넣을 수 있어요.` }
  const photos: NewsPayload['photos'] = []
  for (const ph of rawPhotos as Record<string, unknown>[]) {
    const url = str(ph?.url)
    if (!newsImagePath(url)) return { error: '사진 주소가 올바르지 않아요. 사진을 다시 올려 주세요.' }
    const caption = str(ph?.caption).trim()
    if (caption.length > NEWS_CAPTION_MAX) return { error: `사진 설명은 ${NEWS_CAPTION_MAX}자까지예요.` }
    if (!photos.some((x) => x.url === url)) photos.push({ url, caption })
  }

  const showSource = r.showSource === true
  const sourceText = str(r.sourceText).trim().slice(0, NEWS_SOURCE_MAX)

  return {
    kind,
    title,
    body,
    books,
    showSource: showSource && Boolean(sourceText),
    sourceText,
    isPinned: r.isPinned === true,
    showOnHome: r.showOnHome === true,
    photos,
    keepPhotos,
  }
}

// 사진 공개 주소 → 버킷 안 경로(posts/uuid.jpg). 우리 버킷 주소가 아니면 null
const IMAGE_URL_PREFIX = `${(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '')}/storage/v1/object/public/${NEWS_IMAGES_BUCKET}/`
export function newsImagePath(url: string): string | null {
  if (!url.startsWith(IMAGE_URL_PREFIX)) return null
  const path = url.slice(IMAGE_URL_PREFIX.length)
  return /^posts\/[0-9a-f-]{36}\.jpg$/i.test(path) ? path : null
}

// 글에서 빠진 사진 파일 지우기(수정·사진 삭제 후). 실패해도 글 저장은 그대로(파일만 남음)
export async function removeDroppedPhotos(supabase: SupabaseClient, before: NewsBlock[] | null, after: NewsPayload['photos']) {
  const keep = new Set(after.map((p) => p.url))
  const paths = photosOf(before)
    .filter((p) => !keep.has(p.url))
    .flatMap((p) => newsImagePath(p.url) ?? [])
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(NEWS_IMAGES_BUCKET).remove(paths)
  if (error) console.error('News photo remove error:', error)
}

// news_posts 행 값 — 홈 띠(show_on_home)는 글·책이 다 저장된 뒤 setHomeStrip으로 따로 켠다
export function postRow(p: NewsPayload) {
  return {
    kind: p.kind,
    title: p.title,
    intro: introOf(p.body) || null,
    body_raw: p.body || null,
    // 본문 문단 다음에 사진(운영자가 정한 순서)
    blocks: [...bodyToBlocks(p.body), ...p.photos.map((ph) => ({ type: 'img' as const, url: ph.url, ...(ph.caption ? { caption: ph.caption } : {}) }))],
    show_source: p.showSource,
    source_text: p.sourceText || null,
    is_pinned: p.isPinned,
    updated_at: new Date().toISOString(),
  }
}

// 고정 2개 상한 — 다른 보이는 글 중 고정된 글 수 확인
// ※ 동시에 두 사람이 고정하면 3개가 될 수 있으나 운영자가 1명이라 두지 않음(필요해지면 DB 함수로)
export async function checkPinLimit(supabase: SupabaseClient, exceptId?: string): Promise<string | null> {
  let q = supabase.from('news_posts').select('id', { count: 'exact', head: true }).eq('is_pinned', true).is('hidden_at', null)
  if (exceptId) q = q.neq('id', exceptId)
  const { count, error } = await q
  if (error) return '고정 글 확인에 실패했어요.'
  return (count ?? 0) >= NEWS_PIN_MAX ? `목록 고정은 ${NEWS_PIN_MAX}개까지예요. 다른 글의 고정을 먼저 풀어 주세요.` : null
}

// 홈 띠 켜기·끄기 — 켤 때는 다른 글의 띠를 먼저 끈다(DB 유일 인덱스: 보이는 글 중 한 개만).
// 글·책 저장이 끝난 뒤에 불러서, 저장이 실패하면 기존 띠가 그대로 남게 한다
export async function setHomeStrip(supabase: SupabaseClient, postId: string, on: boolean): Promise<string | null> {
  if (on) {
    const { error: clearError } = await supabase
      .from('news_posts')
      .update({ show_on_home: false })
      .eq('show_on_home', true)
      .neq('id', postId)
    if (clearError) return '홈 띠 정리에 실패했어요.'
  }
  const { error } = await supabase.from('news_posts').update({ show_on_home: on }).eq('id', postId)
  return error ? '홈 띠 설정에 실패했어요.' : null
}

type BookRow = { book_id: string; sort: number; note: string | null }

// 넣은 책 → books 행 id (글을 건드리기 전에 먼저 — 실패하면 아무것도 바꾸지 않는다). 같은 책이 두 번이면 처음 것만
export async function resolveBookRows(
  supabase: SupabaseClient,
  books: NewsPayload['books']
): Promise<BookRow[] | { error: string }> {
  const rows: BookRow[] = []
  for (const b of books) {
    let bookId = b.bookId
    if (!bookId && b.book) {
      const found = await findOrCreateBook(supabase, b.book)
      if ('error' in found) return { error: found.error }
      bookId = found.id
    }
    if (!bookId || rows.some((r) => r.book_id === bookId)) continue
    rows.push({ book_id: bookId, sort: rows.length, note: b.note || null })
  }
  return rows
}

// 글의 책 목록 전부 교체 — 새 목록 넣기에 실패하면 원래 목록을 되돌려 놓는다
export async function replacePostBooks(supabase: SupabaseClient, postId: string, rows: BookRow[]): Promise<string | null> {
  const { data: old } = await supabase.from('news_post_books').select('book_id, sort, note, big_cover').eq('post_id', postId)
  const { error: delError } = await supabase.from('news_post_books').delete().eq('post_id', postId)
  if (delError) return '책 목록 저장에 실패했어요.'
  if (rows.length === 0) return null
  const { error } = await supabase.from('news_post_books').insert(rows.map((r) => ({ ...r, post_id: postId })))
  if (!error) return null
  console.error('News books insert error:', error)
  const prev = ((old as (BookRow & { big_cover: boolean })[] | null) ?? []).map((r) => ({ ...r, post_id: postId }))
  if (prev.length) await supabase.from('news_post_books').insert(prev)
  return '책 목록 저장에 실패했어요.'
}
