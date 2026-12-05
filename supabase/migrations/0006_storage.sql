-- =============================================================================
-- ORarchive · 0006_storage (2026-12-05, 계정 설정 개편)
--
-- 1) 내 클라우드 공간: 계정당 50MB (문서 · 룰 파일 · 공유 사본 크기의 합, 휴지통 포함)
--    - storage_usage 표에 계정마다 쓰는 바이트를 늘 맞춰 둔다 (쓰기 · 지우기 때 차이만 더함 — 저장할 때마다 전부 다시 세지 않음)
--    - 50MB 를 넘게 되는 저장(새로 만들기 · 크기가 커지는 수정)은 오류 ORQ01 로 막는다.
--      크기가 같거나 줄어드는 수정 · 지우기는 언제나 된다 (가득 차도 정리할 수 있게)
--    - my_storage_usage(detail) : 내 사용량 (detail = true 면 종류별로 — 계정 설정 화면에서만)
-- 2) 휴지통 비우기: empty_my_trash() — 지운 문서(deleted_at 있음)를 영구히 지운다
-- 3) profiles.prefs : 계정에 남기는 화면 설정 (화면 색 — 다른 기기에서도 같은 색)
--    · sampleSeeded(핸드아웃 샘플을 한 번 넣었음 — 휴지통을 비워도 샘플이 다시 생기지 않게)
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다 (사용량은 다시 센다).
-- =============================================================================

-- 3) 화면 설정 ------------------------------------------------------------------
alter table public.profiles add column if not exists prefs jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_prefs_size;
alter table public.profiles
  add constraint profiles_prefs_size check (jsonb_typeof(prefs) = 'object' and octet_length(prefs::text) <= 4096);

-- 1) 사용량 -------------------------------------------------------------------
create table if not exists public.storage_usage (
  owner_id    uuid primary key references auth.users (id) on delete cascade,
  bytes       bigint not null default 0,
  updated_at  timestamptz not null default now()
);

alter table public.storage_usage enable row level security;
drop policy if exists "storage_usage: owner select" on public.storage_usage;
create policy "storage_usage: owner select" on public.storage_usage
  for select to authenticated
  using (owner_id = (select auth.uid()));
-- 쓰기는 아래 트리거(security definer)만
revoke all on table public.storage_usage from anon, authenticated;
grant select on table public.storage_usage to authenticated;

-- 행 하나의 크기
create or replace function public.row_storage_bytes(tbl text, r jsonb)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select case tbl
    when 'documents' then octet_length(coalesce(r -> 'content', '{}'::jsonb)::text)
    when 'rule_files' then octet_length(coalesce(r -> 'manifest', '{}'::jsonb)::text)
      + octet_length(coalesce(r ->> 'template', '')) + octet_length(coalesce(r ->> 'styles', ''))
    when 'shared_sheets' then octet_length(coalesce(r -> 'payload', '{}'::jsonb)::text)
    else 0
  end::bigint
$$;

create or replace function public.track_storage()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  quota constant bigint := 52428800; -- 50MB
  old_size bigint := 0;
  new_size bigint := 0;
  uid uuid;
  used bigint;
begin
  if tg_op in ('UPDATE', 'DELETE') then
    old_size := public.row_storage_bytes(tg_table_name, to_jsonb(old));
    uid := old.owner_id;
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    new_size := public.row_storage_bytes(tg_table_name, to_jsonb(new));
    uid := new.owner_id;
  end if;

  if uid is not null and new_size > old_size then
    insert into public.storage_usage as u (owner_id, bytes)
    values (uid, new_size - old_size)
    on conflict (owner_id) do update
      set bytes = u.bytes + (new_size - old_size), updated_at = now()
    returning bytes into used;
    if used > quota then
      raise exception 'storage quota exceeded' using errcode = 'ORQ01';
    end if;
  elsif uid is not null and new_size < old_size then
    -- 줄어들 때는 있는 행만 고친다 (계정 삭제로 행이 함께 지워지는 중에도 새 행을 만들지 않게)
    update public.storage_usage
      set bytes = greatest(bytes - (old_size - new_size), 0), updated_at = now()
      where owner_id = uid;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke execute on function public.track_storage() from public, anon, authenticated;

