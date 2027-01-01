import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServerSupabase, getIsOperator } from '@/lib/supabase-server'
import { resolveTagPicks } from '@/lib/topicSave'
import { GROUP_LABELS_ORDERED, sortGroupLabelsByAge } from '@/lib/groups'
import { revalidateFeed } from '@/lib/cacheTags'

// 운영자 큐레이션 책 수정·빼기 (2027.01.01, data 탭 요청 — /admin/curation 화면에서)
// - PATCH: 추천 시기(books.operator_groups 통째로, 1개 이상)·글밥량(operator_density, null=비움)·주제(book_topics added_by_role='operator'만 넣고 빼기,
//   세부를 고르면 상위 주제도 — 기록 저장 규칙과 같음 resolveTagPicks. 'parent' 행은 건드리지 않음)
// - DELETE: 큐레이션에서 빼기 — operator_groups '{}'·operator_density null·운영자 주제 행 삭제. books 행·기록은 그대로.
// - 권한: 운영자 로그인 세션(getIsOperator). DB도 운영자 칸은 트리거, book_topics는 RLS로 운영자만 → 서비스 키 없음. 끝나면 revalidateFeed.

type Ctx = { params: Promise<{ bookId: string }> }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function operatorSession() {
  const supabase = await createServerSupabase()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 }) }
  if (!(await getIsOperator(supabase, user.id))) return { error: NextResponse.json({ error: '운영자만 쓸 수 있어요.' }, { status: 403 }) }
  return { supabase, user }
}

async function operatorTopicIds(supabase: SupabaseClient, bookId: string): Promise<string[] | null> {
  const { data, error } = await supabase.from('book_topics').select('tag_id').eq('book_id', bookId).eq('added_by_role', 'operator')
  if (error) return null
  return ((data as { tag_id: string }[] | null) ?? []).map((r) => r.tag_id)
}

