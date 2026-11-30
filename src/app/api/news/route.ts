import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import {
  checkPinLimit,
  operatorClient,
  parseNewsPayload,
  postRow,
  replacePostBooks,
  resolveBookRows,
  setHomeStrip,
} from '@/lib/newsSave'

// 정원 소식 새 글 발행 (운영자 전용, 2026.12.01)
// 순서: 책 찾기 → 글 → 책 목록 → (홈 띠) — 앞 단계가 실패하면 뒤는 하지 않고, 기존 홈 띠도 그대로 둔다
export async function POST(request: Request) {
  const op = await operatorClient()
  if (!op) return NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 })
  const { supabase, userId } = op

  const parsed = parseNewsPayload(await request.json().catch(() => null))
  if ('error' in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 })

  if (parsed.isPinned) {
    const pinError = await checkPinLimit(supabase)
    if (pinError) return NextResponse.json({ error: pinError }, { status: 409 })
  }
  const bookRows = await resolveBookRows(supabase, parsed.books)
  if ('error' in bookRows) return NextResponse.json({ error: bookRows.error }, { status: 500 })

  const { data, error } = await supabase
    .from('news_posts')
    .insert({ ...postRow(parsed), created_by: userId })
    .select('id')
    .single()
  if (error || !data) {
    console.error('News insert error:', error)
    return NextResponse.json({ error: '글 저장에 실패했어요.' }, { status: 500 })
  }
  const postId = (data as { id: string }).id

  const booksError = await replacePostBooks(supabase, postId, bookRows)
  if (booksError) {
    // 책 없이 반쪽 글이 남지 않게 되돌림
    await supabase.from('news_posts').delete().eq('id', postId)
    return NextResponse.json({ error: booksError }, { status: 500 })
  }

  // 글은 발행됐으니 띠 설정이 실패해도 글은 남긴다(목록에서 수정으로 다시 켤 수 있음)
  const homeError = parsed.showOnHome ? await setHomeStrip(supabase, postId, true) : null

  revalidatePath('/admin/news')
  revalidatePath('/', 'layout') // 홈 띠·헤더 새 글 표시(다음 단계)
  return NextResponse.json({ id: postId, warning: homeError })
}
