import { NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { revalidateFeed } from '@/lib/cacheTags'
import { pingPostAndBook } from '@/lib/indexNow'
import { createServerSupabase } from '@/lib/supabase-server'
import { RECOMMEND_GROUPS } from '@/lib/groups'
import { resolveTagPicks, type TagPayload } from '@/lib/topicSave'
import { validDiaryDate } from '@/lib/diaryDate'
import { DIARY_TOO_LONG_MESSAGE, DIARY_TOO_SHORT_MESSAGE, isDiaryLongEnough, isDiaryTooLong } from '@/lib/diaryText'
import { saveDiary } from '@/lib/privateDiary'
import { fillMissingBookInfo, insertBook, upgradeBookToYes24 } from '@/lib/bookUpsert'

// post_groups.group_name CHECK는 한글 라벨만 허용 — 폼 값('seed')을 라벨('씨앗')로 변환.
const GROUP_VALUE_TO_LABEL: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.label])
)

interface EditPayload {
  book_title?: string
  book_author?: string
  book_publisher?: string
  book_pub_date?: string
  book_cover?: string
  book_link?: string
  book_isbn13?: string
  book_is_out_of_print?: boolean
  book_description?: string // 책 소개(검색 결과) — 책을 바꿨을 때 books.description (2026.11.17)
  groups?: string[]
  child_reaction?: number
  reading_amount?: number
  tags?: TagPayload[] // 고른 주제·세부 { slug, source } (2026.10 개편)
  is_board_book?: boolean
  memo?: string
  diary_private?: boolean // 일기 나만 보기 (2026.12.04) — 안 보내면(옛 화면) 지금 상태 유지
  diary_date?: string // 책육아 일기 날짜 'YYYY-MM-DD' (없으면 그대로 둠)
  photo_urls?: string[] // 수정 후 참고사진 전체(순서대로). 없으면 사진은 건드리지 않음(구버전 폼)
}

const PHOTO_MAX = 3
// public URL → Storage 경로('{user_id}/{파일}') — 내 폴더 파일만
function photoPath(url: string, userId: string): string | null {
  const m = url.match(/\/object\/public\/post-images\/(.+)$/)
  const path = m ? decodeURIComponent(m[1]) : null
  return path && path.startsWith(`${userId}/`) ? path : null
}

