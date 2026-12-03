-- 읽고 싶은 책 '추천이유' 메모 칸 (2026.11.20, service-record 요청 · 운영자 승인)
-- 저장(bookmarks) 1행 = 사용자 1명이 책 1권을 담은 것. memo = 담은 사람만 보는 짧은 메모(최대 200자).
-- NULL = 메모 없음. 기존 행은 그대로 NULL.
-- 권한: 기존 bookmarks_own / bookmarks_all_own(본인만 읽기·쓰기)으로 충분 → 새 정책 없음.
-- 탈퇴(delete_my_account)는 bookmarks 행을 통째로 지우므로 변경 없음. users 표가 아니라 hide_kakao_id.sql과 무관.
-- 추가만 하는 변경: 저장 수 트리거(trg_bookmarks_count, INSERT/DELETE만)·피드 뷰 영향 없음.
alter table public.bookmarks
  add column if not exists memo text
  check (memo is null or char_length(memo) <= 200);

-- API(PostgREST)가 새 칸을 바로 알아보게
notify pgrst, 'reload schema';

-- 확인용:
-- select column_name, data_type, is_nullable from information_schema.columns
--  where table_schema = 'public' and table_name = 'bookmarks' and column_name = 'memo';
