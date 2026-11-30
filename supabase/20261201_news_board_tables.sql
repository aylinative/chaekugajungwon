-- 정원 소식 게시판 (2026.12.01, news-board 탭)
-- 운영자가 공지·책 소식·책육아 글을 올리는 게시판. 기획: docs/news-board/WORK_ORDER.md + 운영자 확정(2026.12.01)
--   · 책 소식은 이벤트 링크를 이용자에게 보여주지 않는다 — 운영자가 이벤트 페이지에서 고른 책만 책 카드로 넣고,
--     출처는 체크박스를 켰을 때만 글자로 표기. 그래서 링크·클릭 기록 테이블(news_links·news_events)은 만들지 않음.
--   · 책 카드의 저장·기록은 기존 bookmarks·posts를 그대로 쓴다(새 테이블 없음).
-- 권한: 읽기는 모두(숨긴 글은 운영자만), 쓰기는 운영자만 — operator_tags와 같은 방식.
-- ⚠️ 책 통합(같은 책 두 행을 하나로)으로 books 행을 지울 때는 news_post_books.book_id도 남길 책으로 옮길 것
--    (참조 중인 책은 FK 때문에 지워지지 않는다).

-- ---------- 1) 글 ----------
create table if not exists public.news_posts (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('notice', 'book', 'guide')),  -- 공지 / 책 소식 / 책육아
  title        text not null check (char_length(title) between 1 and 100),
  intro        text check (char_length(intro) <= 300),                     -- 목록에 보일 첫 문장
  body_raw     text,                                                       -- 붙여넣은 원문 그대로(다시 정리할 때)
  blocks       jsonb not null default '[]'::jsonb,                         -- 정리 결과: 문단·소제목·목록·사진·책 순서
  show_source  boolean not null default false,                             -- '출처 표기' 체크박스
  source_text  text check (char_length(source_text) <= 200),               -- 출처 문구(이벤트 링크에서 자동 생성)
  is_pinned    boolean not null default false,                             -- 목록 맨 위 고정(2개까지 — 저장 API에서 확인)
  show_on_home boolean not null default false,                             -- 홈 한 줄 띠(한 번에 1개)
  published_at timestamptz not null default now(),
  created_by   uuid references public.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  hidden_at    timestamptz                                                 -- 숨김(기록 숨김과 같은 소프트 삭제)
);

create index if not exists news_posts_published_idx on public.news_posts (published_at desc) where hidden_at is null;

-- 홈 띠는 한 글만 — 두 번째 글을 켜면 DB가 막는다(새 글을 띠로 올릴 때 API가 이전 글을 먼저 끈다)
create unique index if not exists news_posts_one_home on public.news_posts ((true)) where show_on_home and hidden_at is null;

-- ---------- 2) 글에 넣은 책 ----------
-- 책 카드(표지·저자·출판사·한 줄 소개·기록하기·저장하기)와 목록 표지의 소스
create table if not exists public.news_post_books (
  post_id   uuid not null references public.news_posts(id) on delete cascade,
  book_id   uuid not null references public.books(id),
  sort      smallint not null default 0,
  note      text check (char_length(note) <= 40),   -- 한 줄 소개(휴대폰에서 2줄 안에 다 보이는 길이)
  big_cover boolean not null default false,         -- 책육아 글 '표지 크게'
  primary key (post_id, book_id)
);

create index if not exists news_post_books_book_idx on public.news_post_books (book_id);

-- ---------- 3) 권한(RLS) ----------
alter table public.news_posts enable row level security;
alter table public.news_post_books enable row level security;

drop policy if exists news_posts_select on public.news_posts;
drop policy if exists news_posts_write_operator on public.news_posts;
create policy news_posts_select on public.news_posts for select
  using (
    hidden_at is null
    or exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator)
  );
create policy news_posts_write_operator on public.news_posts for all
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator))
  with check (exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator));

drop policy if exists news_post_books_select on public.news_post_books;
drop policy if exists news_post_books_write_operator on public.news_post_books;
-- 숨긴 글의 책 연결은 운영자만 (글과 공개 범위를 맞춤)
create policy news_post_books_select on public.news_post_books for select
  using (exists (select 1 from public.news_posts p where p.id = post_id));
create policy news_post_books_write_operator on public.news_post_books for all
  using (exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator))
  with check (exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator));

-- ---------- 4) 사진 저장 공간 news-images ----------
-- 운영자가 직접 올린 사진만(외부 이미지는 복사하지 않음). 읽기는 모두, 올리기·지우기는 운영자만.
insert into storage.buckets (id, name, public)
values ('news-images', 'news-images', true)
on conflict (id) do nothing;

drop policy if exists news_images_select on storage.objects;
drop policy if exists news_images_insert_operator on storage.objects;
drop policy if exists news_images_delete_operator on storage.objects;
create policy news_images_select on storage.objects
  for select
  using (bucket_id = 'news-images');
create policy news_images_insert_operator on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'news-images'
    and exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator)
  );
create policy news_images_delete_operator on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'news-images'
    and exists (select 1 from public.users u where u.id = auth.uid() and u.is_operator)
  );

-- ---------- 확인 ----------
-- select count(*) from public.news_posts;        -- 0
-- select count(*) from public.news_post_books;   -- 0
-- select id, public from storage.buckets where id = 'news-images';  -- news-images | true
