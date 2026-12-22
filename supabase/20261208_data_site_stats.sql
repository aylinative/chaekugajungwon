-- 홈 숫자 띠용 사이트 집계 함수 get_site_stats() (2026.12.08, home-stats Step 1)
-- ✅ 운영 DB에 적용 완료(2026.12.08, service-record 탭이 운영자 지시로 실행) — 이 파일은 기록 보관용.
-- 코드: service-record 탭 src/lib/siteStats.ts getSiteStats() — 오늘 날짜(KST)를 캐시 키로 하루 1회 집계.
--
-- 숫자 정의(운영자 결정 2026.12.08):
--   '어제까지' = 오늘 0시(KST) 전까지
--   record_count      책육아 기록 — 지운(숨긴, hidden_at) 기록 제외. 운영자·테스트 계정 포함. 나만 보기 일기 기록도 포함(일기 글만 숨김)
--   book_count        기록된 그림책 — 위 기록이 1개 이상인 책(큐레이션만 된 책 제외)
--   member_count      함께하는 양육자 — 가입자 전체(탈퇴 계정은 DB에서 삭제돼 자동 제외). 지금은 화면에 안 씀(500명 이상부터)
--   week_record_count 어제까지 최근 7일 새 기록 — 지금은 집계만
--   as_of             기준 시각(오늘 0시 KST)
-- 적용 시점 값: 578 · 493 · 229 · 103
--
-- 게스트도 부를 수 있게 security definer(숫자만 돌려줌, 개인 정보 없음).

create or replace function public.get_site_stats()
returns json
language sql
stable
security definer
set search_path = public
as $$
  with c as (
    select (date_trunc('day', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul') as t
  )
  select json_build_object(
    'record_count',      (select count(*) from posts p, c where p.hidden_at is null and p.created_at < c.t),
    'book_count',        (select count(distinct p.book_id) from posts p, c where p.hidden_at is null and p.created_at < c.t),
    'member_count',      (select count(*) from users u, c where u.created_at < c.t),
    'week_record_count', (select count(*) from posts p, c where p.hidden_at is null
                            and p.created_at >= c.t - interval '7 days' and p.created_at < c.t),
    'as_of',             (select t from c)
  );
$$;

revoke all on function public.get_site_stats() from public;
grant execute on function public.get_site_stats() to anon, authenticated;

-- 확인: select public.get_site_stats();
-- 되돌리기(코드가 이 함수를 안 쓸 때만): drop function if exists public.get_site_stats();
