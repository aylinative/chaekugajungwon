-- 같은 책 두 행 통합: 『사과가 쿵』 (2026.11.20, service-record 요청 · 운영자 요청)
--   남길 책 keep = 9bf2482f-c82b-40fe-9f44-eb2b77a26ed2 (book_key 9788943302344, '사과가 쿵',  2009-08-31)
--   지울 책 drop = 9a079edc-bb8e-41ed-a656-15e9e5ae5291 (book_key 9788943306090, '사과가 쿵!', 2009-06-20)
-- books를 참조하는 곳(외래키 전수 조회 2026.11.20): posts(제약 없음) · likes(CASCADE) · bookmarks(CASCADE) · topic_suggestions(SET NULL)
--   → CASCADE로 지워지기 전에 전부 keep으로 옮긴다.
-- 실행 전 상태(2026.11.20 조회):
--   posts  drop 2건(보임 1 · 작성자 삭제 1) / keep 8건
--   likes  drop 0건 / keep 2건
--   bookmarks drop 1건 — 그 사용자는 keep에 이미 기록이 있음 → 옮기지 않고 삭제(기록한 책은 저장 불가 규칙)
--   topic_suggestions 0건
-- 저장 수(books.bookmark_count)는 트리거(INSERT/DELETE)가 맞춘다 → bookmarks는 update가 아니라 insert+delete로 옮긴다.
-- 한 트랜잭션: 중간에 실패하면 아무것도 바뀌지 않는다.
begin;

do $$
begin
  if (select count(*) from books where id in ('9bf2482f-c82b-40fe-9f44-eb2b77a26ed2','9a079edc-bb8e-41ed-a656-15e9e5ae5291')) <> 2 then
    raise exception '두 책 중 하나가 없음 — 중단';
  end if;
end $$;

-- 1) 나도 추천해요: 같은 사람이 양쪽에 있으면 시기 합집합으로 합침
insert into likes (user_id, book_id, group_names, created_at)
select user_id, '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2', group_names, created_at
  from likes where book_id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291'
on conflict (user_id, book_id) do update
  set group_names = array(select distinct g from unnest(likes.group_names || excluded.group_names) g);
delete from likes where book_id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291';

-- 2) 저장: keep에 이미 저장했거나 기록(drop에서 옮겨 올 기록 포함)이 있는 사람은 옮기지 않음
insert into bookmarks (user_id, book_id, created_at)
select b.user_id, '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2', b.created_at
  from bookmarks b
 where b.book_id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291'
   and not exists (select 1 from posts p
                    where p.user_id = b.user_id and p.hidden_at is null
                      and p.book_id in ('9bf2482f-c82b-40fe-9f44-eb2b77a26ed2','9a079edc-bb8e-41ed-a656-15e9e5ae5291'))
on conflict (user_id, book_id) do nothing;
delete from bookmarks where book_id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291';

-- 3) 기록: 작성자가 삭제한 것(hidden_at)까지 전부 keep으로
update posts set book_id = '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2'
 where book_id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291';

-- 4) 주제 제안
update topic_suggestions set book_id = '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2'
 where book_id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291';

-- 5) 보드북 표시: 어느 한쪽이라도 보드북이면 보드북 (true를 false로 바꾸지 않음)
update books set is_board_book = true
 where id = '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2'
   and (select is_board_book from books where id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291');

-- 6) 지울 책 삭제 (남은 참조가 있으면 posts 외래키가 막아 전체 취소됨)
delete from books where id = '9a079edc-bb8e-41ed-a656-15e9e5ae5291';

-- 7) 저장 수가 실제와 맞는지 — 다르면 중단
do $$
declare c int; r int;
begin
  select bookmark_count into c from books where id = '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2';
  select count(*) into r from bookmarks where book_id = '9bf2482f-c82b-40fe-9f44-eb2b77a26ed2';
  if c <> r then raise exception '저장 수 불일치 (count % / 실제 %) — 중단', c, r; end if;
end $$;

commit;

-- 확인용:
-- select (select count(*) from posts where book_id='9bf2482f-c82b-40fe-9f44-eb2b77a26ed2' and hidden_at is null) visible_posts,
--        (select count(*) from likes where book_id='9bf2482f-c82b-40fe-9f44-eb2b77a26ed2') likes,
--        (select bookmark_count from books where id='9bf2482f-c82b-40fe-9f44-eb2b77a26ed2') bookmark_count,
--        (select count(*) from books where id='9a079edc-bb8e-41ed-a656-15e9e5ae5291') dropped_left;
