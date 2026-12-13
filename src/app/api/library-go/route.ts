import { NextResponse } from 'next/server'
import { findLibrarySite } from '@/data/librarySites'

// GET /api/library-go?area=금천구&q=감정 호텔 — 아이폰 앱 전용 '사파리에서 POST 검색 보내기' (2026.12.13 운영자)
// 앱(Capacitor)은 바깥 주소를 사파리로 넘길 때 URL만 넘겨서, POST 지역(금천구·수원시)은 폼 본문이 빠져 결과가 안 나온다.
// 그래서 앱은 이 주소를 사파리로 열고, 사파리 안에서 자동 제출되는 숨은 폼이 도서관 검색을 POST로 보낸다
// (사파리에 저장된 도서관 로그인·비밀번호를 그대로 쓰게 — 앱 안 브라우저 창은 공유가 안 됨).
// - POST 지역이 아니면 그 지역 도서관 첫 화면으로, 모르는 지역이면 안내 문구만.
// - /api는 유니버설 링크 제외 경로(api/apple-app-site-association)라 사파리에서 앱으로 되돌아오지 않는다.
const MAX_KEYWORD = 100

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
}

function page(body: string, status = 200) {
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>도서관 검색으로 이동 중</title><style>body{margin:0;padding:48px 16px;font-family:-apple-system,sans-serif;background:#FBF6EC;color:#3A332B;text-align:center;font-size:15px;line-height:1.6}button{margin-top:16px;padding:10px 20px;border:0;border-radius:12px;background:#6B7F5E;color:#fff;font-size:15px}</style></head><body>${body}</body></html>`
  return new Response(html, { status, headers: HEADERS })
}

export function GET(req: Request) {
  const sp = new URL(req.url).searchParams
  const area = sp.get('area') ?? ''
  const q = (sp.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_KEYWORD)
  const site = findLibrarySite(area)
  if (!site) return page('<p>도서관 지역을 찾지 못했어요.<br>책육아정원으로 돌아가 다시 눌러 주세요.</p>', 404)

  const s = site.search
  if (!s || s.method !== 'POST' || !q) {
    return NextResponse.redirect(site.home, { status: 302, headers: { 'Cache-Control': 'no-store' } })
  }

  const fields: Record<string, string> = { ...(s.extraFields ?? {}), [s.keywordField]: q }
  const inputs = Object.entries(fields)
    .map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`)
    .join('')
  // action의 쿼리(금천 ?selfId=1097)는 주소에 그대로 둔다. 자바스크립트가 꺼져 있으면 버튼으로
  return page(
    `<p>${escapeHtml(site.name)}에서<br>‘${escapeHtml(q)}’을(를) 찾는 중이에요…</p>` +
      `<form id="f" method="post" action="${escapeHtml(s.action)}" accept-charset="UTF-8">${inputs}` +
      `<noscript><button type="submit">도서관 검색 결과 보기</button></noscript></form>` +
      `<script>document.getElementById('f').submit()</script>`
  )
}
