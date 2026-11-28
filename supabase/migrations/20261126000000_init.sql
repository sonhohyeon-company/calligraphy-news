-- 한국캘리그라피신문 초기 스키마
-- 원칙: RLS 기본 거부. anon 은 어떤 행도 읽거나 쓸 수 없다.
--       기사·리비전·발행 작업의 변경은 검증된 함수(RPC)로만 한다.
--       발행 확정(finalize_release)은 신뢰할 수 있는 CI의 service_role 만 실행한다.

-- ───────────────────────── 공통 ─────────────────────────
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ───────────────────────── 관리자 프로필 ─────────────────────────
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  role text not null default 'editor' check (role in ('editor', 'admin')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid() and p.active and p.role in ('editor', 'admin')
  );
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = auth.uid() and p.active and p.role = 'admin'
  );
$$;

-- ───────────────────────── 분류·작성자 ─────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 40),
  name text not null check (char_length(name) between 1 and 40),
  description text not null default '' check (char_length(description) <= 300),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);

create table public.authors (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 40),
  public_name text not null check (char_length(public_name) between 1 and 60),
  title text not null default '' check (char_length(title) <= 100),
  verified_bio text not null default '' check (char_length(verified_bio) <= 2000),
  public_links jsonb not null default '[]'::jsonb check (jsonb_typeof(public_links) = 'array'),
  user_id uuid references auth.users(id) on delete set null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ───────────────────────── 미디어 ─────────────────────────
