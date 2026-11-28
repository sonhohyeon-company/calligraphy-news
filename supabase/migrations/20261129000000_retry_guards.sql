-- 발행 기록 '다시 시도' 안전장치 (2026-11-29 검토 반영)
--  1) 휴지통에 있는 기사의 공개 작업은 다시 실행하지 않는다 (확정 때 휴지통 기사가 다시 공개되던 문제)
--  2) 실패한 뒤 기사를 더 고쳤다면 옛 판을 다시 내보내지 않는다 → 편집 화면에서 새로 발행하도록 안내 (STALE_REVISION)
create or replace function public.retry_release(p_job_id uuid)
returns public.release_jobs language plpgsql security definer set search_path = '' as $$
declare
  j public.release_jobs%rowtype;
  a public.articles%rowtype;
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
    if j.kind = 'article' and j.target_visibility = 'public' then
      select * into a from public.articles where id = j.article_id for update;
      if not found or a.visibility = 'trashed' or a.trashed_at is not null then
        update public.release_jobs set status = 'superseded', completed_at = now(),
          error_summary = '휴지통에 있는 기사라 다시 발행하지 않습니다. 복원한 뒤 편집 화면에서 발행하세요.'
        where id = j.id returning * into j;
        return j;
      end if;
      if a.draft_revision_id is distinct from j.revision_id then
        raise exception 'STALE_REVISION';
      end if;
    end if;
    update public.release_jobs set status = 'queued', error_summary = null, started_at = null
    where id = j.id returning * into j;
    perform public.write_audit('release.retry', 'release_job', j.id::text);
    return j;
  end if;
  return j; -- queued 상태면 다시 실행만 요청
end $$;
