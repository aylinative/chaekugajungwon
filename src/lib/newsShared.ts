// 정원 소식 — 서버·브라우저 공용 타입과 상수 (2026.12.01)
// ⚠️ 서버 전용 모듈(supabase-server·bookSearch 등)을 import하지 말 것 — 글쓰기 화면(브라우저)이 쓴다.

export type NewsKind = 'notice' | 'book' | 'guide'

export const NEWS_KIND_LABEL: Record<NewsKind, string> = {
  notice: '공지',
  book: '책 소식',
  guide: '책육아',
}

export const NEWS_TITLE_MAX = 100
export const NEWS_BODY_MAX = 5000
export const NEWS_NOTE_MAX = 40 // 책 한 줄 소개 — 휴대폰 폭에서 2줄 안에 다 보이는 길이(운영자 확정 2026.12.01)
export const NEWS_SOURCE_MAX = 200
export const NEWS_PIN_MAX = 2 // 목록 맨 위 고정은 2개까지
export const NEWS_BOOKS_MAX = 30 // 글 하나에 넣는 책 상한(화면이 너무 길어지지 않게)
export const NEWS_PHOTOS_MAX = 10 // 글 하나에 넣는 사진 상한 (작업지시서 4-1)
export const NEWS_CAPTION_MAX = 60 // 사진 설명 — 사진 아래 작은 글씨 + 대체 텍스트
export const NEWS_IMAGES_BUCKET = 'news-images' // 운영자가 직접 올린 사진만 저장(외부 이미지는 복사하지 않음)

export interface NewsPhoto {
  url: string
  caption: string
}

// 책 카드에 쓰는 책 정보 — /api/books/search의 items[]와 같은 모양(CatalogBookInput 호환)
export interface NewsCatalogBook {
  title: string
  author: string
  publisher: string
  pubDate: string
  cover: string
  link: string
  isbn13: string
  isOutOfPrint: boolean
  description?: string
  isBoardBook?: boolean
}

// 서점 페이지에서 찾은 책 한 줄 (이벤트 페이지 목록)
export interface StoreItem {
  storeId: string // 알라딘 ItemId / 예스24 상품번호
  title: string
}

export type StoreSite = 'aladin' | 'yes24'

export const STORE_SITE_LABEL: Record<StoreSite, string> = { aladin: '알라딘', yes24: '예스24' }

// /api/news/extract 응답
export interface ExtractResult {
  site: StoreSite
  pageTitle: string // 이벤트 이름 (출처 표기용)
  kind: 'event' | 'product'
  items: StoreItem[] // 이벤트 페이지의 책 목록 (상품 페이지면 빈 배열)
  book: NewsCatalogBook | null // 상품 페이지면 그 책
}

// 저장 API(POST /api/news, PATCH /api/news/[id])가 받는 책 한 권
export interface NewsBookPayload {
  bookId?: string // 이미 DB에 있는 책(수정 화면에서 불러온 책)
  book?: NewsCatalogBook // 새로 고른 책 — 서버가 books에서 찾거나 만든다
  note: string
}

export interface NewsPayload {
  kind: NewsKind
  title: string
  body: string // 소개 글·공지 본문 (원문 그대로)
  books: NewsBookPayload[]
  showSource: boolean
  sourceText: string
  isPinned: boolean
  showOnHome: boolean
  photos: NewsPhoto[] // 본문 아래에 순서대로
}

// 본문 → 문단 블록 (빈 줄로 문단 구분). 책육아 글의 자동 정리는 다음 단계에서 이 위에 더한다
export type NewsBlock = { type: 'p'; text: string } | { type: 'img'; url: string; caption?: string }

export function bodyToBlocks(body: string): { type: 'p'; text: string }[] {
  return body
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((text) => ({ type: 'p' as const, text }))
}

// 목록에 보일 첫 문장 — 본문 첫 줄에서 첫 문장(마침표·물음표·느낌표까지), 최대 120자
export function introOf(body: string): string {
  const firstLine = body.replace(/\r\n/g, '\n').split('\n').map((l) => l.trim()).find(Boolean) ?? ''
  const m = firstLine.match(/^.*?[.?!。](?=\s|$)/)
  return (m ? m[0] : firstLine).slice(0, 120)
}

// 글의 사진 블록 → 사진 목록 (수정 화면·목록 썸네일)
export function photosOf(blocks: NewsBlock[] | null | undefined): NewsPhoto[] {
  return (blocks ?? []).flatMap((b) => (b.type === 'img' && b.url ? [{ url: b.url, caption: b.caption ?? '' }] : []))
}
