import { NextResponse } from 'next/server'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { fillMissingBookInfo, findOrCreateBook, type CatalogBookInput } from '@/lib/bookUpsert'
import { resolveTagPicks } from '@/lib/topicSave'
import { RECOMMEND_GROUPS } from '@/lib/groups'
import { revalidateFeed } from '@/lib/cacheTags'

// 기록하기 화면의 '큐레이션으로 등록'(운영자 전용, 2026.12.22) — 기록(posts) 없이 책을 큐레이션 칸에 넣는다.
// data 탭 스크립트(scripts/curation/import-books.mjs)와 같은 칸: books.operator_groups·operator_density + book_topics(added_by_role='operator').
// - 기록을 만들지 않으므로 운영자 본인 책장·통계·기록 수·하루 숫자에 섞이지 않는다.
// - 같은 책을 다시 넣으면 시기·주제는 더하기만(지우지 않음 — 화면이 기존 값을 보여주지 않아 덮어쓰면 실수로 빠질 수 있음).
//   글밥량은 고른 경우에만 바꾼다. 세부 주제를 고르면 상위 주제도(resolveTagPicks).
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

  // 시기 더하기 — 지금 값을 읽어 합친다
  const { data: current, error: readError } = await supabase
    .from('books')
    .select('operator_groups')
    .eq('id', found.id)
    .maybeSingle()
  if (readError || !current) return NextResponse.json({ error: '책 정보를 불러오지 못했어요.' }, { status: 500 })
  const merged = [...new Set([...(((current as { operator_groups: string[] | null }).operator_groups) ?? []), ...groups])]
  const update: Record<string, unknown> = { operator_groups: merged }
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
    return NextResponse.json({ error: '주제 저장에 실패했어요. (시기는 저장됨)' }, { status: 500 })
  }

  await fillMissingBookInfo(supabase, found.id) // 표지·소개가 빈 옛 책이면 예스24로 채움
  revalidateFeed()
  return NextResponse.json({ ok: true, bookKey: found.bookKey, groups: merged })
}
