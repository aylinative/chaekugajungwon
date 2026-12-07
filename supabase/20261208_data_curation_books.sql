-- 큐레이션 책(기록 없이 운영자가 등록한 책) — 표·칸 추가 (2026.12.08 운영자)
-- 추가만 하는 변경: 적용해도 화면 변화 없음(홈 집계 뷰는 20261208_data_curation_feed_view.sql에서 배포 때 바꿈).
-- 원칙(운영자):
--   · 주제는 책에 연결하고 누가 붙였는지 저장(book_topics.added_by_role). 양육자가 고른 주제는 지금처럼 기록(post_tags)에.
--   · 운영자 추천 시기(operator_groups)는 기록 0개일 때 홈 시기 섹션 배치에만 — 추천 시기 분포·페이지 제목·통계에는 쓰지 않음.
--   · 운영자 글밥량(operator_density)은 기록의 글밥량이 없을 때만 — 기록이 생기면 기존 최빈값.
--   · 책의 객관 정보(예스24 표지·소개 포함)는 저장, 이용자 주관 기록(일기·반응·글밥량 등)만 만들지 않음(2026.12.08 운영자 정정).

begin;

alter table public.books
  add column if not exists operator_density smallint
    check (operator_density between 0 and 5),
  add column if not exists operator_groups text[] not null default '{}'
    check (operator_groups <@ array['씨앗','새싹','꽃잎','열매','나무','어른']::text[]);

create table if not exists public.book_topics (
  book_id       uuid not null references public.books(id) on delete cascade,
  tag_id        uuid not null references public.operator_tags(id),
  added_by_role text not null check (added_by_role in ('operator','parent')),
  added_by      uuid references public.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  primary key (book_id, tag_id)  -- 같은 책·같은 주제 중복 금지
);
create index if not exists book_topics_tag_idx on public.book_topics(tag_id);

alter table public.book_topics enable row level security;
-- 공개 읽기는 누가(added_by uuid) 붙였는지 빼고 — 역할(added_by_role)만
revoke all on public.book_topics from anon, authenticated;
grant select (book_id, tag_id, added_by_role, created_at) on public.book_topics to anon, authenticated;
grant insert, update, delete on public.book_topics to authenticated;

-- books는 로그인 사용자가 기록 저장 때 추가·수정할 수 있다(기존 정책) → 운영자 칸은 운영자만 바꾸게 막는다
-- (guard_users_is_operator와 같은 방식: 앱 사용자 요청(anon·authenticated)만 검사, 관리 콘솔·스크립트는 통과)
create or replace function public.guard_books_operator_fields() returns trigger
language plpgsql as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated')
     and not exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator) then
    if tg_op = 'INSERT' then
      new.operator_groups := '{}';
      new.operator_density := null;
    elsif new.operator_groups is distinct from old.operator_groups
       or new.operator_density is distinct from old.operator_density then
      raise exception '운영자 칸(operator_groups·operator_density)은 운영자만 바꿀 수 있어요' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_guard_books_operator_fields on public.books;
create trigger trg_guard_books_operator_fields before insert or update on public.books
  for each row execute function public.guard_books_operator_fields();

drop policy if exists book_topics_select_all on public.book_topics;
create policy book_topics_select_all on public.book_topics for select using (true);

drop policy if exists book_topics_write_operator on public.book_topics;
create policy book_topics_write_operator on public.book_topics for all to authenticated
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator))
  with check (exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator));

commit;

notify pgrst, 'reload schema';

-- 되돌리기(필요할 때만, 뷰를 먼저 되돌린 뒤):
-- drop trigger if exists trg_guard_books_operator_fields on public.books; drop function if exists public.guard_books_operator_fields();
-- drop table if exists public.book_topics;
-- alter table public.books drop column if exists operator_density, drop column if exists operator_groups;
