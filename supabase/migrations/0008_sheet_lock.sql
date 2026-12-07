-- =============================================================================
-- ORarchive · 0008_sheet_lock (2026-12-07, 캐릭터 시트 새로 만들기 잠시 막기)
--
-- - profiles.is_admin : 관리자 표시 (기본 false). 사용자가 직접 바꿀 수 없다
--   (0007 에서 profiles 는 닉네임 · 사진 · 화면 설정 칸만 고칠 수 있게 해 둠).
-- - app_settings.sheet_creation_locked : 켜면 관리자가 아닌 계정은
--   새 룰의 시트 만들기 · 버전 복사(사본) · 시나리오 기록의 "시트에 반영"(새 버전)을 할 수 없다.
--   이미 있는 시트의 수정 · 버전 지우기 · 시트 지우기 · 공유 · 코코포 복사는 그대로.
--   화면에서만 막는다 (시트는 캐릭터 문서 JSON 안에 있음).
-- - my_sheet_policy() : { locked, admin } — 화면이 읽는 값
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다 (잠금 값 · 관리자 표시는 처음 한 번만 정함).
-- 이어서 관리자 계정을 켠다 (따옴표 안에 내 계정 id — Authentication > Users 의 User UID):
--   update public.profiles set is_admin = true where id = '여기에 계정 id';
-- 잠금 풀기 / 다시 잠그기:
--   update public.app_settings set sheet_creation_locked = false;   -- 풀기
--   update public.app_settings set sheet_creation_locked = true;    -- 잠그기
-- =============================================================================

-- 관리자 표시 (처음 실행할 때만 칸을 만듦 — 이미 켠 관리자는 그대로)
alter table public.profiles add column if not exists is_admin boolean not null default false;

-- 사이트 설정 (한 행만)
create table if not exists public.app_settings (
  id                    boolean primary key default true check (id),
  sheet_creation_locked boolean not null default true,
  updated_at            timestamptz not null default now()
);
insert into public.app_settings (id) values (true) on conflict (id) do nothing;
alter table public.app_settings enable row level security;
-- 정책 없음 = 아무도 직접 읽거나 쓰지 못함 (아래 함수만)
revoke all on table public.app_settings from anon, authenticated;

create or replace function public.my_sheet_policy()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'locked', coalesce((select sheet_creation_locked from public.app_settings where id), false),
    'admin',  coalesce((select is_admin from public.profiles where id = (select auth.uid())), false)
  )
$$;
revoke execute on function public.my_sheet_policy() from public, anon;
grant execute on function public.my_sheet_policy() to authenticated;
