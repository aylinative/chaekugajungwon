-- 큐레이션 책을 홈 집계 뷰(book_feed_cards)에 넣기 (2026.12.08 운영자) — ⚠️ 배포 때 적용
-- 적용하는 순간 홈에 큐레이션 책이 나타난다 → service-record 탭 화면 코드(기록 있는 책 먼저·기록 0개 카드 표시)와 함께.
-- 먼저 20261208_data_curation_books.sql(표·칸)이 적용돼 있어야 한다.
--
-- 바뀌는 것(칸 이름·순서·형식은 그대로 + 끝에 is_curated 추가 — 앱은 칸을 지정해 읽어 안전):
--   · 대상: 반응 2 이상 기록이 있는 책(기존) + 그런 기록이 없지만 운영자 추천 시기와 운영자 주제가 있는 책(큐레이션)
--   · group_post_counts: 기록 있는 책 = 기존 / 큐레이션 = 운영자 추천 시기마다 0 (섹션 배치용, 시기 기록 수엔 안 더해짐)
--   · density: 기록 있는 책 = 기존(최빈값, 없으면 0) / 큐레이션 = 운영자 글밥량(없으면 0)
--   · latest_created_at: 큐레이션은 1970-01-01 — '최근 3일 새 기록'으로 앞에 뜨지 않게
--   · op_topics·op_categories·op_slugs: 기록 주제(기존 순서) 뒤에 운영자 주제(book_topics)를 덧붙임 — 기록 있는 책도
--   · is_curated: 반응 2 이상 기록이 없는 큐레이션 행이면 true
-- 뷰 옵션 security_invoker(RLS 유지)는 그대로.

create or replace view public.book_feed_cards
with (security_invoker = true) as
select
  b.id as book_id,
  b.book_key,
  b.title,
  b.cover_image_url,
  b.published_date,
  coalesce(b.bookmark_count, 0) as bookmark_count,
  coalesce(b.is_board_book, false) as is_board_book,
  s.record_count,
  s.recommend_count,
  s.reaction,
  case when s.has_rec then coalesce(s.density_raw, 0)                      -- 기록 있는 책: 기존 그대로
       else coalesce(b.operator_density::integer, s.density_raw, 0) end as density,  -- 큐레이션: 운영자 값
  coalesce(s.latest_created_at, '1970-01-01T00:00:00Z'::timestamptz) as latest_created_at,
  case when s.has_rec then s.group_post_counts
       else coalesce((select jsonb_object_agg(g, 0) from unnest(b.operator_groups) g), '{}'::jsonb)
  end as group_post_counts,
  s.op_topics || coalesce((
      select array_agg(ot.name order by ot.sort_order nulls last, ot.name)
        from public.book_topics bt join public.operator_tags ot on ot.id = bt.tag_id
       where bt.book_id = b.id and not (ot.name = any(s.op_topics))), '{}'::character varying[]) as op_topics,
  s.op_categories || coalesce((
      select array_agg(distinct ot.tag_category)
        from public.book_topics bt join public.operator_tags ot on ot.id = bt.tag_id
       where bt.book_id = b.id and ot.tag_category is not null
         and not (ot.tag_category = any(s.op_categories))), '{}'::character varying[]) as op_categories,
  s.custom_topics,
  s.op_slugs || coalesce((
      select array_agg(ot.slug::text order by ot.sort_order nulls last, ot.name)
        from public.book_topics bt join public.operator_tags ot on ot.id = bt.tag_id
       where bt.book_id = b.id and ot.slug is not null and not (ot.slug::text = any(s.op_slugs))), '{}'::text[]) as op_slugs,
  not s.has_rec as is_curated
from public.books b
cross join lateral (
  select
    exists (select 1 from public.posts p
             where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2) as has_rec,
    (select count(*)::integer from public.posts p
      where p.book_id = b.id and p.hidden_at is null) as record_count,
    (select count(*)::integer from public.likes l where l.book_id = b.id) as recommend_count,
    (select p.child_reaction from public.posts p
      where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2
      group by p.child_reaction order by count(*) desc, p.child_reaction desc limit 1) as reaction,
    (select p.text_density::integer from public.posts p
      where p.book_id = b.id and p.hidden_at is null and p.text_density is not null
      group by p.text_density order by count(*) desc, p.text_density desc limit 1) as density_raw,
    (select max(p.created_at) from public.posts p
      where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2) as latest_created_at,
    coalesce((select jsonb_object_agg(t.group_name, t.c) from (
        select pg.group_name, count(*)::integer as c
          from public.posts p join public.post_groups pg on pg.post_id = p.id
         where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2
         group by pg.group_name) t), '{}'::jsonb) as group_post_counts,
    coalesce((select array_agg(t.name order by t.last_seen desc, t.first_seq) from (
        select distinct on (ot.name) ot.name, p.created_at as last_seen, pt.seq as first_seq
          from public.posts p join public.post_tags pt on pt.post_id = p.id
          join public.operator_tags ot on ot.id = pt.tag_id
         where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2 and pt.is_operator_tag
         order by ot.name, p.created_at desc, pt.seq) t), '{}'::character varying[]) as op_topics,
    coalesce((select array_agg(distinct ot.tag_category)
          from public.posts p join public.post_tags pt on pt.post_id = p.id
          join public.operator_tags ot on ot.id = pt.tag_id
         where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2 and pt.is_operator_tag
           and ot.tag_category is not null), '{}'::character varying[]) as op_categories,
    coalesce((select array_agg(t.custom_tag order by t.last_seen desc, t.first_seq) from (
        select distinct on (pt.custom_tag) pt.custom_tag, p.created_at as last_seen, pt.seq as first_seq
          from public.posts p join public.post_tags pt on pt.post_id = p.id
         where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2
           and not pt.is_operator_tag and pt.custom_tag is not null
         order by pt.custom_tag, p.created_at desc, pt.seq) t), '{}'::character varying[]) as custom_topics,
    coalesce((select array_agg(t.slug order by t.last_seen desc, t.first_seq) from (
        select distinct on (ot.slug) ot.slug::text as slug, p.created_at as last_seen, pt.seq as first_seq
          from public.posts p join public.post_tags pt on pt.post_id = p.id
          join public.operator_tags ot on ot.id = pt.tag_id
         where p.book_id = b.id and p.hidden_at is null and p.child_reaction >= 2 and pt.is_operator_tag
           and ot.slug is not null
         order by ot.slug, p.created_at desc, pt.seq) t), '{}'::text[]) as op_slugs
) s
where s.has_rec
   or (cardinality(b.operator_groups) > 0
       and exists (select 1 from public.book_topics bt where bt.book_id = b.id and bt.added_by_role = 'operator'));

notify pgrst, 'reload schema';

-- 되돌리기: 이 파일 적용 전 정의(supabase/taxonomy_v2_migration.sql의 book_feed_cards, is_curated 칸 없음)로 되돌리려면
--   drop view public.book_feed_cards; 후 그 정의로 create view (create or replace로는 끝 칸 삭제 불가).
