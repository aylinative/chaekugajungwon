import { NextResponse } from 'next/server'
import { operatorClient } from '@/lib/newsSave'
import { resolveStoreItem } from '@/lib/newsSource'
import type { StoreSite } from '@/lib/newsShared'

// 정원 소식 글쓰기 — 이벤트 목록에서 고른 책을 우리 책 검색의 책으로 찾기 (운영자 전용, 2026.12.01)
export async function POST(request: Request) {
  if (!(await operatorClient())) {
    return NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 })
  }
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const site = body.site as StoreSite
  const storeId = String(body.storeId ?? '')
  const title = String(body.title ?? '').trim().slice(0, 200)
  if ((site !== 'aladin' && site !== 'yes24') || !/^\d{1,15}$/.test(storeId) || !title) {
    return NextResponse.json({ error: '책 정보가 올바르지 않아요.' }, { status: 400 })
  }
  try {
    const book = await resolveStoreItem(site, { storeId, title })
    return NextResponse.json({ book })
  } catch (e) {
    console.error('정원 소식 책 찾기 실패:', e)
    return NextResponse.json({ error: '책을 찾지 못했어요.' }, { status: 500 })
  }
}