// 내 기록 수정 — 작성자 본인만. 선택한 책(교체 가능)·시기(post_groups)·반응·
// 글밥량·일기(posts)·주제(post_tags)·참고사진(post_images, 2026.11.06)을 갱신한다.
// RLS: posts_update_own, post_groups/tags_write_own(ALL)로 작성자 UPDATE/DELETE 허용됨.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: postId } = await params
  const supabase = await createServerSupabase()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
  }

  // 작성자 확인 (숨김 상태는 수정 대상 아님)
  const { data: post, error: lookupError } = await supabase
    .from('posts')
    .select('id, user_id, book_id, diary_private')
    .eq('id', postId)
    .is('hidden_at', null)
    .maybeSingle()
  if (lookupError) {
    console.error('Post lookup error:', lookupError)
    return NextResponse.json({ error: '기록 조회에 실패했습니다.' }, { status: 500 })
  }
  if (!post) {
    return NextResponse.json({ error: '기록을 찾을 수 없습니다.' }, { status: 404 })
  }
  if (post.user_id !== user.id) {
    return NextResponse.json({ error: '본인 기록만 수정할 수 있어요.' }, { status: 403 })
  }

  const payload = (await request.json().catch(() => ({}))) as EditPayload

  // 검증
  if (!Array.isArray(payload.groups) || payload.groups.length === 0) {
    return NextResponse.json(
      { error: '읽어주면 좋은 시기를 하나 이상 골라주세요.' },
      { status: 400 }
    )
  }
  const diaryDate = payload.diary_date === undefined ? undefined : validDiaryDate(payload.diary_date)
  if (diaryDate === null) {
    return NextResponse.json({ error: '날짜는 오늘 이전으로 골라주세요.' }, { status: 400 })
  }
  // 책육아 일기 5자 이상(공백·문장부호 제외) — lib/diaryText (2026.12.04 운영자)
  if (!isDiaryLongEnough(payload.memo)) {
    return NextResponse.json({ error: DIARY_TOO_SHORT_MESSAGE }, { status: 400 })
  }
  if (isDiaryTooLong(payload.memo)) {
    return NextResponse.json({ error: DIARY_TOO_LONG_MESSAGE }, { status: 400 })
  }
  if (payload.reading_amount == null) {
    // 0(글 없는 그림책)은 유효값 — null/undefined만 거부
    return NextResponse.json({ error: '글밥량을 선택해주세요.' }, { status: 400 })
  }
  const reaction =
    payload.child_reaction && payload.child_reaction >= 1 && payload.child_reaction <= 3
      ? payload.child_reaction
      : 2

  const groupRows = payload.groups
    .map((value) => GROUP_VALUE_TO_LABEL[value])
    .filter((label): label is string => Boolean(label))
    .map((group_name) => ({ post_id: postId, group_name }))
  if (groupRows.length === 0) {
    return NextResponse.json({ error: '유효한 시기가 없습니다.' }, { status: 400 })
  }

  // 0) 선택한 책 해석 — 책을 바꿨을 수 있으므로 book_key(ISBN13 우선)로 찾거나 새로 만든다.
  //    기존 DB에 있는 책이면 그 책에 연결되어, 수정된 기록이 해당 책 페이지에 누적 반영된다.
  //    책 정보가 없으면(구버전 폼 등) 기존 book_id를 그대로 유지한다.
  let effectiveBookId = post.book_id as string | null
  if (payload.book_title) {
    const bookKey = payload.book_isbn13 || payload.book_link || payload.book_title
    const bookInput = {
      title: payload.book_title,
      author: payload.book_author,
      publisher: payload.book_publisher,
      pubDate: payload.book_pub_date,
      cover: payload.book_cover,
      link: payload.book_link,
      isOutOfPrint: payload.book_is_out_of_print,
      description: payload.book_description,
    }
    const { data: existingBook, error: bookLookupError } = await supabase
      .from('books')
      .select('id, source_url')
      .eq('book_key', bookKey)
      .maybeSingle()
    if (bookLookupError) {
      console.error('Book lookup error:', bookLookupError)
      return NextResponse.json({ error: '책 정보 조회에 실패했습니다.' }, { status: 500 })
    }
    if (existingBook) {
      effectiveBookId = existingBook.id
      // 카카오로 저장된 옛 책을 예스24 검색으로 골랐으면 책 정보를 예스24 것으로 (2026.11.17)
      await upgradeBookToYes24(supabase, existingBook.id, existingBook.source_url, bookInput)
    } else {
      const { data: insertedBook, error: bookInsertError } = await insertBook(supabase, bookKey, {
        ...bookInput,
        isBoardBook: payload.is_board_book,
      })
      if (bookInsertError || !insertedBook) {
        console.error('Book insert error:', bookInsertError)
        return NextResponse.json({ error: '책 정보 저장에 실패했습니다.' }, { status: 500 })
      }
      effectiveBookId = insertedBook.id
    }

    // 바꾸려는 책을 이미 다른 기록으로 남겼으면 막는다 — 한 사람당 책 1기록 (2026.11.04)
    if (effectiveBookId && effectiveBookId !== post.book_id) {
      const { data: otherPost } = await supabase
        .from('posts')
        .select('id')
        .eq('user_id', post.user_id)
        .eq('book_id', effectiveBookId)
        .is('hidden_at', null)
        .neq('id', postId)
        .limit(1)
        .maybeSingle()
      if (otherPost) {
        return NextResponse.json(
          { error: '이미 기록한 책이에요. 그 기록을 수정해 주세요.', existingPostId: otherPost.id },
          { status: 409 }
        )
      }
    }

    // 책이 바뀌었으면 posts.book_id 갱신
    if (effectiveBookId && effectiveBookId !== post.book_id) {
      const { error: bookIdError } = await supabase
        .from('posts')
        .update({ book_id: effectiveBookId })
        .eq('id', postId)
      if (bookIdError) {
        console.error('Post book_id update error:', bookIdError)
        return NextResponse.json({ error: '책 변경에 실패했습니다.' }, { status: 500 })
      }
      // 새로 연결된 책이 '저장(북마크)' 목록에 있으면 해제 — 기록했으면 위시리스트에서 빠진다.
      const { error: unbookmarkError } = await supabase
        .from('bookmarks')
        .delete()
        .eq('user_id', user.id)
        .eq('book_id', effectiveBookId)
      if (unbookmarkError) console.error('Auto-unbookmark error:', unbookmarkError)
    }
  }

  // 1) posts 본문 갱신
  const { error: updateError } = await supabase
    .from('posts')
    .update({
      child_reaction: reaction,
      reread: reaction === 3, // 하위 호환
      text_density: payload.reading_amount,
      // 일기 글·공개 여부는 아래 saveDiary가 (나만 보기면 posts.content 비우고 본인만 읽는 표에)
      ...(diaryDate ? { diary_date: diaryDate } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', postId)
  if (updateError) {
    console.error('Post update error:', updateError)
    return NextResponse.json({ error: '기록 수정에 실패했습니다.' }, { status: 500 })
  }

  // 보드북 여부(책 속성) 반영 — 교체됐을 수 있으므로 현재 연결된 책에 적용
  if (typeof payload.is_board_book === 'boolean' && effectiveBookId) {
    await supabase
      .from('books')
      .update({ is_board_book: payload.is_board_book })
      .eq('id', effectiveBookId)
  }

  // 2) 시기(post_groups) 교체 — 전부 삭제 후 재삽입
  const { error: groupDeleteError } = await supabase
    .from('post_groups')
    .delete()
    .eq('post_id', postId)
  if (groupDeleteError) {
    console.error('Post groups delete error:', groupDeleteError)
    return NextResponse.json({ error: '시기 수정에 실패했습니다.' }, { status: 500 })
  }
  const { error: groupInsertError } = await supabase.from('post_groups').insert(groupRows)
  if (groupInsertError) {
    console.error('Post groups insert error:', groupInsertError)
    return NextResponse.json({ error: '시기 수정에 실패했습니다.' }, { status: 500 })
  }

  // 3) 주제(post_tags) — 바뀐 것만 반영(diff, tag_id 기준).
  // 예전엔 전부 삭제 후 '활성 태그 이름'으로만 다시 넣어서, 숨김(is_active=false) 처리된 옛 태그가
  // 수정 저장 때마다 이름만 남은 custom_tag로 바뀌어 필터 연결이 끊겼다(주제 태그 개편 Part 0 발견).
  // → 숨김 태그 연결과 옛 custom_tag는 화면에 없으므로 건드리지 않고 그대로 둔다.
  //   활성 태그 중 여전히 선택된 행은 그대로(출처·저장 순서 유지), 빠진 것만 삭제, 새로 고른 것만 추가.
  const { rows: wantedRows, error: opTagError } = await resolveTagPicks(supabase, payload.tags)
  if (opTagError) {
    console.error('Operator tags lookup error:', opTagError)
    return NextResponse.json({ error: '태그 조회에 실패했습니다.' }, { status: 500 })
  }
  const wanted = new Map(wantedRows.map((r) => [r.tag_id, r.source]))
  const { data: existingTags, error: existingTagError } = await supabase
    .from('post_tags')
    .select('id, tag_id, is_operator_tag, operator_tags ( is_active )')
    .eq('post_id', postId)
  if (existingTagError) {
    console.error('Post tags lookup error:', existingTagError)
    return NextResponse.json({ error: '주제 수정에 실패했습니다.' }, { status: 500 })
  }
  const kept = new Set<string>()
  const removeIds: string[] = []
  for (const row of (existingTags ?? []) as unknown as {
    id: string
    tag_id: string | null
    is_operator_tag: boolean
    operator_tags: { is_active: boolean } | null
  }[]) {
    if (!row.is_operator_tag || !row.tag_id || !row.operator_tags?.is_active) continue // 숨김 태그·옛 custom_tag 보존
    if (wanted.has(row.tag_id) && !kept.has(row.tag_id)) kept.add(row.tag_id)
    else removeIds.push(row.id) // 선택 해제된 태그(또는 같은 태그 중복 행)
  }
  if (removeIds.length > 0) {
    const { error: tagDeleteError } = await supabase.from('post_tags').delete().in('id', removeIds)
    if (tagDeleteError) {
      console.error('Post tags delete error:', tagDeleteError)
      return NextResponse.json({ error: '주제 수정에 실패했습니다.' }, { status: 500 })
    }
  }
  const tagRows = [...wanted]
    .filter(([tagId]) => !kept.has(tagId))
    .map(([tag_id, source]) => ({ post_id: postId, tag_id, is_operator_tag: true, source }))
  const { error: tagInsertError } =
    tagRows.length > 0 ? await supabase.from('post_tags').insert(tagRows) : { error: null }
  if (tagInsertError) {
    console.error('Post tags insert error:', tagInsertError)
    return NextResponse.json({ error: '주제 수정에 실패했습니다.' }, { status: 500 })
  }

  // 참고사진: 폼이 보낸 최종 목록으로 교체 (삭제·회전·교체·추가 모두 '최종 목록'으로 받는다, 2026.11.06)
  // 새·회전된 사진은 폼이 먼저 Storage(내 폴더)에 올리고 URL을 보낸다. 내 폴더 URL만 받는다.
  if (Array.isArray(payload.photo_urls)) {
    const nextUrls = payload.photo_urls
      .filter((u): u is string => typeof u === 'string' && photoPath(u, user.id) !== null)
      .slice(0, PHOTO_MAX)
    const { data: oldRows } = await supabase.from('post_images').select('image_url').eq('post_id', postId)
    const { error: imgDeleteError } = await supabase.from('post_images').delete().eq('post_id', postId)
    if (imgDeleteError) {
      console.error('Post images delete error:', imgDeleteError)
      return NextResponse.json({ error: '사진 수정에 실패했습니다.' }, { status: 500 })
    }
    if (nextUrls.length > 0) {
      const { error: imgInsertError } = await supabase
        .from('post_images')
        .insert(nextUrls.map((image_url, i) => ({ post_id: postId, image_url, sort_order: i })))
      if (imgInsertError) {
        console.error('Post images insert error:', imgInsertError)
        return NextResponse.json({ error: '사진 수정에 실패했습니다.' }, { status: 500 })
      }
    }
    // 빠진 사진 파일은 Storage에서도 지운다(실패해도 기록 수정은 성공으로 — 파일만 남음)
    const removed = ((oldRows as { image_url: string }[] | null) ?? [])
      .map((r) => r.image_url)
      .filter((u) => !nextUrls.includes(u))
      .map((u) => photoPath(u, user.id))
      .filter((p): p is string => Boolean(p))
    if (removed.length > 0) {
      const { error: rmError } = await supabase.storage.from('post-images').remove(removed)
      if (rmError) console.error('Post images storage remove error:', rmError)
    }
  }

  // 일기 — 나만 보기 / 공개 전환 (lib/privateDiary). 다른 저장이 모두 끝난 뒤 맨 마지막 — 중간에 실패했는데 글만 공개되지 않게
  {
    const wasPrivate = Boolean((post as { diary_private?: boolean | null }).diary_private)
    const isPrivate = typeof payload.diary_private === 'boolean' ? payload.diary_private : wasPrivate
    const { error: diaryError } = await saveDiary(supabase, postId, user.id, payload.memo ?? '', isPrivate)
    if (diaryError) {
      console.error('Diary save error:', diaryError)
      return NextResponse.json({ error: '일기 저장에 실패했습니다.' }, { status: 500 })
    }
  }

  // 책을 바꿔 표지·소개가 빈 책(큐레이션)을 고른 경우 — 수정이 끝난 뒤 예스24로 채움 (2026.12.08)
  if (effectiveBookId) await fillMissingBookInfo(supabase, effectiveBookId)

  // 홈·책 페이지·상세·마이페이지 캐시 반영
  revalidatePath('/', 'layout')
  revalidateFeed()
  pingPostAndBook(postId) // 검색엔진에 바뀐 기록·책 주소 알림(lib/indexNow)
  return NextResponse.json({ success: true, postId })
}
