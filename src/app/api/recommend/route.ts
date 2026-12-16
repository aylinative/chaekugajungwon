import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { DIARY_TOO_LONG_MESSAGE, DIARY_TOO_SHORT_MESSAGE, isDiaryLongEnough, isDiaryTooLong } from '@/lib/diaryText'
import { NextResponse } from 'next/server'
import { RECOMMEND_GROUPS } from '@/lib/groups'
import { revalidateFeed } from '@/lib/cacheTags'
import { bookPath, pingIndexNow, postPath } from '@/lib/indexNow'
import { resolveTagPicks, type TagPayload } from '@/lib/topicSave'
import { ensureUserRow } from '@/lib/ensureUser'
import { validDiaryDate } from '@/lib/diaryDate'
import { fillMissingBookInfo, insertBook, upgradeBookToYes24 } from '@/lib/bookUpsert'

// post_groups.group_name CHECK 제약은 한글 라벨('씨앗' 등)만 허용.
// 폼에서 넘어오는 그룹 값('seed' 등)을 한글 라벨로 변환.
const GROUP_VALUE_TO_LABEL: Record<string, string> = Object.fromEntries(
  RECOMMEND_GROUPS.map((g) => [g.value, g.label])
)

// 추천하기 폼에서 넘어오는 payload 형태
interface RecommendPayload {
  book_title?: string
  book_author?: string
  book_publisher?: string
  book_pub_date?: string
  book_cover?: string
  book_link?: string
  book_isbn13?: string
  book_is_out_of_print?: boolean
  book_description?: string // 책 소개(검색 결과) — books.description (2026.11.17)
  groups?: string[]
  child_reaction?: number // 1~3 (3=자꾸 꺼내봐요, 2=재밌어했어요, 1=그냥 봤어요)
  reading_amount?: number
  tags?: TagPayload[] // 고른 주제·세부 { slug, source } (2026.10 개편)
  is_board_book?: boolean // 보드북 여부(책 속성)
  memo?: string
  diary_private?: boolean // 일기 나만 보기 — 글은 post_private_diaries(본인만), posts.content는 비움 (2026.12.04)
  again_of?: string // '또 읽었어요'로 들어온 재독 기록 — 같은 책의 내 기록 id (2026.11.23)
  diary_date?: string // 책육아 일기 날짜 'YYYY-MM-DD' — 없거나 잘못되면 DB 기본값(오늘, KST)
  photo_urls?: string[] // Storage 업로드 후 public URL (폼에서 업로드 완료된 것만)
}

