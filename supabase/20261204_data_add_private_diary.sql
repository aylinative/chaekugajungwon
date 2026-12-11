-- '일기 나만 보기' (2026.12.04 운영자) — 일기 글만 본인에게만 보이게. 반응·시기·글밥량·주제는 그대로 공개·집계.
-- 왜 별도 표인가: posts는 RLS가 '누구나 읽기'(posts_select_all)라 posts.content에 두면 화면에서 숨겨도 API로 읽힌다.
--   → 비공개 일기 글은 본인만 읽는 post_private_diaries에 저장하고, 그 기록의 posts.content는 비운다(NULL).
-- 추가만 하는 변경: 기존 칸·뷰·함수 변경 없음. 피드 뷰(book_feed_cards)는 content를 쓰지 않음.
-- 탈퇴(delete_my_account)는 posts·users를 지우므로 이 표 행은 외래키 ON DELETE CASCADE로 함께 지워진다.
-- 측정(운영자): 배포 시점부터 일주일간 새 기록 중 diary_private = true 비율.

begin;

-- 1) 공개 표시용 깃발 — 남에게는 '일기 비공개'라는 사실만 보이고 글은 안 보임
alter table public.posts
  add column if not exists diary_private boolean not null default false;

-- 나만 보기로 표시된 기록은 공개 칸(posts.content)에 글을 남길 수 없다 — 화면 실수로 공개되는 것을 DB에서 막음
alter table public.posts drop constraint if exists posts_private_diary_no_public_content;
alter table public.posts add constraint posts_private_diary_no_public_content
  check (not diary_private or coalesce(content, '') = '');

-- 2) 비공개 일기 글 — 본인만
create table if not exists public.post_private_diaries (
  post_id    uuid primary key references public.posts(id) on delete cascade,
  user_id    uuid not null references public.users(id) on delete cascade,
  content    text not null check (char_length(content) <= 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.post_private_diaries enable row level security;

-- 게스트(anon)는 아예 접근 불가. 로그인 사용자도 RLS로 본인 행만.
revoke all on public.post_private_diaries from anon;
grant select, insert, update, delete on public.post_private_diaries to authenticated;

drop policy if exists private_diaries_select_own on public.post_private_diaries;
create policy private_diaries_select_own on public.post_private_diaries
  for select to authenticated using (user_id = auth.uid());

drop policy if exists private_diaries_insert_own on public.post_private_diaries;
create policy private_diaries_insert_own on public.post_private_diaries
  for insert to authenticated with check (
    user_id = auth.uid()
    and exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid())
  );

drop policy if exists private_diaries_update_own on public.post_private_diaries;
create policy private_diaries_update_own on public.post_private_diaries
  for update to authenticated using (user_id = auth.uid()) with check (
    user_id = auth.uid()
    and exists (select 1 from public.posts p where p.id = post_id and p.user_id = auth.uid())
  );

drop policy if exists private_diaries_delete_own on public.post_private_diaries;
create policy private_diaries_delete_own on public.post_private_diaries
  for delete to authenticated using (user_id = auth.uid());

commit;

notify pgrst, 'reload schema';

-- 측정 쿼리(일주일 뒤, 시작 시각은 배포 시각으로 바꿀 것):
-- select count(*) total,
--        count(*) filter (where diary_private) private_cnt,
--        round(100.0 * count(*) filter (where diary_private) / nullif(count(*),0), 1) private_pct,
--        count(*) filter (where diary_private or coalesce(trim(content),'') <> '') with_diary,
--        round(100.0 * count(*) filter (where diary_private)
--              / nullif(count(*) filter (where diary_private or coalesce(trim(content),'') <> ''),0), 1) private_pct_of_diaries
--   from posts
--  where hidden_at is null and created_at >= '배포시각' and created_at < '배포시각'::timestamptz + interval '7 days'
--    and user_id <> 'fdfc3043-c65e-44b6-8619-af417ff51922';  -- 운영자 계정 제외

-- 되돌리기(필요할 때만, 코드가 이 칸·표를 안 쓸 때):
-- drop table if exists public.post_private_diaries; alter table public.posts drop column if exists diary_private;
