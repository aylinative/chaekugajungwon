import { searchCatalog } from '@/lib/bookSearch'
import type { ExtractResult, NewsCatalogBook, StoreItem, StoreSite } from '@/lib/newsShared'

// 정원 소식 — 서점(알라딘·예스24) 페이지에서 책 찾기 (2026.12.01, 서버 전용)
// 운영자가 이벤트·상품 링크를 붙여넣으면 서버가 그 페이지를 한 번 열어 책 목록을 읽는다(보는 사람마다 열지 않음).
//   · 이벤트 페이지: 책 이름 + 서점 상품번호 목록 → 운영자가 고른 책만 상품 페이지의 ISBN으로 우리 책 검색에서 찾는다
//   · 상품 페이지: ISBN → 바로 그 책
// 실측(2026.11.27~12.01):
//   알라딘 이벤트 = <a href="...ItemId=123" class="bo" title="'책 이름' 상품정보보기"> (책 목록이 없는 이벤트도 있음)
//   예스24 이벤트 = <a href=".../goods/123">책 이름</a> (책이 아닌 상품도 섞임 — 운영자가 고름)
//   상품 페이지 = <meta ... isbn" content="9788901301129"> (알라딘 상품 페이지는 5초 안팎으로 느림)
// ⚠️ 서버가 임의 주소를 열지 않게 알라딘·예스24 주소만 받는다.

const FETCH_TIMEOUT_MS = 8000
const UA = 'Mozilla/5.0 (compatible; bookgardening-bot/1.0; +https://bookgardening.co.kr)'
const ITEMS_MAX = 200

export function siteOf(rawUrl: string): StoreSite | null {
  let u: URL
  try {
    u = new URL(rawUrl)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.toLowerCase()
  if (host === 'aladin.co.kr' || host.endsWith('.aladin.co.kr')) return 'aladin'
  if (host === 'yes24.com' || host.endsWith('.yes24.com')) return 'yes24'
  return null
}

export function productUrl(site: StoreSite, storeId: string): string {
  return site === 'aladin'
    ? `https://www.aladin.co.kr/shop/wproduct.aspx?ItemId=${storeId}`
    : `https://www.yes24.com/product/goods/${storeId}`
}

// 이동(리다이렉트)은 직접 따라가며 매번 알라딘·예스24 주소인지 확인한 뒤에만 연다(서버가 엉뚱한 곳에 접속하지 않게)
async function fetchPage(url: string): Promise<string> {
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS)
  let current = url
  for (let hop = 0; hop <= 5; hop++) {
    if (!siteOf(current)) throw new Error('서점 밖 주소로 이동했어요.')
    const res = await fetch(current, {
      headers: { 'User-Agent': UA, 'Accept-Language': 'ko-KR,ko;q=0.9' },
      redirect: 'manual',
      signal,
      cache: 'no-store',
    })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      current = new URL(location, current).href
      continue
    }
    if (!res.ok) throw new Error(`페이지를 열지 못했어요 (${res.status})`)
    return res.text()
  }
  throw new Error('페이지 이동이 너무 많아요.')
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function metaContent(html: string, prop: string): string {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, 'i')
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, 'i')
  return decodeEntities(html.match(re)?.[1] ?? html.match(re2)?.[1] ?? '')
}

function isbnOf(html: string): string | null {
  return html.match(/isbn["']\s+content=["'](97[89]\d{10})["']/i)?.[1] ?? null
}

// 페이지 제목에서 서점 이름 꼬리 떼기 — '… : 알라딘', '… - 예스24'
function cleanPageTitle(html: string): string {
  const raw = metaContent(html, 'og:title') || decodeEntities(html.match(/<title>([^<]*)/i)?.[1] ?? '')
  // 앞의 분류 꼬리표('[유아/어린이/…] ')도 뗀다 — 출처 문구가 짧게
  return raw
    .replace(/\s*[:\-|]\s*(알라딘|예스24|YES24)\s*$/i, '')
    .replace(/^\s*\[[^\]]*\]\s*/, '')
    .trim()
    .slice(0, 80)
}

function aladinItems(html: string): StoreItem[] {
  const re = /ItemId=(\d+)["'][^>]*class=["']bo["'][^>]*title=["']'([^"]*?)'\s*상품정보보기["']/g
  return collect(html, re)
}

function yes24Items(html: string): StoreItem[] {
  const re = /href=["'][^"']*\/goods\/(\d+)["'][^>]*>\s*([^<]{1,120}?)\s*</gi
  return collect(html, re)
}

function collect(html: string, re: RegExp): StoreItem[] {
  const seen = new Map<string, StoreItem>()
  for (const m of html.matchAll(re)) {
    const storeId = m[1]
    const title = decodeEntities(m[2])
    if (!storeId || storeId === '0' || !title || seen.has(storeId)) continue
    seen.set(storeId, { storeId, title })
    if (seen.size >= ITEMS_MAX) break
  }
  return [...seen.values()]
}

// ISBN으로 우리 책 검색 — 첫 결과
async function bookByIsbn(isbn: string): Promise<NewsCatalogBook | null> {
  const [first] = await searchCatalog(isbn)
  return first ?? null
}

export async function extractStorePage(rawUrl: string): Promise<ExtractResult> {
  const site = siteOf(rawUrl)
  if (!site) throw new Error('알라딘이나 예스24 주소만 넣을 수 있어요.')
  const html = await fetchPage(rawUrl)
  const pageTitle = cleanPageTitle(html)

  // 상품 페이지(ISBN이 있는 페이지) → 그 책 한 권
  const isbn = isbnOf(html)
  if (isbn) {
    return { site, pageTitle, kind: 'product', items: [], book: await bookByIsbn(isbn) }
  }
  const items = site === 'aladin' ? aladinItems(html) : yes24Items(html)
  return { site, pageTitle, kind: 'event', items, book: null }
}

// 이벤트 목록에서 고른 책 → 우리 책 검색의 책. 상품 페이지 ISBN이 우선, 못 읽으면 책 이름 검색 첫 결과
export async function resolveStoreItem(site: StoreSite, item: StoreItem): Promise<NewsCatalogBook | null> {
  try {
    const isbn = isbnOf(await fetchPage(productUrl(site, item.storeId)))
    if (isbn) {
      const book = await bookByIsbn(isbn)
      if (book) return book
    }
  } catch (e) {
    console.error('서점 상품 페이지 읽기 실패 → 책 이름으로 찾기:', e)
  }
  // 서점 표기 꾸밈 떼고 검색 — '[그래제본소] 호호책방의 크리스마스 선물', '『겨울 선물의 전설』'
  const plain = item.title.replace(/\[[^\]]*\]|[『』「」]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!plain) return null
  const [first] = await searchCatalog(plain)
  return first ?? null
}
