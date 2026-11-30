import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { checkPinLimit, operatorClient, setHomeStrip } from '@/lib/newsSave'

// 정원 소식 숨김·복구 (운영자 전용, 2026.12.01) — 기록 숨김과 같은 소프트 삭제(hidden_at)
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const op = await operatorClient()
  if (!op) return NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 })
  const { supabase } = op
  const hidden = (await request.json().catch(() => ({})))?.hidden !== false

  const { data: existing } = await supabase
    .from('news_posts')
    .select('id, is_pinned, show_on_home')
    .eq('id', id)
    .maybeSingle()
  if (!existing) return NextResponse.json({ error: '글을 찾지 못했어요.' }, { status: 404 })
  const post = existing as { is_pinned: boolean; show_on_home: boolean }

  const update: Record<string, unknown> = { hidden_at: hidden ? new Date().toISOString() : null }
  if (!hidden) {
    // 복구: 고정 상한을 넘으면 고정을 풀고, 홈 띠는 일단 끈 채로 복구한 뒤 다시 켠다(다른 글의 띠와 겹치지 않게)
    if (post.is_pinned && (await checkPinLimit(supabase, id))) update.is_pinned = false
    if (post.show_on_home) update.show_on_home = false
  }

  const { error } = await supabase.from('news_posts').update(update).eq('id', id)
  if (error) {
    console.error('News hide error:', error)
    return NextResponse.json({ error: '처리에 실패했어요.' }, { status: 500 })
  }
  const homeError = !hidden && post.show_on_home ? await setHomeStrip(supabase, id, true) : null

  revalidatePath('/admin/news')
  revalidatePath('/', 'layout')
  return NextResponse.json({ hidden, warning: homeError })
}
