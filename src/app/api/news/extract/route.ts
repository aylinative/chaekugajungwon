import { NextResponse } from 'next/server'
import { operatorClient } from '@/lib/newsSave'
import { extractStorePage } from '@/lib/newsSource'

// 정원 소식 글쓰기 — 서점 링크에서 책 찾기 (운영자 전용, 2026.12.01)
export async function POST(request: Request) {
  if (!(await operatorClient())) {
    return NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 })
  }
  const url = String((await request.json().catch(() => ({})))?.url ?? '').trim()
  if (!url) return NextResponse.json({ error: '링크를 넣어 주세요.' }, { status: 400 })
  try {
    return NextResponse.json(await extractStorePage(url))
  } catch (e) {
    const message = e instanceof Error ? e.message : '페이지를 읽지 못했어요.'
    return NextResponse.json({ error: message }, { status: 422 })
  }
}
