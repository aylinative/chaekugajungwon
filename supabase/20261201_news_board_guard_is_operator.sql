-- 운영자 권한 보호 (2026.12.01, news-board 탭 — 정원 소식 SQL 점검 중 발견)
--
-- 문제: users 테이블은 '본인 행 수정 가능'(users_update_self) 정책이 있고, anon·authenticated에
--       is_operator 열 INSERT·UPDATE 권한이 있으며, 이를 막는 트리거가 없다(2026.12.01 실제 DB에서 확인).
--       → 로그인한 사람 누구나 API로 자기 users.is_operator를 true로 바꿔 운영자가 될 수 있다.
--         (숨김·복구, 주제 태그 관리, 이용자 현황, 정원 소식 글쓰기 등 운영자 권한 전부)
-- 대응: 사이트(anon·authenticated)에서 오는 요청은 is_operator를 바꿀 수 없게 트리거로 막는다.
--       Supabase 관리 콘솔·SQL Editor(로그인 역할 없음)에서 운영자를 지정하는 기존 방식은 그대로 된다.
--       앱 코드는 is_operator를 쓰지 않는다(읽기만) → 기존 기능 영향 없음.

create or replace function public.guard_users_is_operator()
returns trigger
language plpgsql
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_operator := false;  -- 가입(행 생성) 때는 항상 일반 사용자
    elsif new.is_operator is distinct from old.is_operator then
      raise exception 'is_operator는 관리 콘솔에서만 바꿀 수 있어요' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_users_is_operator on public.users;
create trigger trg_guard_users_is_operator
  before insert or update on public.users
  for each row execute function public.guard_users_is_operator();

-- ---------- 확인 ----------
-- 1) 지금 운영자 목록이 예상과 같은지(이미 누가 스스로 바꿨는지) 확인
-- select id, nickname, created_at from public.users where is_operator;
-- 2) 트리거가 걸렸는지
-- select tgname from pg_trigger where tgrelid = 'public.users'::regclass and not tgisinternal;
