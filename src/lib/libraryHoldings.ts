import { unstable_cache } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import type { LibrarySido } from '@/lib/libraryRegion'

// 소장 정보 (작업지시서 4절) — 도서관 정보나루(data4library.kr). 키 DATA4LIBRARY_KEY는 서버에서만.
// 1) 판본 묶기: srchBooks(제목) → 제목(부제·괄호·띄어쓰기 정리)과 첫 작가가 같은 ISBN만 같은 책(최대 5, 출판사는 조건 아님)
// 2) 판본마다 libSrchByBook(ISBN, 시·도) → libCode로 중복 제거 → 도서관 주소 목록
// 3) 지역별 수 = 주소의 시·군·구가 같은 도서관 수
// 캐시: Vercel 데이터 캐시 7일(unstable_cache, 2026.12.13 운영자 — 정보나루 하루 한도 500건(IP 미등록), 책 1권에 판본마다 2~6번 호출).
//   캐시에는 계산 결과 { 지역: 곳 수 }만 — 안쪽 fetch(정보나루·Supabase)는 모두 no-store라 원본 응답(약 100KB)은 저장되지 않는다.
//   DB에 저장하지 않음. 실패는 캐시하지 않음(throw).
// 제목·작가는 요청값을 믿지 않고 우리 books(book_key=ISBN)에서 읽는다 — 캐시 키가 ISBN·시도뿐이라 우회·오염 불가.
// 정보나루로 보내는 값은 ISBN·제목·지역 코드뿐(이용자 정보 없음).

const API = 'https://data4library.kr/api'
const REGION_CODE: Record<LibrarySido, string> = { 서울: '11', 경기: '31' }
const MAX_EDITIONS = 5
const PAGE_SIZE = 500

type Json = Record<string, unknown>

async function call(path: string, params: Record<string, string>): Promise<Json> {
  const key = process.env.DATA4LIBRARY_KEY
  if (!key) throw new Error('DATA4LIBRARY_KEY 없음')
  const qs = new URLSearchParams({ authKey: key, format: 'json', ...params })
  const res = await fetch(`${API}/${path}?${qs}`, { signal: AbortSignal.timeout(8000), cache: 'no-store' })
  if (!res.ok) throw new Error(`정보나루 ${path} ${res.status}`)
  const json = (await res.json()) as { response?: Json & { error?: string } }
  if (!json.response || json.response.error) throw new Error(`정보나루 ${path} 오류`)
  return json.response
}

// 제목 비교용: 부제(':' 뒤·' - ' 뒤)·괄호 빼고 공백·문장부호 제거
export function titleKey(title: string): string {
  return title
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split(/\s*:\s*|\s+-\s+/)[0]
    .replace(/[\s.,!?·'"‘’“”~…]/g, '')
    .toLowerCase()
}

// 작가 비교용: 첫 작가 이름만. 판본마다 '리디아 브란코비치 글·그림 ;장미란 옮김' / '리디아 브란코비치 (지은이)' / '글·그림: 백희나' 처럼 달라서
const ROLE = /^(글|그림|글그림|글·그림|그림·글|지음|지은이|저|著|글쓴이|그린이|옮김|옮긴이|역|번역|엮음|엮은이|편|편저|감수|씀|빛그림|사진|원작|기획)$/
export function authorKey(author: string | null | undefined): string {
  if (!author) return ''
  const first = author.split(/[;,|/]/)[0] ?? ''
  const noRolePrefix = first.includes(':') ? first.slice(first.indexOf(':') + 1) : first
  return noRolePrefix
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !ROLE.test(w.replace(/[.:]/g, '')))
    .join('')
    .toLowerCase()
}

async function editionIsbns(isbn: string, title: string, author: string): Promise<string[]> {
  const isbns = [isbn]
  const tKey = titleKey(title)
  const aKey = authorKey(author)
  if (!tKey || !aKey) return isbns // 작가를 모르면 다른 판본을 섞지 않는다
  const r = await call('srchBooks', { title: title.split(/\s*:\s*/)[0], pageSize: '50', pageNo: '1' })
  const docs = ((r.docs as { doc: Json }[] | undefined) ?? []).map((d) => d.doc)
  for (const d of docs) {
    const other = String(d.isbn13 ?? '')
    if (!/^\d{13}$/.test(other) || isbns.includes(other)) continue
    if (titleKey(String(d.bookname ?? '')) !== tKey) continue
    if (authorKey(String(d.authors ?? '')) !== aKey) continue
    isbns.push(other)
    if (isbns.length >= MAX_EDITIONS) break
  }
  return isbns
}

async function holdingAddresses(isbn: string, region: string): Promise<{ libCode: string; address: string }[]> {
  const out: { libCode: string; address: string }[] = []
  for (let page = 1; page <= 10; page++) {
    const r = await call('libSrchByBook', { isbn, region, pageNo: String(page), pageSize: String(PAGE_SIZE) })
    const libs = ((r.libs as { lib: Json }[] | undefined) ?? []).map((x) => x.lib)
    for (const l of libs) out.push({ libCode: String(l.libCode ?? ''), address: String(l.address ?? '') })
    const total = Number(r.numFound)
    if (libs.length === 0) break
    // 전체 건수를 알면 그만큼, 모르면 한 페이지가 꽉 찼을 때만 다음 페이지
    if (Number.isFinite(total) && total > 0 ? out.length >= total : libs.length < PAGE_SIZE) break
  }
  return out
}

// 시·도 안의 지역별 소장 도서관 수 { 금천구: 4, ... } — 판본을 합치고 같은 도서관은 한 번만
async function bookInfo(isbn: string): Promise<{ title: string; author: string }> {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  const { data, error } = await sb.from('books').select('title, author').eq('book_key', isbn).maybeSingle()
  if (error) throw error // 실패는 캐시하지 않음
  return { title: data?.title ?? '', author: data?.author ?? '' }
}

async function computeCounts(isbn: string, sido: LibrarySido): Promise<Record<string, number>> {
  const { title, author } = await bookInfo(isbn)
  // 우리 DB에 없는 ISBN은 정보나루를 부르지 않는다(책 페이지는 DB 책만 있음 — 아무 ISBN으로 하루 호출 한도를 쓰지 않게, 2026.12.13)
  if (!title) return {}
  const isbns = await editionIsbns(isbn, title, author)
  const lists = await Promise.all(isbns.map((i) => holdingAddresses(i, REGION_CODE[sido])))
  const byLib = new Map<string, string>()
  for (const list of lists) for (const l of list) if (l.libCode) byLib.set(l.libCode, l.address)
  const counts: Record<string, number> = {}
  for (const address of byLib.values()) {
    // '서울특별시 금천구 …' / '경기도 수원시 장안구 …' — 앞 세 단어 안의 시·군·구
    const words = address.trim().split(/\s+/).slice(0, 3)
    for (const w of words) {
      if (/[구시군]$/.test(w) && !/특별시|광역시|자치시/.test(w)) {
        counts[w] = (counts[w] ?? 0) + 1
        break
      }
    }
  }
  return counts
}

export const getLibraryCounts = unstable_cache(computeCounts, ['library-holdings-v3'], { revalidate: 604800 })
