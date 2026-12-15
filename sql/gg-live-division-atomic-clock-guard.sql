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
  v_now timestamptz := clock_timestamp();
  v_paused_ms bigint;
  v_elapsed bigint;
  v_server_minute integer;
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

  -- Idempotent retries return their original receipt even if the clock has since advanced.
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

  -- Recompute the authoritative minute while holding the row lock. A delayed request
  -- cannot backdate a tactical change to a minute observed before the write arrived.
  v_paused_ms := v_row.paused_total_ms +
    case when v_row.paused_at is null then 0
         else greatest(0,floor(extract(epoch from (v_now-v_row.paused_at))*1000)::bigint) end;
  v_elapsed := greatest(0,floor(extract(epoch from (v_now-v_row.started_at))*1000)::bigint-v_paused_ms);

  if v_elapsed < 30000 then
    v_server_minute := least(45,greatest(1,floor(v_elapsed*45/30000)::integer+1));
  elsif v_elapsed < 33000 then
    v_server_minute := 45;
  elsif v_elapsed < 63000 then
    v_server_minute := least(90,46+floor((v_elapsed-33000)*45/30000)::integer);
  else
    v_server_minute := 90;
  end if;

  if p_minute <> v_server_minute then
    return jsonb_build_object('ok',false,'error','stale_clock',
      'seq',v_row.seq,'minute',v_server_minute);
  end if;
  if p_minute < v_row.minute then
    return jsonb_build_object('ok',false,'error','stale_minute','seq',v_row.seq,'minute',v_row.minute);
  end if;
  if v_server_minute >= 90 then
    return jsonb_build_object('ok',false,'error','match_finished','seq',v_row.seq,'minute',v_server_minute);
  end if;
  if jsonb_array_length(coalesce(v_row.change_log,'[]'::jsonb)) >= 40 then
    return jsonb_build_object('ok',false,'error','command_limit','seq',v_row.seq);
  end if;

  v_next_seq := v_row.seq + 1;
  v_command := p_command || jsonb_build_object('m',v_server_minute,'seq',v_next_seq);
  v_response := jsonb_build_object('ok',true,'matchKey',p_match_key,'seq',v_next_seq,
    'minute',v_server_minute,'status','active');

  update public.gg_live_division_match
  set seq=v_next_seq,
      minute=v_server_minute,
      change_log=coalesce(change_log,'[]'::jsonb)||jsonb_build_array(v_command),
      request_receipts=request_receipts||jsonb_build_object(
        p_request_id::text,
        jsonb_build_object('intent',p_command,'response',v_response)
      ),
      updated_at=v_now
  where id=v_row.id;

  return v_response;
end;
$$;

revoke all on function public.gg_division_append_command(uuid,uuid,integer,uuid,jsonb,integer) from public, anon, authenticated;
grant execute on function public.gg_division_append_command(uuid,uuid,integer,uuid,jsonb,integer) to service_role;
