-- =============================================================================
-- ORarchive · 0007_access (2026-12-05, 비공개 운영 — 이용 암호)
--
-- 아는 사람에게만 공유하는 비공개 운영. 모두 같은 이용 암호 하나.
-- - 정답은 저장소에 넣지 않고 app_access.code_hash 에 bcrypt 해시로만 둔다 (관리자가 SQL Editor 에서 정함).
-- - check_access_code(code) : 맞는지 확인 (비로그인도 — 로그인 화면 앞의 암호 화면)
-- - redeem_access_code(code) : 맞으면 내 계정을 "통과"(profiles.access_granted)로
-- - 통과하지 않은 계정은 문서 · 프로젝트 · 룰 파일 · 공유를 읽거나 쓸 수 없다 (restrictive 정책)
-- - 이 마이그레이션을 처음 실행할 때 이미 있는 계정은 모두 통과로 둔다
-- - 사용자가 직접 통과 표시를 바꾸지 못하게 profiles 는 닉네임 · 사진 · 화면 설정만 고칠 수 있다
-- - 공유 페이지(get_shared_sheet) · 약관은 그대로 누구나
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다(이미 있는 계정 통과 처리는 처음 한 번만).
-- 이어서 이용 암호를 정한다 (따옴표 안만 바꿔서):
--   update public.app_access set code_hash = extensions.crypt('여기에 암호', extensions.gen_salt('bf', 10));
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- 정답 (한 행만)
create table if not exists public.app_access (
  id         boolean primary key default true check (id),
  code_hash  text,
  updated_at timestamptz not null default now()
);
insert into public.app_access (id) values (true) on conflict (id) do nothing;
alter table public.app_access enable row level security;
-- 정책 없음 = 아무도 직접 읽지 못함 (아래 함수만)
revoke all on table public.app_access from anon, authenticated;

-- 통과 표시 (처음 실행할 때만 이미 있는 계정을 통과로)
do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'access_granted'
  ) then
    alter table public.profiles add column access_granted boolean not null default false;
    update public.profiles set access_granted = true;
  end if;
end;
$$;

-- 사용자가 고칠 수 있는 칸만 (통과 표시는 아래 함수만 바꾼다)
revoke insert, update on table public.profiles from authenticated;
grant insert (id, nickname, avatar_url) on table public.profiles to authenticated;
grant update (nickname, avatar_url, prefs) on table public.profiles to authenticated;

create or replace function public.has_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select access_granted from public.profiles where id = (select auth.uid())), false)
$$;
revoke execute on function public.has_access() from public, anon;
grant execute on function public.has_access() to authenticated;

create or replace function public.check_access_code(code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_access
    where code_hash is not null and length(coalesce(code, '')) between 1 and 200
      and code_hash = extensions.crypt(code, code_hash)
  )
$$;
revoke execute on function public.check_access_code(text) from public;
grant execute on function public.check_access_code(text) to anon, authenticated;

create or replace function public.redeem_access_code(code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.check_access_code(code) then
    return false;
  end if;
  insert into public.profiles (id, access_granted) values ((select auth.uid()), true)
  on conflict (id) do update set access_granted = true;
  return true;
end;
$$;
revoke execute on function public.redeem_access_code(text) from public, anon;
grant execute on function public.redeem_access_code(text) to authenticated;

-- 통과하지 않은 계정은 데이터에 손대지 못한다 (기존 본인 행 정책과 AND)
drop policy if exists "access: documents" on public.documents;
create policy "access: documents" on public.documents
  as restrictive for all to authenticated
  using ((select public.has_access())) with check ((select public.has_access()));
drop policy if exists "access: projects" on public.projects;
create policy "access: projects" on public.projects
  as restrictive for all to authenticated
  using ((select public.has_access())) with check ((select public.has_access()));
drop policy if exists "access: rule_files" on public.rule_files;
create policy "access: rule_files" on public.rule_files
  as restrictive for all to authenticated
  using ((select public.has_access())) with check ((select public.has_access()));
drop policy if exists "access: shared_sheets" on public.shared_sheets;
create policy "access: shared_sheets" on public.shared_sheets
  as restrictive for all to authenticated
  using ((select public.has_access())) with check ((select public.has_access()));
