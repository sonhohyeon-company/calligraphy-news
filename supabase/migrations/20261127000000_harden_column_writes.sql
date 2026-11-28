-- 보안 점검(2026-11-27) 반영: 편집인 세션으로 PostgREST 를 직접 불러도 서버 동작이 고치는 칸만 바꿀 수 있게 한다.
-- (편집 화면의 서버 동작은 이 칸들만 쓴다. 파일 키·크기 등 사진 기록의 나머지는 등록 때만 정해진다)

-- 사진: 설명·권리 칸만 수정 가능 (variants 의 파일 키를 바꿔 다른 사진 파일을 지우게 하는 경로 차단)
revoke update on public.media from authenticated;
grant update (alt, caption, artwork_title, artist, source, photographer, rights_status, rights_note) on public.media to authenticated;

-- 작성자: 계정 연결(user_id)은 비우거나 자기 계정으로만 (발행인은 예외). 공식 링크는 https 만
drop policy authors_insert on public.authors;
drop policy authors_update on public.authors;
create policy authors_insert on public.authors for insert to authenticated
  with check (public.is_editor() and (user_id is null or user_id = auth.uid() or public.is_admin()));
create policy authors_update on public.authors for update to authenticated
  using (public.is_editor())
  with check (public.is_editor() and (user_id is null or user_id = auth.uid() or public.is_admin()));
alter table public.authors add constraint authors_links_https
  check (not jsonb_path_exists(public_links, '$[*] ? (!(@.url starts with "https://"))'));
