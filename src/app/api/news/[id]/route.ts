import { NextResponse } from 'next/server'
import { photosOf, type NewsBlock } from '@/lib/newsShared'
import { revalidatePath } from 'next/cache'
import {
  checkPinLimit,
  operatorClient,
  parseNewsPayload,
  postRow,
  removeDroppedPhotos,
  replacePostBooks,
  resolveBookRows,
  setHomeStrip,
} from '@/lib/newsSave'

// 정원 소식 글 수정 (운영자 전용, 2026.12.01) — 책 목록은 통째로 교체
// 순서: 책 찾기 → 책 목록 교체(실패하면 원래 목록 복구) → 글 → 홈 띠. 책 단계가 실패하면 글은 그대로
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const op = await operatorClient()
  if (!op) return NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 })
  const { supabase } = op

  const parsed = parseNewsPayload(await request.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  const { data: existing } = await supabase
    .from('news_posts')
    .select('id, is_pinned, show_on_home, hidden_at, blocks')
    .eq('id', id)
    .maybeSingle()
  if (!existing) return NextResponse.json({ error: '글을 찾지 못했어요.' }, { status: 404 })
  const prev = existing as { is_pinned: boolean; show_on_home: boolean; hidden_at: string | null; blocks: NewsBlock[] | null }
  // 사진 칸 없이 온 요청(사진 기능 전 화면)이면 기존 사진을 그대로 둔다 — 실수로 전부 지워지지 않게
  if (parsed.keepPhotos) parsed.photos = photosOf(prev.blocks)

  // 숨긴 글은 고정해도 보이지 않으니 상한 확인은 보이는 글일 때만
  if (!prev.hidden_at && parsed.isPinned && !prev.is_pinned) {
    const pinError = await checkPinLimit(supabase, id)
    if (pinError) return NextResponse.json({ error: pinError }, { status: 409 })
  }

  const bookRows = await resolveBookRows(supabase, parsed.books)
  if ('error' in bookRows) return NextResponse.json({ error: bookRows.error }, { status: 500 })
  const booksError = await replacePostBooks(supabase, id, bookRows)
  if (booksError) return NextResponse.json({ error: booksError }, { status: 500 })

  const { error } = await supabase.from('news_posts').update(postRow(parsed)).eq('id', id)
  if (error) {
    console.error('News update error:', error)
    return NextResponse.json({ error: '글 저장에 실패했어요.' }, { status: 500 })
  }

  // 글에서 빠진 사진 파일 정리(글 저장이 끝난 뒤 — 실패해도 글은 그대로)
  await removeDroppedPhotos(supabase, prev.blocks, parsed.photos)

  // 홈 띠: 숨긴 글은 값만 바꾸고(유일 인덱스는 보이는 글만 셈), 보이는 글을 켜면 다른 글의 띠를 끈다
  let homeError: string | null = null
  if (parsed.showOnHome !== prev.show_on_home) {
    if (prev.hidden_at) {
      const { error: e } = await supabase.from('news_posts').update({ show_on_home: parsed.showOnHome }).eq('id', id)
      if (e) homeError = '홈 띠 설정에 실패했어요.'
    } else {
      homeError = await setHomeStrip(supabase, id, parsed.showOnHome)
    }
  }

  revalidatePath('/admin/news')
  revalidatePath('/', 'layout')
  return NextResponse.json({ id, warning: homeError })
}
