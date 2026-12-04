import type { SupabaseClient } from '@supabase/supabase-js'

// '일기 나만 보기' (2026.12.04 운영자) — 일기 글만 본인에게만. 반응·시기·글밥량·주제는 그대로 공개·집계.
// DB(supabase/20261204_data_add_private_diary.sql): posts.diary_private(깃발, 공개) + post_private_diaries(글, RLS 본인만, 게스트 불가).
//   posts는 누구나 읽기라 비공개 글을 posts.content에 두면 API로 읽힌다 → 나만 보기면 posts.content는 비우고 글은 별도 표에.
//   DB 규칙: diary_private = true면 content는 반드시 비어 있어야 함(CHECK). 글 길이 1만 자까지(표 CHECK).
// 서버·브라우저 공용(supabase 클라이언트만 받음).

// 기록의 일기 공개 여부를 바꾸고 글을 알맞은 곳에 저장. posts 행은 이미 있어야 함. 수정 API는 다른 저장이 끝난 뒤 맨 마지막에 부른다
// (중간에 실패했는데 글만 공개되는 일이 없게).
//   나만 보기: 비공개 글 먼저 저장(upsert) → 그다음 posts(content=null, diary_private=true)
//              — 순서가 반대면 공개 글을 비운 뒤 비공개 저장이 실패할 때 글이 사라진다. posts 갱신이 실패하면 방금 넣은 비공개 행을 지움.
//   공개:      posts(diary_private=false, content=글) — 한 번의 update라 CHECK는 최종 값으로 판정 → 비공개 글 행 삭제(실패해도 무해, 기록만)
export async function saveDiary(
  supabase: SupabaseClient,
  postId: string,
  userId: string,
  text: string,
  isPrivate: boolean
): Promise<{ error: string | null }> {
  if (isPrivate) {
    const { error: diaryError } = await supabase
      .from('post_private_diaries')
      .upsert({ post_id: postId, user_id: userId, content: text, updated_at: new Date().toISOString() })
    if (diaryError) return { error: diaryError.message }
    const { error: postError } = await supabase
      .from('posts')
      .update({ content: null, diary_private: true })
      .eq('id', postId)
    if (postError) {
      // 공개 상태 그대로 — 방금 만든 비공개 행은 정리(원래 비공개였던 기록이면 이 경로로 오지 않음: 이미 content가 비어 있어 update가 실패할 이유가 없음)
      await supabase.from('post_private_diaries').delete().eq('post_id', postId)
      return { error: postError.message }
    }
    return { error: null }
  }
  const { error: postError } = await supabase
    .from('posts')
    .update({ diary_private: false, content: text || null })
    .eq('id', postId)
  if (postError) return { error: postError.message }
  const { error } = await supabase.from('post_private_diaries').delete().eq('post_id', postId)
  if (error) console.error('Private diary cleanup error:', error) // 깃발이 공개라 남은 행은 어디에도 안 보임
  return { error: null }
}

// 내 비공개 일기 글 — RLS라 본인 것만 돌아온다(남의 기록 id를 넣어도 빈 값). 로그인 안 했으면 빈 Map.
export async function loadPrivateDiaries(
  supabase: SupabaseClient,
  postIds: string[],
  userId: string | null | undefined
): Promise<Map<string, string>> {
  if (!userId || postIds.length === 0) return new Map()
  const { data } = await supabase
    .from('post_private_diaries')
    .select('post_id, content')
    .eq('user_id', userId)
    .in('post_id', postIds)
  return new Map(((data as { post_id: string; content: string }[] | null) ?? []).map((r) => [r.post_id, r.content]))
}
