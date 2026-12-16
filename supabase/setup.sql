-- 在全新的 Supabase 專案 SQL Editor 執行。重跑時會保留圖鑑與照片。
begin;

create table if not exists public.pocalume_libraries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  library jsonb not null check (jsonb_typeof(library) = 'object'),
  objects jsonb not null check (jsonb_typeof(objects) = 'object')
);
alter table public.pocalume_libraries enable row level security;
revoke all on public.pocalume_libraries from public, anon, authenticated;
grant select, insert, update on public.pocalume_libraries to authenticated;

drop policy if exists "pocalume owner" on public.pocalume_libraries;
create policy "pocalume owner" on public.pocalume_libraries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- 每個帳號只能存取自己 UUID 路徑下的檔案。每次換圖都用新路徑。
insert into storage.buckets (id, name, public)
values ('pocalume', 'pocalume', false)
on conflict (id) do update set public = false;

drop policy if exists "pocalume read" on storage.objects;
drop policy if exists "pocalume upload" on storage.objects;
drop policy if exists "pocalume remove" on storage.objects;

create policy "pocalume read" on storage.objects
  for select to authenticated
  using (bucket_id = 'pocalume' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "pocalume upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'pocalume' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "pocalume remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'pocalume' and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
