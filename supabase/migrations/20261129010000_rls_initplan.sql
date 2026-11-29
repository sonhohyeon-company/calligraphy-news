-- 성능: RLS 정책의 auth.uid() 를 행마다 다시 계산하지 않게 (select auth.uid()) 로 감싼다
-- (Supabase Performance Advisor 'Auth RLS Initialization Plan' 경고 3건, 2026-11-29). 권한 규칙은 그대로다.
drop policy if exists profiles_self_read on public.profiles;
create policy profiles_self_read on public.profiles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

drop policy if exists authors_insert on public.authors;
create policy authors_insert on public.authors for insert to authenticated
  with check (public.is_editor() and (user_id is null or user_id = (select auth.uid()) or public.is_admin()));

drop policy if exists authors_update on public.authors;
create policy authors_update on public.authors for update to authenticated
  using (public.is_editor())
  with check (public.is_editor() and (user_id is null or user_id = (select auth.uid()) or public.is_admin()));
