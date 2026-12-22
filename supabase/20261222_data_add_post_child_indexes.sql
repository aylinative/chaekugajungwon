-- 속도 개선: 기록에 딸린 표(post_tags·post_images)에 post_id 인덱스 추가 (2026.12.22 data 탭)
-- 원인: post_tags에 post_id 인덱스가 없어 홈 집계 뷰(book_feed_cards)가 책마다 post_tags 전체(1,313행)를 3번씩 훑음
--   → 뷰 한 번에 약 0.82초, DB 전체 시간의 대부분(pg_stat_statements 1위).
-- 시험(트랜잭션 후 되돌림): post_tags(post_id) 인덱스만으로 0.83초 → 0.12초.
-- post_images도 post_id 인덱스가 없어 기록 상세·책 페이지 사진 조회에 같이 추가.
-- 추가만 하는 변경: 데이터·화면 변화 없음. 표가 작아 잠금 시간은 순간(1초 미만).

create index if not exists idx_post_tags_post_id on public.post_tags(post_id);
create index if not exists idx_post_images_post_id on public.post_images(post_id);
analyze public.post_tags;
analyze public.post_images;

-- 되돌리기:
-- drop index if exists public.idx_post_tags_post_id; drop index if exists public.idx_post_images_post_id;
