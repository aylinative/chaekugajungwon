-- 책 소개 저장 칸 (2026.11.18, 예스24 전환 준비 — docs/worklog/service-record.md [요청→data] 1번)
-- 예스24 검색 결과의 책 소개(contentDetail.bookIntroduction, HTML 제거)를 저장한다.
-- 길이 제한(최대 2,000자)은 코드(lib/bookUpsert cleanDescription)에서 잘라 저장 — DB 제약은 두지 않는다.
-- NULL = 소개 없음(카카오 시절 책·소개 없는 책). 기존 행은 그대로 NULL.
-- 추가만 하는 변경: 기존 컬럼·뷰·RLS(books 누구나 읽기 정책)·hide_kakao_id.sql(users 전용) 영향 없음.
-- 코드는 칸이 없어도 동작(PGRST204면 빼고 저장)하므로 배포 순서와 무관하게 실행 가능.
ALTER TABLE books ADD COLUMN IF NOT EXISTS description text;

-- API(PostgREST)가 새 칸을 바로 알아보게 스키마 캐시 새로고침
NOTIFY pgrst, 'reload schema';

-- 확인용:
-- select column_name, data_type, is_nullable from information_schema.columns
--  where table_name = 'books' and column_name = 'description';

-- 되돌리기(필요할 때만, 모든 브랜치가 이 칸을 안 쓸 때):
-- ALTER TABLE books DROP COLUMN IF EXISTS description;
