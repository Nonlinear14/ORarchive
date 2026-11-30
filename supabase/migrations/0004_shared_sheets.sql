-- =============================================================================
-- ORarchive · 0004_shared_sheets (2026-11-30, 4-4 캐릭터 시트 공유)
--
-- 캐릭터의 한 룰 · 한 버전을 링크로 공유한다. 공유한 순간의 사본(인적사항 + 그 버전의 시트 + 룰 틀)을
-- payload 에 통째로 저장하고, "지금 내용으로 바꾸기"를 누를 때만 바뀐다.
-- 비로그인은 표를 직접 읽지 못하고, 링크 id 를 아는 경우에만 get_shared_sheet(id) 로 한 건을 본다
-- (공유 목록을 훑어볼 수 없음). 캐릭터 문서를 지우면 공유도 함께 지워진다.
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다.
-- =============================================================================

create table if not exists public.shared_sheets (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id  uuid not null references public.documents (id) on delete cascade,
  sheet_id     text not null,
  version_id   text not null,
  payload      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint shared_sheets_payload_is_object check (jsonb_typeof(payload) = 'object'),
  constraint shared_sheets_ids_length check (char_length(sheet_id) between 1 and 100 and char_length(version_id) between 1 and 100),
  -- 인적사항(저널 포함) + 룰 틀 + 값을 합쳐 3MB 까지
  constraint shared_sheets_size check (octet_length(payload::text) <= 3145728),
  -- 버전마다 링크 하나
  constraint shared_sheets_one_per_version unique (owner_id, document_id, sheet_id, version_id)
);

create index if not exists shared_sheets_document_idx on public.shared_sheets (document_id);

drop trigger if exists shared_sheets_touch_updated_at on public.shared_sheets;
create trigger shared_sheets_touch_updated_at
  before update on public.shared_sheets
  for each row execute function public.touch_updated_at();

alter table public.shared_sheets enable row level security;

drop policy if exists "shared_sheets: owner select" on public.shared_sheets;
create policy "shared_sheets: owner select" on public.shared_sheets
  for select to authenticated
  using (owner_id = (select auth.uid()));

-- 내 문서에만 공유를 만든다
drop policy if exists "shared_sheets: owner insert" on public.shared_sheets;
create policy "shared_sheets: owner insert" on public.shared_sheets
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.documents d
      where d.id = document_id and d.owner_id = (select auth.uid()) and d.type = 'character' and d.deleted_at is null
    )
  );

drop policy if exists "shared_sheets: owner update" on public.shared_sheets;
create policy "shared_sheets: owner update" on public.shared_sheets
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

drop policy if exists "shared_sheets: owner delete" on public.shared_sheets;
create policy "shared_sheets: owner delete" on public.shared_sheets
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- 계정마다 공유는 100개까지
create or replace function public.shared_sheets_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.shared_sheets where owner_id = new.owner_id) >= 100 then
    raise exception 'shared sheet limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists shared_sheets_limit on public.shared_sheets;
create trigger shared_sheets_limit
  before insert on public.shared_sheets
  for each row execute function public.shared_sheets_limit();

-- 링크로 보기 (비로그인 포함): id 를 아는 한 건만, 주인 정보 없이. 캐릭터가 휴지통에 있으면 보이지 않음
create or replace function public.get_shared_sheet(share_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('payload', s.payload, 'updated_at', s.updated_at)
  from public.shared_sheets s
  join public.documents d on d.id = s.document_id
  where s.id = share_id and d.deleted_at is null
$$;

revoke all on table public.shared_sheets from anon;
grant select, insert, update, delete on table public.shared_sheets to authenticated;
revoke execute on function public.shared_sheets_limit() from public, anon, authenticated;
revoke execute on function public.get_shared_sheet(uuid) from public;
grant execute on function public.get_shared_sheet(uuid) to anon, authenticated;