drop trigger if exists documents_storage on public.documents;
create trigger documents_storage
  before insert or update or delete on public.documents
  for each row execute function public.track_storage();
drop trigger if exists rule_files_storage on public.rule_files;
create trigger rule_files_storage
  before insert or update or delete on public.rule_files
  for each row execute function public.track_storage();
drop trigger if exists shared_sheets_storage on public.shared_sheets;
create trigger shared_sheets_storage
  before insert or update or delete on public.shared_sheets
  for each row execute function public.track_storage();

-- 지금 있는 행으로 다시 센다 (다시 실행해도 맞는 값)
insert into public.storage_usage (owner_id, bytes)
select owner_id, sum(bytes)::bigint from (
  select owner_id, public.row_storage_bytes('documents', to_jsonb(d)) as bytes from public.documents d
  union all
  select owner_id, public.row_storage_bytes('rule_files', to_jsonb(r)) from public.rule_files r
  union all
  select owner_id, public.row_storage_bytes('shared_sheets', to_jsonb(s)) from public.shared_sheets s
) t
group by owner_id
on conflict (owner_id) do update set bytes = excluded.bytes, updated_at = now();

-- 내 사용량 (본인 행만 — security invoker, RLS 를 따른다)
create or replace function public.my_storage_usage(detail boolean default false)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'limit', 52428800,
    'used', coalesce((select bytes from public.storage_usage where owner_id = (select auth.uid())), 0),
    'detail', case when detail then jsonb_build_object(
      'character', coalesce((select sum(octet_length(content::text)) from public.documents where owner_id = (select auth.uid()) and deleted_at is null and type = 'character'), 0),
      'log', coalesce((select sum(octet_length(content::text)) from public.documents where owner_id = (select auth.uid()) and deleted_at is null and type = 'log'), 0),
      'handout', coalesce((select sum(octet_length(content::text)) from public.documents where owner_id = (select auth.uid()) and deleted_at is null and type = 'handout'), 0),
      'roll20code', coalesce((select sum(octet_length(content::text)) from public.documents where owner_id = (select auth.uid()) and deleted_at is null and type = 'roll20code'), 0),
      'trash', coalesce((select sum(octet_length(content::text)) from public.documents where owner_id = (select auth.uid()) and deleted_at is not null), 0),
      'trashCount', (select count(*) from public.documents where owner_id = (select auth.uid()) and deleted_at is not null),
      'rules', coalesce((select sum(public.row_storage_bytes('rule_files', to_jsonb(r))) from public.rule_files r where owner_id = (select auth.uid())), 0),
      'shares', coalesce((select sum(octet_length(payload::text)) from public.shared_sheets where owner_id = (select auth.uid())), 0)
    ) else null end
  )
$$;
revoke execute on function public.my_storage_usage(boolean) from public, anon;
grant execute on function public.my_storage_usage(boolean) to authenticated;

-- 2) 휴지통 비우기 ----------------------------------------------------------------
create or replace function public.empty_my_trash()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  removed integer;
begin
  -- 핸드아웃을 만든 적이 있으면 표시해 둔다 (휴지통을 비워도 핸드아웃 샘플이 다시 생기지 않게)
  if exists (select 1 from public.documents where owner_id = (select auth.uid()) and type = 'handout') then
    update public.profiles set prefs = prefs || '{"sampleSeeded": true}'::jsonb where id = (select auth.uid());
  end if;
  delete from public.documents where owner_id = (select auth.uid()) and deleted_at is not null;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
revoke execute on function public.empty_my_trash() from public, anon;
grant execute on function public.empty_my_trash() to authenticated;