export async function PATCH(request: Request, { params }: Ctx) {
  const { bookId } = await params
  if (!UUID.test(bookId)) return NextResponse.json({ error: '책을 찾을 수 없어요.' }, { status: 404 })
  const s = await operatorSession()
  if ('error' in s) return s.error
  const { supabase, user } = s

  let body: { groups?: unknown; density?: unknown; tags?: unknown } = {}
  try {
    body = await request.json()
  } catch {
    // 아래에서 400
  }
  const groups = sortGroupLabelsByAge([
    ...new Set((Array.isArray(body.groups) ? body.groups : []).map(String).filter((g) => GROUP_LABELS_ORDERED.includes(g))),
  ])
  if (groups.length === 0) return NextResponse.json({ error: '추천 시기를 하나 이상 골라주세요. 시기가 없으면 홈에 안 나와요.' }, { status: 400 })
  const density =
    body.density === null || body.density === undefined
      ? null
      : typeof body.density === 'number' && Number.isInteger(body.density) && body.density >= 0 && body.density <= 5
        ? body.density
        : undefined
  if (density === undefined) return NextResponse.json({ error: '글밥량 값이 올바르지 않아요.' }, { status: 400 })
  const slugs = (Array.isArray(body.tags) ? body.tags : []).filter((t): t is string => typeof t === 'string')
  const { rows: tagRows, error: tagError } = await resolveTagPicks(supabase, slugs.map((slug) => ({ slug })))
  if (tagError) return NextResponse.json({ error: '주제 목록을 불러오지 못했어요.' }, { status: 500 })
  const nextIds = tagRows.map((r) => r.tag_id)

  const { data: book, error: bookError } = await supabase.from('books').select('id').eq('id', bookId).maybeSingle()
  if (bookError) return NextResponse.json({ error: '책 정보를 불러오지 못했어요.' }, { status: 500 })
  if (!book) return NextResponse.json({ error: '책을 찾을 수 없어요.' }, { status: 404 })

  const current = await operatorTopicIds(supabase, bookId)
  if (!current) return NextResponse.json({ error: '주제를 불러오지 못했어요.' }, { status: 500 })
  // 숨긴(is_active=false) 주제는 화면에서 고를 수도 보낼 수도 없으니 지우지 않고 그대로 둔다 — 활성 주제만 넣고 뺀다
  const { data: activeRows, error: activeError } = await supabase.from('operator_tags').select('id').eq('is_active', true)
  if (activeError) return NextResponse.json({ error: '주제 목록을 불러오지 못했어요.' }, { status: 500 })
  const active = new Set(((activeRows as { id: string }[] | null) ?? []).map((r) => r.id))
  const toDelete = current.filter((id) => !nextIds.includes(id) && active.has(id))
  const toInsert = nextIds.filter((id) => !current.includes(id))

  // 트랜잭션이 없어(supabase-js, DB 함수는 data 탭 영역) 실패해도 잃는 게 없는 순서로: 주제 넣기(추가만) → 주제 빼기 → 시기·글밥량.
  // 중간에 실패하면 그때까지 바뀐 건 그대로 두고 오류를 돌려준다(다시 저장하면 같은 결과로 수렴). 바뀐 게 있으면 실패해도 홈 캐시는 비운다.
  let touched = false
  const fail = (msg: string) => {
    if (touched) revalidateFeed()
    return NextResponse.json({ error: msg }, { status: 500 })
  }
  if (toInsert.length > 0) {
    // 같은 책·주제에 'parent' 행이 이미 있으면 그대로 둔다(PK 충돌 → 무시)
    const { error } = await supabase
      .from('book_topics')
      .upsert(toInsert.map((tag_id) => ({ book_id: bookId, tag_id, added_by_role: 'operator', added_by: user.id })), {
        onConflict: 'book_id,tag_id',
        ignoreDuplicates: true,
      })
    if (error) {
      console.error('Curation PATCH topics insert error:', error)
      return fail('주제 저장에 실패했어요. 다시 저장해 주세요.')
    }
    touched = true
  }
  if (toDelete.length > 0) {
    const { error } = await supabase.from('book_topics').delete().eq('book_id', bookId).eq('added_by_role', 'operator').in('tag_id', toDelete)
    if (error) {
      console.error('Curation PATCH topics delete error:', error)
      return fail('주제를 빼지 못했어요. 다시 저장해 주세요.')
    }
    touched = true
  }
  const { error: updateError } = await supabase.from('books').update({ operator_groups: groups, operator_density: density }).eq('id', bookId)
  if (updateError) {
    console.error('Curation PATCH books error:', updateError)
    return fail(touched ? '주제는 저장됐지만 시기·글밥량 저장에 실패했어요. 다시 저장해 주세요.' : '시기·글밥량 저장에 실패했어요.')
  }
  revalidateFeed()

  // 화면이 보여 줄 최종 주제(운영자 행 기준). 조회에 실패하면 tags를 빼고 보낸다 — 화면은 자기가 보낸 목록을 그대로 둔다(빈 목록으로 덮지 않게)
  const finalIds = await operatorTopicIds(supabase, bookId)
  let tags: string[] | undefined
  if (finalIds) {
    if (finalIds.length === 0) tags = []
    else {
      const { data, error } = await supabase.from('operator_tags').select('slug').in('id', finalIds)
      if (!error) tags = ((data as { slug: string }[] | null) ?? []).map((t) => t.slug)
    }
  }
  return NextResponse.json({ ok: true, groups, density, ...(tags ? { tags } : {}) })
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const { bookId } = await params
  if (!UUID.test(bookId)) return NextResponse.json({ error: '책을 찾을 수 없어요.' }, { status: 404 })
  const s = await operatorSession()
  if ('error' in s) return s.error
  const { supabase } = s

  // 주제 먼저, 시기는 마지막 — 주제만 지워졌어도 시기가 남아 있으면 '큐레이션 책'으로 목록에 남아 다시 뺄 수 있다(시기부터 지우면 주제만 남은 채 보이지 않게 될 수 있음)
  const { error: topicError } = await supabase.from('book_topics').delete().eq('book_id', bookId).eq('added_by_role', 'operator')
  if (topicError) {
    console.error('Curation DELETE topics error:', topicError)
    return NextResponse.json({ error: '큐레이션에서 빼지 못했어요. 다시 시도해 주세요.' }, { status: 500 })
  }
  const { error: updateError } = await supabase.from('books').update({ operator_groups: [], operator_density: null }).eq('id', bookId)
  if (updateError) {
    console.error('Curation DELETE books error:', updateError)
    revalidateFeed() // 주제는 이미 지워짐
    return NextResponse.json({ error: '주제는 뺐지만 시기를 지우지 못했어요. 다시 시도해 주세요.' }, { status: 500 })
  }
  revalidateFeed()
  return NextResponse.json({ ok: true })
}
