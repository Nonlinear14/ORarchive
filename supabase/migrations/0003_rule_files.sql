-- =============================================================================
-- ORarchive · 0003_rule_files (2026-11-29, 4-2 캐릭터 시트 룰 파일)
--
-- 사용자가 올린 룰 파일(암호 ZIP 을 브라우저에서 풀고 검사 · 정리한 결과)을 계정별로 보관한다.
-- 암호와 ZIP 원본은 저장하지 않는다. 캐릭터 시트 값은 documents.content.sheets 에 있고
-- 이 표의 행을 지워도 캐릭터 값은 남는다.
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다.
-- 접근: 본인 행만 (RLS). 비로그인(anon)은 아무것도 못 한다.
-- =============================================================================

create table if not exists public.rule_files (
  id            uuid primary key default gen_random_uuid(),
  owner_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rule_key      text not null,
  name          text not null,
  file_version  integer not null default 1,
  color         integer not null default 1,
  manifest      jsonb not null default '{}'::jsonb,
  template      text not null default '',
  styles        text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint rule_files_key_format check (rule_key ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  constraint rule_files_name_length check (char_length(btrim(name)) between 1 and 60),
  constraint rule_files_version_range check (file_version between 1 and 100000),
  constraint rule_files_color_range check (color between 1 and 8),
  constraint rule_files_manifest_is_object check (jsonb_typeof(manifest) = 'object'),
  -- 틀 · CSS · 설정을 합쳐 3MB 까지 (ZIP 은 1MB 까지 받지만 이미지는 data URI 로 늘어난다)
  constraint rule_files_size check (
    octet_length(template) + octet_length(styles) + octet_length(manifest::text) <= 3145728
  ),
  constraint rule_files_owner_key unique (owner_id, rule_key)
);

drop trigger if exists rule_files_touch_updated_at on public.rule_files;
create trigger rule_files_touch_updated_at
  before update on public.rule_files
  for each row execute function public.touch_updated_at();

alter table public.rule_files enable row level security;

drop policy if exists "rule_files: owner select" on public.rule_files;
create policy "rule_files: owner select" on public.rule_files
  for select to authenticated
  using (owner_id = (select auth.uid()));

drop policy if exists "rule_files: owner insert" on public.rule_files;
create policy "rule_files: owner insert" on public.rule_files
  for insert to authenticated
  with check (owner_id = (select auth.uid()));

drop policy if exists "rule_files: owner update" on public.rule_files;
create policy "rule_files: owner update" on public.rule_files
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "rule_files: owner delete" on public.rule_files;
create policy "rule_files: owner delete" on public.rule_files
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- 계정마다 룰 파일은 50개까지
create or replace function public.rule_files_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.rule_files where owner_id = new.owner_id) >= 50 then
    raise exception 'rule file limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists rule_files_limit on public.rule_files;
create trigger rule_files_limit
  before insert on public.rule_files
  for each row execute function public.rule_files_limit();

revoke all on table public.rule_files from anon;
grant select, insert, update, delete on table public.rule_files to authenticated;
revoke execute on function public.rule_files_limit() from public, anon, authenticated;
