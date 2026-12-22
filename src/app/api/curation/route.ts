import { NextResponse } from 'next/server'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { fillMissingBookInfo, findOrCreateBook, type CatalogBookInput } from '@/lib/bookUpsert'
import { resolveTagPicks } from '@/lib/topicSave'
import { RECOMMEND_GROUPS } from '@/lib/groups'
import { revalidateFeed } from '@/lib/cacheTags'

// 기록하기 화면의 '큐레이션으로 등록'(운영자 전용, 2026.12.22) — 기록(posts) 없이 책을 큐레이션 칸에 넣는다.
// data 탭 스크립트(scripts/curation/import-books.mjs)와 같은 칸: books.operator_groups·operator_density + book_topics(added_by_role='operator').
// - 기록을 만들지 않으므로 운영자 본인 책장·통계·기록 수·하루 숫자에 섞이지 않는다.
// - 이미 큐레이션 책(운영자 시기 또는 운영자 주제가 있음)이면 409로 막는다(2026.12.23 운영자 — 중복 등록 방지, 화면도 미리 막음).
//   글밥량은 고른 경우에만. 세부 주제를 고르면 상위 주제도(resolveTagPicks).
// - 권한: 화면에서 운영자만 보이지만 여기서 다시 확인. DB도 운영자 칸은 트리거, book_topics는 RLS로 운영자만.

const GROUP_VALUE_TO_LABEL: Record<string, string> = Object.fromEntries(RECOMMEND_GROUPS.map((g) => [g.value, g.label]))

export async function POST(request: Request) {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  if (!(await getIsOperator(supabase, user.id))) {
    return NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 })
  }

  let body: { book?: CatalogBookInput & { isBoardBook?: boolean }; groups?: unknown; reading_amount?: unknown; tags?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    // 아래에서 400
  }
  const book = body.book
  const title = typeof book?.title === 'string' ? book.title.trim() : ''
  if (!book || !title || title.length > 300) {
    return NextResponse.json({ error: '책 정보가 올바르지 않습니다.' }, { status: 400 })
  }
  const groups = [
    ...new Set((Array.isArray(body.groups) ? body.groups : []).map((g) => GROUP_VALUE_TO_LABEL[String(g)]).filter(Boolean)),
  ]
  if (groups.length === 0) return NextResponse.json({ error: '추천 시기를 하나 이상 골라주세요.' }, { status: 400 })
  const density =
    typeof body.reading_amount === 'number' && Number.isInteger(body.reading_amount) && body.reading_amount >= 0 && body.reading_amount <= 5
      ? body.reading_amount
      : null

  const { rows: tagRows, error: tagError } = await resolveTagPicks(supabase, body.tags)
  if (tagError) return NextResponse.json({ error: '주제 목록을 불러오지 못했어요.' }, { status: 500 })
  if (tagRows.length === 0) return NextResponse.json({ error: '주제를 하나 이상 골라주세요.' }, { status: 400 })

  const isBoardBook = book.isBoardBook === true
  const found = await findOrCreateBook(supabase, { ...book, title, isBoardBook } as CatalogBookInput)
  if ('error' in found) return NextResponse.json({ error: found.error }, { status: 500 })

  // 이미 큐레이션 책이면 막기
  const [{ data: current, error: readError }, { count: topicCount, error: topicReadError }] = await Promise.all([
    supabase.from('books').select('operator_groups, operator_density').eq('id', found.id).maybeSingle(),
    supabase
      .from('book_topics')
      .select('tag_id', { count: 'exact', head: true })
      .eq('book_id', found.id)
      .eq('added_by_role', 'operator'),
  ])
  if (readError || topicReadError || !current) return NextResponse.json({ error: '책 정보를 불러오지 못했어요.' }, { status: 500 })
  if (((current as { operator_groups: string[] | null }).operator_groups ?? []).length > 0 || (topicCount ?? 0) > 0) {
    return NextResponse.json({ error: '이미 큐레이션에 있는 책이에요.', alreadyCurated: true, bookKey: found.bookKey }, { status: 409 })
  }
  const update: Record<string, unknown> = { operator_groups: groups }
  if (density !== null) update.operator_density = density
  if (isBoardBook) update.is_board_book = true // 켰을 때만(끈 상태로 기존 보드북 표시를 지우지 않음)
  const { error: updateError } = await supabase.from('books').update(update).eq('id', found.id)
  if (updateError) {
    console.error('Curation books update error:', updateError)
    return NextResponse.json({ error: '큐레이션 저장에 실패했어요.' }, { status: 500 })
  }

  const { error: topicError } = await supabase.from('book_topics').upsert(
    tagRows.map((t) => ({ book_id: found.id, tag_id: t.tag_id, added_by_role: 'operator', added_by: user.id })),
    { onConflict: 'book_id,tag_id', ignoreDuplicates: true }
  )
  if (topicError) {
    console.error('Curation book_topics insert error:', topicError)
    // 시기만 남으면 '이미 큐레이션 책'으로 막혀 다시 넣을 수 없으니 되돌린다(보드북 표시는 책 속성이라 그대로)
    const prevDensity = (current as { operator_density: number | null }).operator_density ?? null
    const { error: undoError } = await supabase
      .from('books')
      .update({ operator_groups: [], operator_density: prevDensity })
      .eq('id', found.id)
    if (undoError) console.error('Curation undo error:', undoError)
    return NextResponse.json({ error: '주제 저장에 실패했어요. 다시 시도해 주세요.' }, { status: 500 })
  }

  await fillMissingBookInfo(supabase, found.id) // 표지·소개가 빈 옛 책이면 예스24로 채움
  revalidateFeed()
  return NextResponse.json({ ok: true, bookKey: found.bookKey, groups })
}
