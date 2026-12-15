-- GG division live command journal foundation.
-- Apply after sql/gg-live-division-replay-table.sql.
-- Commands are appended by the authenticated Edge Function through service_role only.
alter table public.gg_live_division_match
  add column if not exists seq integer not null default 0,
  add column if not exists minute integer not null default 0,
  add column if not exists status text not null default 'active',
  add column if not exists started_at timestamptz,
  add column if not exists updated_at timestamptz not null default now(),
  add column if not exists request_receipts jsonb not null default '{}'::jsonb;

update public.gg_live_division_match
set started_at = coalesce(started_at, created_at)
where started_at is null;

alter table public.gg_live_division_match
  alter column started_at set default now(),
  alter column started_at set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='gg_live_division_match_seq_check') then
    alter table public.gg_live_division_match add constraint gg_live_division_match_seq_check check (seq >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conname='gg_live_division_match_minute_check') then
    alter table public.gg_live_division_match add constraint gg_live_division_match_minute_check check (minute between 0 and 90);
  end if;
  if not exists (select 1 from pg_constraint where conname='gg_live_division_match_status_check') then
    alter table public.gg_live_division_match add constraint gg_live_division_match_status_check check (status in ('active','finished','abandoned'));
  end if;
  if not exists (select 1 from pg_constraint where conname='gg_live_division_match_receipts_object') then
    alter table public.gg_live_division_match add constraint gg_live_division_match_receipts_object check (jsonb_typeof(request_receipts)='object');
  end if;
end $$;

create or replace function public.gg_division_append_command(
  p_owner uuid,
  p_match_key uuid,
  p_expected_seq integer,
  p_request_id uuid,
  p_command jsonb,
  p_minute integer
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_row public.gg_live_division_match%rowtype;
  v_existing jsonb;
  v_next_seq integer;
  v_response jsonb;
  v_command jsonb;
begin
  if p_owner is null or p_match_key is null or p_request_id is null
     or p_expected_seq is null or p_expected_seq < 0
     or p_minute is null or p_minute < 1 or p_minute > 90
     or p_command is null or jsonb_typeof(p_command) <> 'object'
     or coalesce(p_command->>'k','') not in ('tac','sub','swap','pen') then
    return jsonb_build_object('ok',false,'error','bad_request');
  end if;

  select * into v_row
  from public.gg_live_division_match
  where owner_id = p_owner and match_key = p_match_key
  for update;

  if not found then
    return jsonb_build_object('ok',false,'error','match_not_found');
  end if;

  v_existing := v_row.request_receipts -> p_request_id::text;
  if v_existing is not null then
    if v_existing->'intent' = p_command then return v_existing->'response'; end if;
    return jsonb_build_object('ok',false,'error','request_id_reused','seq',v_row.seq);
  end if;
  if v_row.status <> 'active' then
    return jsonb_build_object('ok',false,'error','session_closed','seq',v_row.seq);
  end if;
  if v_row.seq <> p_expected_seq then
    return jsonb_build_object('ok',false,'error','stale_seq','seq',v_row.seq);
  end if;
  if p_minute < v_row.minute then
    return jsonb_build_object('ok',false,'error','stale_minute','seq',v_row.seq,'minute',v_row.minute);
  end if;
  if jsonb_array_length(coalesce(v_row.change_log,'[]'::jsonb)) >= 40 then
    return jsonb_build_object('ok',false,'error','command_limit','seq',v_row.seq);
  end if;

  v_next_seq := v_row.seq + 1;
  v_command := p_command || jsonb_build_object('m',p_minute,'seq',v_next_seq);
  v_response := jsonb_build_object('ok',true,'matchKey',p_match_key,'seq',v_next_seq,'minute',p_minute,'status','active');

  update public.gg_live_division_match
  set seq=v_next_seq,
      minute=p_minute,
      change_log=coalesce(change_log,'[]'::jsonb)||jsonb_build_array(v_command),
      request_receipts=request_receipts||jsonb_build_object(
        p_request_id::text,
        jsonb_build_object('intent',p_command,'response',v_response)
      ),
      updated_at=now()
  where id=v_row.id;

  return v_response;
end;
$$;

revoke all on function public.gg_division_append_command(uuid,uuid,integer,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.gg_division_append_command(uuid,uuid,integer,uuid,jsonb,integer) to service_role;
