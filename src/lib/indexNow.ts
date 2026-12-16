import { after } from 'next/server'
import { createClient } from '@supabase/supabase-js'

// IndexNow — 새 기록·수정·숨김이 생기면 검색엔진에 '이 주소가 바뀌었다'고 바로 알림 (2026.12.16 운영자, SEO 1번 묶음)
// 빙(ChatGPT 검색·Copilot)·네이버·얀덱스 등이 받는다. 사이트맵을 다시 읽을 때까지 기다리지 않아도 된다.
// 키 파일: public/<KEY>.txt (내용 = 키). 키를 바꾸면 파일도 같이 바꿀 것.
// 실서비스 배포(VERCEL_ENV=production)에서만 보냄 — 프리뷰·로컬에서 검색엔진에 엉뚱한 주소를 보내지 않게.
const KEY = 'eb3f5b30e6154aa235e33ca6c8d698ca'
const HOST = 'bookgardening.co.kr'
// api.indexnow.org는 참여 검색엔진끼리 공유되지만, 네이버는 자기 주소로도 따로 보냄(공유가 늦을 때 대비)
const ENDPOINTS = ['https://api.indexnow.org/indexnow', 'https://searchadvisor.naver.com/indexnow']

// 응답을 기다리지 않음(after) — 기록 저장 응답이 느려지지 않게. 실패해도 무시(사이트맵이 백업)
export function pingIndexNow(paths: string[]): void {
  if (process.env.VERCEL_ENV !== 'production' || paths.length === 0) return
  after(() => sendPing(paths))
}

async function sendPing(paths: string[]): Promise<void> {
  const urlList = [...new Set(paths)].map((p) => `https://${HOST}${p}`)
  const body = JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList })
  {
    await Promise.all(
      ENDPOINTS.map((url) =>
        fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
          body,
          signal: AbortSignal.timeout(5000),
        })
          .then((res) => {
            // 200·202 = 받음. 그 밖(403 키 불일치·422 주소 오류·429 너무 잦음)은 로그로 남김
            if (!res.ok) console.error('IndexNow ping rejected:', url, res.status)
          })
          .catch((e) => console.error('IndexNow ping failed:', url, e)),
      ),
    )
  }
}

// 기록 수정·숨김·복구 — 기록 주소와 그 책 페이지(기록 목록·설명이 바뀜)를 함께 알림.
// 책 주소 조회도 응답 뒤(after)에 — 저장 응답이 느려지지 않게. 조회 실패면 기록 주소만.
export function pingPostAndBook(postId: string): void {
  if (process.env.VERCEL_ENV !== 'production') return
  after(async () => {
    let paths = [postPath(postId)]
    try {
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      if (url && key) {
        const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
        const { data } = await supabase.from('posts').select('books ( book_key )').eq('id', postId).maybeSingle()
        const bookKey = (data as { books: { book_key: string | null } | null } | null)?.books?.book_key
        if (bookKey) paths = [...paths, bookPath(bookKey)]
      }
    } catch (e) {
      console.error('IndexNow book lookup failed:', e)
    }
    await sendPing(paths)
  })
}

export const bookPath = (bookKey: string) => `/book/${encodeURIComponent(bookKey)}`
export const postPath = (postId: string) => `/posts/${postId}`
