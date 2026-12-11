-- =============================================================================
-- ORarchive · 0009_sheet_closure (2026-12-11, 캐릭터 시트 닫기)
--
-- 0008 위에 서버 쪽 막기를 더한다. 0008 을 먼저 실행해야 한다 (is_admin · app_settings · my_sheet_policy).
--
-- 1) 공유 닫기 (관리자 포함 모두, 0008 스위치와 상관없이 늘)
--    - 공유 사본을 모두 지운다 (공간 사용량도 트리거로 함께 줄어듦)
--    - 새로 공유하거나 바꿀 수 없다 (insert · update 정책을 없앰 — 지우기 · 읽기는 그대로)
--    - get_shared_sheet 는 늘 null → 공유 페이지는 "공유가 끝났거나 없는 링크예요."
-- 2) 시트 닫기 (app_settings.sheet_creation_locked 가 켜져 있고 관리자가 아닐 때 — sheets_closed())
--    - 캐릭터 문서에 새 시트(룰) · 새 버전을 더할 수 없다 (문서 트리거, 오류 ORS01).
--      이미 있는 시트 · 버전의 값 수정 · 버전 이름 · 버전 지우기 · 시트 지우기는 그대로
--    - 룰 파일을 새로 등록하거나 바꿀 수 없다 (지우기는 그대로 — 계정 설정의 룰 파일 정리)
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다.
-- 시트 닫기 풀기 / 다시 닫기 (공유는 풀리지 않음):
--   update public.app_settings set sheet_creation_locked = false;   -- 풀기
--   update public.app_settings set sheet_creation_locked = true;    -- 닫기
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 시트가 닫혀 있나 (잠금이 켜져 있고 관리자가 아님)
-- ---------------------------------------------------------------------------
create or replace function public.sheets_closed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select sheet_creation_locked from public.app_settings where id), false)
     and not coalesce((select is_admin from public.profiles where id = (select auth.uid())), false)
$$;
revoke execute on function public.sheets_closed() from public, anon;
grant execute on function public.sheets_closed() to authenticated;

-- ---------------------------------------------------------------------------
-- 1) 공유 닫기
-- ---------------------------------------------------------------------------
drop policy if exists "shared_sheets: owner insert" on public.shared_sheets;
drop policy if exists "shared_sheets: owner update" on public.shared_sheets;
revoke insert, update on table public.shared_sheets from authenticated;

delete from public.shared_sheets;

create or replace function public.get_shared_sheet(share_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select null::jsonb
$$;
revoke execute on function public.get_shared_sheet(uuid) from public;
grant execute on function public.get_shared_sheet(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2) 룰 파일: 닫혀 있으면 새로 등록 · 바꾸기 불가 (읽기 · 지우기는 그대로)
-- ---------------------------------------------------------------------------
drop policy if exists "closure: rule_files insert" on public.rule_files;
create policy "closure: rule_files insert" on public.rule_files
  as restrictive for insert to authenticated
  with check (not (select public.sheets_closed()));
drop policy if exists "closure: rule_files update" on public.rule_files;
create policy "closure: rule_files update" on public.rule_files
  as restrictive for update to authenticated
  using (not (select public.sheets_closed())) with check (not (select public.sheets_closed()));

-- ---------------------------------------------------------------------------
-- 2) 캐릭터 문서: 닫혀 있으면 새 시트 · 새 버전을 더할 수 없음
--    sheets: [{ id, versions: [{ id, ... }], ... }] — 새 문서는 시트가 없어야 하고,
--    고칠 때는 예전에 없던 시트 id · (같은 시트 안) 버전 id 가 생기면 거부
-- ---------------------------------------------------------------------------
create or replace function public.documents_sheet_closure()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  new_sheets jsonb;
  old_sheets jsonb;
begin
  if new.type is distinct from 'character' then
    return new;
  end if;
  new_sheets := case when jsonb_typeof(new.content -> 'sheets') = 'array' then new.content -> 'sheets' else '[]'::jsonb end;
  if jsonb_array_length(new_sheets) = 0 then
    return new;
  end if;
  if not public.sheets_closed() then
    return new;
  end if;
  old_sheets := case
    when tg_op = 'UPDATE' and old.type = 'character' and jsonb_typeof(old.content -> 'sheets') = 'array' then old.content -> 'sheets'
    else '[]'::jsonb
  end;
  if exists (
    select 1
    from jsonb_array_elements(new_sheets) ns
    where not exists (
      select 1 from jsonb_array_elements(old_sheets) os where os ->> 'id' = ns ->> 'id'
    )
    or exists (
      select 1
      from jsonb_array_elements(case when jsonb_typeof(ns -> 'versions') = 'array' then ns -> 'versions' else '[]'::jsonb end) nv
      where not exists (
        select 1
        from jsonb_array_elements(old_sheets) os,
             jsonb_array_elements(case when jsonb_typeof(os -> 'versions') = 'array' then os -> 'versions' else '[]'::jsonb end) ov
        where os ->> 'id' = ns ->> 'id' and ov ->> 'id' = nv ->> 'id'
      )
    )
  ) then
    raise exception 'character sheets are closed' using errcode = 'ORS01';
  end if;
  return new;
end;
$$;

drop trigger if exists documents_sheet_closure on public.documents;
create trigger documents_sheet_closure
  before insert or update of content, type on public.documents
  for each row execute function public.documents_sheet_closure();

revoke execute on function public.documents_sheet_closure() from public, anon, authenticated;
