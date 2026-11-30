-- 5단계 보안 점검 (2026-11-30)
-- 1) 공유 시트를 고칠 때도 내 캐릭터 문서에만 연결되게 (만들 때와 같은 조건)
-- 2) 문서 한 건 10MB, 계정당 문서 1,000개 (휴지통 포함) — 무료 플랜 저장 공간을 한 사람이 채우지 못하게
-- 이미 있는 행은 검사하지 않는다(not valid). 이후 고치거나 새로 만들 때부터 적용.

drop policy if exists "shared_sheets: owner update" on public.shared_sheets;
create policy "shared_sheets: owner update" on public.shared_sheets
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.documents d
      where d.id = document_id and d.owner_id = (select auth.uid()) and d.type = 'character' and d.deleted_at is null
    )
  );

alter table public.documents drop constraint if exists documents_content_size;
alter table public.documents
  add constraint documents_content_size check (octet_length(content::text) <= 10485760) not valid;

create or replace function public.documents_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.documents where owner_id = new.owner_id) >= 1000 then
    raise exception 'document limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists documents_limit on public.documents;
create trigger documents_limit
  before insert on public.documents
  for each row execute function public.documents_limit();

revoke execute on function public.documents_limit() from public, anon, authenticated;