create table public.media (
  id uuid primary key default gen_random_uuid(),
  source_sha256 text not null unique check (source_sha256 ~ '^[a-f0-9]{64}$'),
  format text not null check (format in ('webp', 'jpeg', 'png')),
  width int not null check (width > 0),
  height int not null check (height > 0),
  size_bytes int not null check (size_bytes >= 0),
  variants jsonb not null check (jsonb_typeof(variants) = 'array'),
  original_name text not null default '',
  original_bytes int not null default 0,
  alt text not null default '' check (char_length(alt) <= 300),
  caption text not null default '' check (char_length(caption) <= 500),
  artwork_title text not null default '' check (char_length(artwork_title) <= 200),
  artist text not null default '' check (char_length(artist) <= 100),
  source text not null default '' check (char_length(source) <= 300),
  photographer text not null default '' check (char_length(photographer) <= 100),
  rights_status text not null default 'unknown'
    check (rights_status in ('unknown', 'permitted', 'own', 'public_domain')),
  rights_note text not null default '' check (char_length(rights_note) <= 500),
  quality_mode text not null default 'balanced' check (quality_mode in ('balanced', 'quality')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger media_updated_at before update on public.media
  for each row execute function public.set_updated_at();

-- ───────────────────────── 기사·리비전 ─────────────────────────
create table public.articles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80 and slug <> 'page'),
  slug_locked boolean not null default false,
  visibility text not null default 'draft' check (visibility in ('draft', 'public', 'withdrawn', 'trashed')),
  draft_revision_id uuid,
  published_revision_id uuid,
  first_published_at timestamptz,
  public_modified_at timestamptz,
  trashed_at timestamptz,
  version int not null default 1,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.article_revisions (
  id uuid primary key default gen_random_uuid(),
  article_id uuid not null references public.articles(id) on delete cascade,
  version int not null,
  title text not null default '' check (char_length(title) <= 200),
  subtitle text not null default '' check (char_length(subtitle) <= 300),
  summary text not null default '' check (char_length(summary) <= 600),
  key_points text[] not null default '{}' check (cardinality(key_points) <= 4),
  body_json jsonb not null default '{"type":"doc","content":[]}'::jsonb,
  body_text text not null default '',
  category_id uuid references public.categories(id) on delete restrict,
  author_id uuid references public.authors(id) on delete restrict,
  article_type text not null default 'news'
    check (article_type in ('news', 'interview', 'column', 'contest', 'exhibition', 'artwork')),
  seo_title text not null default '' check (char_length(seo_title) <= 200),
  seo_description text not null default '' check (char_length(seo_description) <= 300),
  representative_media_id uuid references public.media(id) on delete restrict,
  photos jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array'),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  event jsonb check (event is null or jsonb_typeof(event) = 'object'),
  corrections jsonb not null default '[]'::jsonb check (jsonb_typeof(corrections) = 'array'),
  tags text[] not null default '{}' check (cardinality(tags) <= 10),
  is_original boolean not null default false,
  original_basis text not null default '' check (char_length(original_basis) <= 1000),
  conflict_of_interest text not null default '' check (char_length(conflict_of_interest) <= 500),
  internal_memo text not null default '' check (char_length(internal_memo) <= 2000),
  frozen_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (article_id, version)
);
create index article_revisions_photos_idx on public.article_revisions using gin (photos jsonb_path_ops);
create index article_revisions_rep_idx on public.article_revisions (representative_media_id);

alter table public.articles
  add constraint articles_draft_fk foreign key (draft_revision_id)
    references public.article_revisions(id) deferrable initially deferred,
  add constraint articles_published_fk foreign key (published_revision_id)
    references public.article_revisions(id) deferrable initially deferred;
create index articles_visibility_idx on public.articles (visibility, updated_at desc);
create index articles_first_published_idx on public.articles (first_published_at);

-- 동결(발행 요청·발행)된 리비전은 수정 불가: 공개 리비전 격리 보장
create or replace function public.guard_frozen_revision() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.frozen_at is not null then
    raise exception 'REVISION_FROZEN';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger article_revisions_guard before update on public.article_revisions
  for each row execute function public.guard_frozen_revision();

-- ───────────────────────── 발행 작업 ─────────────────────────
create table public.release_jobs (
  id uuid primary key default gen_random_uuid(),
  release_id text,
  kind text not null check (kind in ('article', 'settings')),
  article_id uuid references public.articles(id) on delete set null,
  revision_id uuid references public.article_revisions(id) on delete set null,
  target_visibility text check (target_visibility in ('public', 'withdrawn', 'trashed')),
  status text not null default 'queued'
    check (status in ('queued', 'building', 'deploying', 'verified', 'failed', 'superseded')),
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 100),
  requested_by uuid default auth.uid() references auth.users(id) on delete set null,
  planned jsonb,
  deployment_ref text,
  error_summary text,
  log text[] not null default '{}',
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index release_jobs_status_idx on public.release_jobs (status, created_at);
create index release_jobs_article_idx on public.release_jobs (article_id, created_at desc);
create index release_jobs_release_idx on public.release_jobs (release_id);
create trigger release_jobs_updated_at before update on public.release_jobs
  for each row execute function public.set_updated_at();

-- ───────────────────────── 설정·감사 기록 ─────────────────────────
create table public.site_settings (
  id int primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb check (jsonb_typeof(data) = 'object'),
  usage jsonb not null default '{}'::jsonb check (jsonb_typeof(usage) = 'object'),
  version int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid() references auth.users(id) on delete set null
);
insert into public.site_settings (id) values (1);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid default auth.uid(),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

create or replace function public.write_audit(p_action text, p_type text, p_id text, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_action, p_type, p_id, coalesce(p_details, '{}'::jsonb));
$$;

-- ───────────────────────── 관리자 목록 뷰 (RLS 적용) ─────────────────────────
create view public.admin_articles with (security_invoker = true) as
select
  a.id, a.slug, a.slug_locked, a.visibility, a.version,
  a.first_published_at, a.public_modified_at, a.trashed_at, a.created_at, a.updated_at,
  a.draft_revision_id, a.published_revision_id,
  d.title, d.article_type, d.category_id, d.author_id, d.is_original, d.representative_media_id,
  p.title as published_title,
  p.is_original as published_is_original,
  p.original_basis as published_original_basis,
  (a.published_revision_id is not null and a.draft_revision_id <> a.published_revision_id) as has_unpublished_changes,
  (select j.status from public.release_jobs j where j.article_id = a.id order by j.created_at desc limit 1) as last_job_status
from public.articles a
join public.article_revisions d on d.id = a.draft_revision_id
left join public.article_revisions p on p.id = a.published_revision_id;

-- ───────────────────────── RLS ─────────────────────────
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.authors enable row level security;
alter table public.media enable row level security;
alter table public.articles enable row level security;
alter table public.article_revisions enable row level security;
alter table public.release_jobs enable row level security;
alter table public.site_settings enable row level security;
alter table public.audit_logs enable row level security;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
-- 편집국(로그인 사용자)·발행 작업(service_role)의 표 권한을 명시한다. 행 단위 접근은 아래 RLS 정책이 정한다.
-- (Supabase 프로젝트를 만들 때 ‘새 표 API 자동 허용’을 꺼 둔 경우에도 똑같이 동작하도록)
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

create policy profiles_self_read on public.profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy categories_read on public.categories for select to authenticated using (public.is_editor());
create policy categories_insert on public.categories for insert to authenticated with check (public.is_editor());
create policy categories_update on public.categories for update to authenticated using (public.is_editor()) with check (public.is_editor());
create policy categories_delete on public.categories for delete to authenticated using (public.is_editor());

create policy authors_read on public.authors for select to authenticated using (public.is_editor());
create policy authors_insert on public.authors for insert to authenticated with check (public.is_editor());
create policy authors_update on public.authors for update to authenticated using (public.is_editor()) with check (public.is_editor());

create policy media_read on public.media for select to authenticated using (public.is_editor());
create policy media_insert on public.media for insert to authenticated with check (public.is_editor());
create policy media_update on public.media for update to authenticated using (public.is_editor()) with check (public.is_editor());

create policy articles_read on public.articles for select to authenticated using (public.is_editor());
create policy revisions_read on public.article_revisions for select to authenticated using (public.is_editor());
create policy release_jobs_read on public.release_jobs for select to authenticated using (public.is_editor());

create policy settings_read on public.site_settings for select to authenticated using (public.is_editor());
create policy settings_update on public.site_settings for update to authenticated using (public.is_admin()) with check (public.is_admin());

create policy audit_read on public.audit_logs for select to authenticated using (public.is_admin());

-- ───────────────────────── 기사 RPC ─────────────────────────
create or replace function public.create_article(p_slug text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_article uuid := gen_random_uuid();
  v_rev uuid := gen_random_uuid();
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  insert into public.articles (id, slug, draft_revision_id) values (v_article, p_slug, v_rev);
  insert into public.article_revisions (id, article_id, version) values (v_rev, v_article, 1);
  perform public.write_audit('article.create', 'article', v_article::text);
  return jsonb_build_object('id', v_article, 'revisionId', v_rev, 'version', 1);
exception when unique_violation then
  raise exception 'SLUG_TAKEN';
end $$;

create or replace function public.save_article_draft(p_article_id uuid, p_expected_version int, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  a public.articles%rowtype;
  r public.article_revisions%rowtype;
  v_rev uuid;
  v_slug text := nullif(p_payload->>'slug', '');
  v_version int;
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  select * into a from public.articles where id = p_article_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.visibility = 'trashed' then raise exception 'TRASHED'; end if;
  if a.version <> p_expected_version then raise exception 'CONFLICT:%', a.version; end if;
  if v_slug is not null and v_slug <> a.slug and a.slug_locked then raise exception 'SLUG_LOCKED'; end if;

  select * into r from public.article_revisions where id = a.draft_revision_id;
  if r.frozen_at is not null then
    -- 발행(요청)된 리비전은 그대로 두고 새 초안 리비전을 만든다 (copy-on-write)
    v_rev := gen_random_uuid();
    insert into public.article_revisions (id, article_id, version)
    values (v_rev, a.id, (select max(version) + 1 from public.article_revisions where article_id = a.id));
  else
    v_rev := r.id;
  end if;

  update public.article_revisions set
    title = coalesce(p_payload->>'title', ''),
    subtitle = coalesce(p_payload->>'subtitle', ''),
    summary = coalesce(p_payload->>'summary', ''),
    key_points = coalesce(array(select jsonb_array_elements_text(p_payload->'keyPoints')), '{}'),
    body_json = coalesce(p_payload->'body', '{"type":"doc","content":[]}'::jsonb),
    body_text = coalesce(p_payload->>'bodyText', ''),
    category_id = nullif(p_payload->>'categoryId', '')::uuid,
    author_id = nullif(p_payload->>'authorId', '')::uuid,
    article_type = coalesce(p_payload->>'type', 'news'),
    seo_title = coalesce(p_payload->>'seoTitle', ''),
    seo_description = coalesce(p_payload->>'seoDescription', ''),
    representative_media_id = nullif(p_payload->>'representativeMediaId', '')::uuid,
    photos = coalesce(p_payload->'photos', '[]'::jsonb),
    sources = coalesce(p_payload->'sources', '[]'::jsonb),
    event = case when jsonb_typeof(p_payload->'event') = 'object' then p_payload->'event' else null end,
    corrections = coalesce(p_payload->'corrections', '[]'::jsonb),
    tags = coalesce(array(select jsonb_array_elements_text(p_payload->'tags')), '{}'),
    is_original = coalesce((p_payload->>'isOriginal')::boolean, false),
    original_basis = coalesce(p_payload->>'originalBasis', ''),
    conflict_of_interest = coalesce(p_payload->>'conflictOfInterest', ''),
    internal_memo = coalesce(p_payload->>'internalMemo', '')
  where id = v_rev;

  update public.articles set
    slug = coalesce(v_slug, slug),
    draft_revision_id = v_rev,
    version = version + 1,
    updated_at = now()
  where id = a.id
  returning version into v_version;

  return jsonb_build_object('version', v_version, 'revisionId', v_rev, 'savedAt', now());
exception when unique_violation then
  raise exception 'SLUG_TAKEN';
end $$;

create or replace function public.request_release(
  p_article_id uuid, p_expected_version int, p_target text, p_idempotency_key text
) returns public.release_jobs language plpgsql security definer set search_path = '' as $$
declare
  a public.articles%rowtype;
  r public.article_revisions%rowtype;
  j public.release_jobs%rowtype;
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  select * into j from public.release_jobs where idempotency_key = p_idempotency_key;
  if found then return j; end if; -- 같은 요청의 재전송: 기존 작업 반환

  select * into a from public.articles where id = p_article_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.version <> p_expected_version then raise exception 'CONFLICT:%', a.version; end if;
  if exists (select 1 from public.release_jobs
             where article_id = a.id and status in ('queued', 'building', 'deploying')) then
    raise exception 'BUSY';
  end if;

  if p_target = 'public' then
    if a.visibility = 'trashed' then raise exception 'TRASHED'; end if;
    select * into r from public.article_revisions where id = a.draft_revision_id;
    if btrim(r.title) = '' or btrim(r.body_text) = '' or r.category_id is null or r.author_id is null then
      raise exception 'INCOMPLETE';
    end if;
    if exists (
      select 1 from public.media m
      where m.rights_status = 'unknown'
        and (m.id = r.representative_media_id
             or m.id in (select (p->>'mediaId')::uuid from jsonb_array_elements(r.photos) p))
    ) then
      raise exception 'RIGHTS_UNCONFIRMED';
    end if;
    if r.frozen_at is null then
      update public.article_revisions set frozen_at = now() where id = r.id;
    end if;
    insert into public.release_jobs (kind, article_id, revision_id, target_visibility, idempotency_key)
    values ('article', a.id, r.id, 'public', p_idempotency_key) returning * into j;
  elsif p_target in ('withdrawn', 'trashed') then
    if a.visibility <> 'public' then raise exception 'NOT_PUBLIC'; end if;
    insert into public.release_jobs (kind, article_id, target_visibility, idempotency_key)
    values ('article', a.id, p_target, p_idempotency_key) returning * into j;
  else
    raise exception 'BAD_TARGET';
  end if;

  perform public.write_audit('release.request', 'article', a.id::text,
    jsonb_build_object('target', p_target, 'job', j.id, 'revision', j.revision_id));
  return j;
end $$;

create or replace function public.request_settings_release(p_idempotency_key text)
returns public.release_jobs language plpgsql security definer set search_path = '' as $$
declare j public.release_jobs%rowtype;
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  select * into j from public.release_jobs where idempotency_key = p_idempotency_key;
  if found then return j; end if;
  insert into public.release_jobs (kind, idempotency_key) values ('settings', p_idempotency_key) returning * into j;
  perform public.write_audit('release.request', 'settings', j.id::text);
  return j;
end $$;

create or replace function public.retry_release(p_job_id uuid)
returns public.release_jobs language plpgsql security definer set search_path = '' as $$
declare j public.release_jobs%rowtype;
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  select * into j from public.release_jobs where id = p_job_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  -- 실패 작업, 또는 30분 넘게 멈춘 작업만 다시 대기열에 넣는다
  if j.status = 'failed'
     or (j.status in ('building', 'deploying') and j.updated_at < now() - interval '30 minutes') then
    if j.kind = 'article' and exists (
      select 1 from public.release_jobs o
      where o.article_id = j.article_id and o.id <> j.id and o.created_at > j.created_at
        and o.status in ('queued', 'building', 'deploying', 'verified')
    ) then
      update public.release_jobs set status = 'superseded', completed_at = now(),
        error_summary = '더 최근 발행 요청이 있어 이 작업은 다시 실행하지 않습니다.'
      where id = j.id returning * into j;
      return j;
    end if;
    update public.release_jobs set status = 'queued', error_summary = null, started_at = null
    where id = j.id returning * into j;
    perform public.write_audit('release.retry', 'release_job', j.id::text);
    return j;
  end if;
  return j; -- queued 상태면 다시 실행만 요청
end $$;

create or replace function public.trash_article(p_article_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.articles%rowtype;
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  select * into a from public.articles where id = p_article_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.visibility = 'public' then raise exception 'PUBLIC_MUST_WITHDRAW'; end if;
  if exists (select 1 from public.release_jobs
             where article_id = a.id and status in ('queued', 'building', 'deploying')) then
    raise exception 'BUSY';
  end if;
  update public.articles set visibility = 'trashed', trashed_at = now(), version = version + 1 where id = a.id;
  perform public.write_audit('article.trash', 'article', a.id::text);
end $$;

create or replace function public.restore_article(p_article_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  update public.articles set visibility = 'draft', trashed_at = null, version = version + 1
  where id = p_article_id and visibility = 'trashed';
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.write_audit('article.restore', 'article', p_article_id::text);
end $$;

create or replace function public.delete_article_permanently(p_article_id uuid, p_confirm_slug text)
returns void language plpgsql security definer set search_path = '' as $$
declare a public.articles%rowtype;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  select * into a from public.articles where id = p_article_id for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if a.visibility <> 'trashed' then raise exception 'NOT_TRASHED'; end if;
  if a.slug <> p_confirm_slug then raise exception 'CONFIRM_MISMATCH'; end if;
  update public.release_jobs set article_id = null, revision_id = null where article_id = a.id;
  update public.articles set draft_revision_id = null, published_revision_id = null where id = a.id;
  delete from public.articles where id = a.id;
  perform public.write_audit('article.delete', 'article', a.id::text, jsonb_build_object('slug', a.slug));
end $$;

create or replace function public.duplicate_article(p_article_id uuid, p_new_slug text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  src public.article_revisions%rowtype;
  v_article uuid := gen_random_uuid();
  v_rev uuid := gen_random_uuid();
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  select r.* into src from public.articles a join public.article_revisions r on r.id = a.draft_revision_id
  where a.id = p_article_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  insert into public.articles (id, slug, draft_revision_id) values (v_article, p_new_slug, v_rev);
  insert into public.article_revisions (
    id, article_id, version, title, subtitle, summary, key_points, body_json, body_text, category_id,
    author_id, article_type, seo_title, seo_description, representative_media_id, photos, sources, event,
    tags, is_original, original_basis, conflict_of_interest
  ) values (
    v_rev, v_article, 1, left('[복제] ' || src.title, 200), src.subtitle, src.summary, src.key_points,
    src.body_json, src.body_text, src.category_id, src.author_id, src.article_type, '', '',
    src.representative_media_id, src.photos, src.sources, src.event, src.tags, false, '', src.conflict_of_interest
  );
  perform public.write_audit('article.duplicate', 'article', v_article::text, jsonb_build_object('from', p_article_id));
  return jsonb_build_object('id', v_article);
exception when unique_violation then
  raise exception 'SLUG_TAKEN';
end $$;

create or replace function public.delete_media(p_media_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  if exists (
    select 1 from public.article_revisions r
    where r.representative_media_id = p_media_id
       or r.photos @> jsonb_build_array(jsonb_build_object('mediaId', p_media_id::text))
  ) then
    raise exception 'MEDIA_IN_USE';
  end if;
  delete from public.media where id = p_media_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform public.write_audit('media.delete', 'media', p_media_id::text);
end $$;

create or replace function public.record_backup(p_kind text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_editor() then raise exception 'FORBIDDEN'; end if;
  if p_kind not in ('json', 'csv', 'zip', 'report') then raise exception 'BAD_TARGET'; end if;
  perform public.write_audit('backup.download', 'backup', p_kind);
end $$;

create or replace function public.last_backup_at()
returns timestamptz language sql stable security definer set search_path = '' as $$
  select max(created_at) from public.audit_logs where action = 'backup.download' and public.is_editor();
$$;

-- ───────────────────────── 발행 확정 (CI service_role 전용) ─────────────────────────
-- p_planned: {"jobs":[{"jobId","articleId","revisionId","target","firstPublishedAt","modifiedAt"}],"settingsJobs":[uuid]}
create or replace function public.finalize_release(p_release_id text, p_planned jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  item jsonb;
  v_applied int := 0;
  v_skipped int := 0;
  v_job public.release_jobs%rowtype;
  v_cur_version int;
  v_new_version int;
begin
  for item in select * from jsonb_array_elements(coalesce(p_planned->'jobs', '[]'::jsonb)) loop
    select * into v_job from public.release_jobs where id = (item->>'jobId')::uuid for update;
    if not found or v_job.status = 'verified' then continue; end if;

    if item->>'target' = 'public' then
      -- 순서 역전 방지: 이미 더 최신 리비전이 공개되어 있으면 덮어쓰지 않는다
      select r.version into v_cur_version from public.articles a
        join public.article_revisions r on r.id = a.published_revision_id
        where a.id = (item->>'articleId')::uuid;
      select version into v_new_version from public.article_revisions where id = (item->>'revisionId')::uuid;
      if v_cur_version is not null and v_new_version < v_cur_version then
        update public.release_jobs set status = 'superseded', completed_at = now(), release_id = p_release_id
          where id = v_job.id;
        v_skipped := v_skipped + 1;
        continue;
      end if;
      update public.articles set
        visibility = 'public',
        published_revision_id = (item->>'revisionId')::uuid,
        first_published_at = coalesce(first_published_at, (item->>'firstPublishedAt')::timestamptz),
        public_modified_at = (item->>'modifiedAt')::timestamptz,
        slug_locked = true,
        trashed_at = null
      where id = (item->>'articleId')::uuid;
    else
      update public.articles set
        visibility = case when item->>'target' = 'trashed' then 'trashed' else 'withdrawn' end,
        published_revision_id = null,
        trashed_at = case when item->>'target' = 'trashed' then now() else null end
      where id = (item->>'articleId')::uuid;
    end if;
    update public.release_jobs set status = 'verified', completed_at = now(), release_id = p_release_id
      where id = v_job.id;
    v_applied := v_applied + 1;
  end loop;

  update public.release_jobs set status = 'verified', completed_at = now(), release_id = p_release_id
  where id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p_planned->'settingsJobs', '[]'::jsonb)) x)
    and status <> 'verified';

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (null, 'release.finalize', 'release', p_release_id,
          jsonb_build_object('applied', v_applied, 'skipped', v_skipped));
  return jsonb_build_object('applied', v_applied, 'skipped', v_skipped);
end $$;

-- ───────────────────────── 함수 실행 권한 ─────────────────────────
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.is_editor(), public.is_admin(),
  public.create_article(text),
  public.save_article_draft(uuid, int, jsonb),
  public.request_release(uuid, int, text, text),
  public.request_settings_release(text),
  public.retry_release(uuid),
  public.trash_article(uuid),
  public.restore_article(uuid),
  public.delete_article_permanently(uuid, text),
  public.duplicate_article(uuid, text),
  public.delete_media(uuid),
  public.record_backup(text),
  public.last_backup_at()
to authenticated;
revoke execute on function public.finalize_release(text, jsonb) from authenticated;
revoke execute on function public.write_audit(text, text, text, jsonb) from authenticated;
grant execute on function public.finalize_release(text, jsonb) to service_role;

-- ───────────────────────── Storage (비공개 미디어 버킷) ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', false, 3145728, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy media_objects_read on storage.objects for select to authenticated
  using (bucket_id = 'media' and public.is_editor());
create policy media_objects_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_editor() and name ~ '^[a-f0-9]{64}\.(webp|jpg|png)$');
create policy media_objects_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_admin());
