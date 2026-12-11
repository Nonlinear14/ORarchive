-- =============================================================================
-- ORarchive · 0010_profile_share (2026-12-11, 캐릭터 인적사항 공유)
--
-- 캐릭터 시트 공유는 0009 에서 닫은 그대로 둔다. 인적사항(이름 · 저널 · 표정 · 칸)만 링크로 공유한다.
-- - shared_profiles : 캐릭터 문서마다 링크 하나 (사본 없음 — 늘 지금 저장된 인적사항을 보여 줌)
-- - get_shared_profile(id) : 비로그인도 호출. id 를 아는 한 건만, 인적사항(content->profile)과 이름 · 마지막 저장 때만.
--   캐릭터 시트 · 시나리오 기록 · 만든 사람 정보는 돌려주지 않는다. 휴지통에 있는 캐릭터는 보이지 않는다.
-- - 모든 계정(관리자 포함)이 쓸 수 있고, 0008 스위치와 상관없다.
-- - 캐릭터 문서를 영구 삭제하면 링크도 함께 지워진다. 공간 사용량에는 들어가지 않는다 (사본이 없음).
--
-- SQL Editor 에 통째로 붙여 넣고 Run. 다시 실행해도 안전하다. 0007 (has_access) 을 먼저 실행해 두어야 한다.
-- =============================================================================

create table if not exists public.shared_profiles (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  document_id uuid not null unique references public.documents (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists shared_profiles_owner_idx on public.shared_profiles (owner_id);

alter table public.shared_profiles enable row level security;

drop policy if exists "shared_profiles: owner select" on public.shared_profiles;
create policy "shared_profiles: owner select" on public.shared_profiles
  for select to authenticated
  using (owner_id = (select auth.uid()));

-- 내 캐릭터 문서에만 만든다
drop policy if exists "shared_profiles: owner insert" on public.shared_profiles;
create policy "shared_profiles: owner insert" on public.shared_profiles
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.documents d
      where d.id = document_id and d.owner_id = (select auth.uid()) and d.type = 'character'
    )
  );

drop policy if exists "shared_profiles: owner delete" on public.shared_profiles;
create policy "shared_profiles: owner delete" on public.shared_profiles
  for delete to authenticated
  using (owner_id = (select auth.uid()));

-- 이용 암호를 통과한 계정만 (0007 과 같음)
drop policy if exists "access: shared_profiles" on public.shared_profiles;
create policy "access: shared_profiles" on public.shared_profiles
  as restrictive for all to authenticated
  using ((select public.has_access())) with check ((select public.has_access()));

revoke all on table public.shared_profiles from anon;
revoke update on table public.shared_profiles from authenticated;
grant select, insert, delete on table public.shared_profiles to authenticated;

-- 링크로 보기 (비로그인 포함): 인적사항만
create or replace function public.get_shared_profile(share_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', d.title,
    'profile', d.content -> 'profile',
    'updated_at', d.updated_at
  )
  from public.shared_profiles s
  join public.documents d on d.id = s.document_id
  where s.id = share_id and d.deleted_at is null and d.type = 'character'
$$;
revoke execute on function public.get_shared_profile(uuid) from public;
grant execute on function public.get_shared_profile(uuid) to anon, authenticated;