export async function POST(request: Request) {
  try {
    const payload = (await request.json()) as RecommendPayload

    const cookieStore = await cookies()
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll()
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) =>
                cookieStore.set(name, value, options)
              )
            } catch (error) {
              console.error('Cookie set error:', error)
            }
          },
        },
      }
    )

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser()

    if (userError || !user) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 })
    }

    // --- users 행 self-heal: 콜백에서 생성이 누락된 경우 대비. 있으면 건드리지 않음. ---
    const { error: ensureUserError } = await ensureUserRow(supabase, user)
    if (ensureUserError) {
      console.error('Ensure user row error:', ensureUserError)
      return NextResponse.json({ error: '사용자 정보 확인에 실패했습니다.' }, { status: 500 })
    }

    // --- 입력 검증 ---
    if (!payload.book_title) {
      return NextResponse.json({ error: '책 정보가 없습니다.' }, { status: 400 })
    }
    if (!Array.isArray(payload.groups) || payload.groups.length === 0) {
      return NextResponse.json(
        { error: '읽어주면 좋은 시기를 하나 이상 골라주세요.' },
        { status: 400 }
      )
    }
    // 주제 필수 (2026.12.04 운영자) — 새 기록만. 수정(PATCH)은 화면에서만 확인(옛 기록 보호)
    if (!Array.isArray(payload.tags) || payload.tags.length === 0) {
      return NextResponse.json({ error: '주제를 하나 이상 골라주세요.' }, { status: 400 })
    }
    // 책육아 일기 5자 이상(공백·문장부호 제외) — lib/diaryText (2026.12.04 운영자)
    if (!isDiaryLongEnough(payload.memo)) {
      return NextResponse.json({ error: DIARY_TOO_SHORT_MESSAGE }, { status: 400 })
    }
    if (isDiaryTooLong(payload.memo)) {
      return NextResponse.json({ error: DIARY_TOO_LONG_MESSAGE }, { status: 400 })
    }
    if (payload.reading_amount == null) {
      // 0(글 없는 그림책)은 유효값 — falsy가 아니라 null/undefined만 거부
      return NextResponse.json({ error: '글밥량을 선택해주세요.' }, { status: 400 })
    }
    const reaction =
      payload.child_reaction && payload.child_reaction >= 1 && payload.child_reaction <= 3
        ? payload.child_reaction
        : 2 // 기본값: 재밌어했어요

    // 책 식별자(book_key): ISBN13 우선, 없으면 외부 링크·제목으로 대체 (NOT NULL)
    const bookKey = payload.book_isbn13 || payload.book_link || payload.book_title
    if (!bookKey) {
      return NextResponse.json({ error: '책 식별자가 없습니다.' }, { status: 400 })
    }

    // --- 1) 책 upsert: 같은 책이면 재사용, 없으면 신규 등록 ---
    const bookInput = {
      title: payload.book_title ?? '',
      author: payload.book_author,
      publisher: payload.book_publisher,
      pubDate: payload.book_pub_date,
      cover: payload.book_cover,
      link: payload.book_link,
      isOutOfPrint: payload.book_is_out_of_print,
      description: payload.book_description,
    }

    let bookId: string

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
      bookId = existingBook.id
      // 같은 책을 이미 기록했으면 새로 만들지 않는다(삭제한 기록은 제외) — 실수 중복 방지.
      // 단 '또 읽었어요'(again_of = 같은 책의 내 기록)로 들어온 재독은 새 기록으로 허용 (2026.11.23 운영자)
      const { data: myPost } = await supabase
        .from('posts')
        .select('id')
        .eq('user_id', user.id)
        .eq('book_id', bookId)
        .is('hidden_at', null)
        .limit(1)
        .maybeSingle()
      let isReread = false
      if (myPost && typeof payload.again_of === 'string' && payload.again_of) {
        const { data: source } = await supabase
          .from('posts')
          .select('id')
          .eq('id', payload.again_of)
          .eq('user_id', user.id)
          .eq('book_id', bookId)
          .is('hidden_at', null)
          .maybeSingle()
        isReread = Boolean(source)
      }
      if (myPost && !isReread) {
        return NextResponse.json(
          { error: '이미 기록한 책이에요. 기존 기록을 수정해 주세요.', existingPostId: myPost.id },
          { status: 409 }
        )
      }
      // 보드북 여부(책 속성)를 기록자의 선택으로 반영 (첫 기록 이후에도 수정 가능)
      if (typeof payload.is_board_book === 'boolean') {
        await supabase
          .from('books')
          .update({ is_board_book: payload.is_board_book })
          .eq('id', bookId)
      }
      // 카카오로 저장된 옛 책을 예스24 검색으로 골랐으면 책 정보를 예스24 것으로 (2026.11.17)
      await upgradeBookToYes24(supabase, bookId, existingBook.source_url, bookInput)
    } else {
      const { data: insertedBook, error: bookInsertError } = await insertBook(supabase, bookKey, {
        ...bookInput,
        isBoardBook: payload.is_board_book,
      })

      if (bookInsertError || !insertedBook) {
        console.error('Book insert error:', bookInsertError)
        return NextResponse.json({ error: '책 정보 저장에 실패했습니다.' }, { status: 500 })
      }
      bookId = insertedBook.id
    }

    const diaryPrivate = payload.diary_private === true
    // --- 2) 게시물(posts) 생성 ---
    const { data: insertedPost, error: postInsertError } = await supabase
      .from('posts')
      .insert({
        user_id: user.id,
        book_id: bookId,
        child_reaction: reaction,
        reread: reaction === 3, // '자꾸 꺼내봐요' = 재독 (하위 호환용)
        text_density: payload.reading_amount,
        // 나만 보기면 공개 칸은 비우고 깃발만 — 글은 아래에서 post_private_diaries에 (DB CHECK: 깃발이면 content 비어야 함)
        content: diaryPrivate ? null : payload.memo || null,
        diary_private: diaryPrivate,
        ...(validDiaryDate(payload.diary_date) ? { diary_date: validDiaryDate(payload.diary_date) } : {}),
      })
      .select('id, created_at')
      .single()

    if (postInsertError || !insertedPost) {
      console.error('Post insert error:', postInsertError)
      return NextResponse.json({ error: '기록 저장에 실패했습니다.' }, { status: 500 })
    }
    const postId = insertedPost.id

    // 이후 단계 실패 시 고아 게시물이 남지 않도록 롤백용 헬퍼
    const rollbackPost = async () => {
      await supabase.from('posts').delete().eq('id', postId)
    }

    // --- 2-1) 나만 보기 일기 글 — 본인만 읽는 표에. 실패하면 기록도 되돌림(글이 사라지지 않게) ---
    if (diaryPrivate) {
      const { error: diaryError } = await supabase
        .from('post_private_diaries')
        .insert({ post_id: postId, user_id: user.id, content: payload.memo ?? '' })
      if (diaryError) {
        console.error('Private diary insert error:', diaryError)
        await rollbackPost()
        return NextResponse.json({ error: '일기 저장에 실패했습니다.' }, { status: 500 })
      }
    }

    // --- 3) 추천 그룹(post_groups): 폼 값('seed')을 한글 라벨('씨앗')로 변환해 저장 ---
    const groupRows = payload.groups
      .map((value) => GROUP_VALUE_TO_LABEL[value])
      .filter((label): label is string => Boolean(label))
      .map((group_name) => ({ post_id: postId, group_name }))

    if (groupRows.length === 0) {
      await supabase.from('posts').delete().eq('id', postId)
      return NextResponse.json({ error: '유효한 시기가 없습니다.' }, { status: 400 })
    }

    const { error: groupError } = await supabase.from('post_groups').insert(groupRows)
    if (groupError) {
      console.error('Post groups insert error:', groupError)
      await rollbackPost()
      return NextResponse.json({ error: '시기 저장에 실패했습니다.' }, { status: 500 })
    }

    // --- 4) 주제 태그(post_tags): 활성 태그 slug → id, 세부면 상위 주제도. 출처(source) 함께 저장 ---
    // 목록에 없는 slug는 버린다(직접 입력 태그 없음 — CLAUDE.md 8.2).
    {
      const { rows, error: opTagError } = await resolveTagPicks(supabase, payload.tags)
      if (opTagError) {
        console.error('Operator tags lookup error:', opTagError)
        await rollbackPost()
        return NextResponse.json({ error: '태그 조회에 실패했습니다.' }, { status: 500 })
      }
      if (rows.length === 0) {
        // 고른 주제가 모두 숨김·삭제돼 하나도 남지 않음 — 주제 없는 기록이 되지 않게
        await rollbackPost()
        return NextResponse.json({ error: '고른 주제를 찾지 못했어요. 주제를 다시 골라 주세요.' }, { status: 400 })
      }
      const tagRows = rows.map((r) => ({ post_id: postId, tag_id: r.tag_id, is_operator_tag: true, source: r.source }))
      const { error: tagError } =
        tagRows.length > 0 ? await supabase.from('post_tags').insert(tagRows) : { error: null }
      if (tagError) {
        console.error('Post tags insert error:', tagError)
        await rollbackPost()
        return NextResponse.json({ error: '주제 태그 저장에 실패했습니다.' }, { status: 500 })
      }
    }

    // --- 5) 사진(post_images): 폼에서 Storage 업로드 완료된 public URL만 저장 ---
    // 실패해도 기록 자체는 성공 처리(사진은 부가 정보) — 롤백하지 않고 로그만.
    if (Array.isArray(payload.photo_urls) && payload.photo_urls.length > 0) {
      const imageRows = payload.photo_urls
        .filter((url): url is string => typeof url === 'string' && url.startsWith('http'))
        .slice(0, 3)
        .map((image_url, i) => ({ post_id: postId, image_url, sort_order: i }))
      if (imageRows.length > 0) {
        const { error: imageError } = await supabase.from('post_images').insert(imageRows)
        if (imageError) console.error('Post images insert error:', imageError)
      }
    }
    // TODO: post_children(아이 태그)는 아이 선택 UI 구현 시 추가.

    // '아이와 함께 읽고 싶은 책'(저장)에 있던 책을 기록했으면 자동으로 저장 해제.
    // (저장 모집단 = '아직 안 읽은 사람' — 기록했으면 목록에서 빠지는 게 맞다)
    // 실패해도 기록 자체는 성공이므로 에러 처리 없이 로그만 남긴다.
    const { error: unbookmarkError } = await supabase
      .from('bookmarks')
      .delete()
      .eq('user_id', user.id)
      .eq('book_id', bookId)
    if (unbookmarkError) {
      console.error('Auto-unbookmark error:', unbookmarkError)
    }

    // 표지·소개가 빈 책(큐레이션)은 기록이 성공한 뒤에 예스24로 채움 — 실패해도 기록은 그대로 (2026.12.08)
    await fillMissingBookInfo(supabase, bookId)

    // 홈 피드·그룹 더보기 캐시 즉시 만료 — 새 기록이 바로 보이게
    revalidateFeed()
    // 검색엔진(빙·네이버)에 바뀐 책 페이지·새 기록 주소 알림 — 응답 뒤에 보냄(lib/indexNow)
    pingIndexNow([bookPath(bookKey), postPath(insertedPost.id)])

    // 완료 화면 순번(home-stats Step 3) — 저장 직후 바로 계산, 캐시 안 함. 지운 기록 제외(홈 숫자와 같은 기준).
    // 전체 = 이 기록까지 쌓인 기록 수, 내 기록 = 이 사람의 기록 수(재독 포함). 실패해도 기록은 성공 → null(화면은 순번 없이)
    const [allCount, myCount] = await Promise.all([
      supabase.from('posts').select('id', { count: 'exact', head: true }).is('hidden_at', null).lte('created_at', insertedPost.created_at),
      supabase.from('posts').select('id', { count: 'exact', head: true }).is('hidden_at', null).eq('user_id', user.id),
    ])
    if (allCount.error || myCount.error) console.error('Record ordinal error:', allCount.error ?? myCount.error)
    return NextResponse.json({
      success: true,
      postId,
      recordOrdinal: allCount.error ? null : allCount.count,
      myOrdinal: myCount.error ? null : myCount.count,
    })
  } catch (error) {
    console.error('Recommendation submit error:', error)
    return NextResponse.json(
      { error: '기록 저장 중 오류가 발생했습니다.' },
      { status: 500 }
    )
  }
}
