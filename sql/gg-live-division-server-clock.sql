-- Server clock and pause accounting for GG division matches.
-- Apply after sql/gg-live-division-command-journal.sql.
alter table public.gg_live_division_match
  add column if not exists paused_at timestamptz,
  add column if not exists paused_total_ms bigint not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname='gg_live_division_match_pause_total_check') then
    alter table public.gg_live_division_match
      add constraint gg_live_division_match_pause_total_check check (paused_total_ms >= 0);
  end if;
end $$;

create or replace function public.gg_division_clock_transition(
  p_owner uuid,
  p_match_key uuid,
  p_pause boolean
) returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_row public.gg_live_division_match%rowtype;
  v_now timestamptz := clock_timestamp();
  v_paused_ms bigint;
  v_elapsed bigint;
  v_minute integer;
  v_phase text;
begin
  if p_owner is null or p_match_key is null or p_pause is null then
    return jsonb_build_object('ok',false,'error','bad_request');
  end if;
  select * into v_row from public.gg_live_division_match
    where owner_id=p_owner and match_key=p_match_key for update;
  if not found then return jsonb_build_object('ok',false,'error','match_not_found'); end if;
  if v_row.status <> 'active' then
    return jsonb_build_object('ok',false,'error','session_closed','seq',v_row.seq);
  end if;

  if p_pause then
    if v_row.paused_at is null then
      update public.gg_live_division_match set paused_at=v_now, updated_at=v_now where id=v_row.id;
      v_row.paused_at := v_now;
    end if;
  else
    if v_row.paused_at is not null then
      v_paused_ms := greatest(0,floor(extract(epoch from (v_now-v_row.paused_at))*1000)::bigint);
      update public.gg_live_division_match
        set paused_total_ms=paused_total_ms+v_paused_ms, paused_at=null, updated_at=v_now
        where id=v_row.id;
      v_row.paused_total_ms := v_row.paused_total_ms+v_paused_ms;
      v_row.paused_at := null;
    end if;
  end if;

  v_paused_ms := v_row.paused_total_ms +
    case when v_row.paused_at is null then 0
         else greatest(0,floor(extract(epoch from (v_now-v_row.paused_at))*1000)::bigint) end;
  v_elapsed := greatest(0,floor(extract(epoch from (v_now-v_row.started_at))*1000)::bigint-v_paused_ms);

  if v_elapsed < 30000 then
    v_minute := least(45,greatest(1,floor(v_elapsed*45/30000)::integer+1));
    v_phase := 'first_half';
  elsif v_elapsed < 33000 then
    v_minute := 45;
    v_phase := 'halftime';
  elsif v_elapsed < 63000 then
    v_minute := least(90,46+floor((v_elapsed-33000)*45/30000)::integer);
    v_phase := 'second_half';
  else
    v_minute := 90;
    v_phase := 'finished';
  end if;

  return jsonb_build_object('ok',true,'paused',v_row.paused_at is not null,
    'minute',v_minute,'phase',v_phase,'elapsed_ms',v_elapsed,'seq',v_row.seq,
    'server_now',v_now);
end;
$$;

revoke all on function public.gg_division_clock_transition(uuid,uuid,boolean) from public, anon, authenticated;
grant execute on function public.gg_division_clock_transition(uuid,uuid,boolean) to service_role;

create or replace function public.gg_division_clock_read(p_owner uuid,p_match_key uuid)
returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public
as $$
declare
 v_row public.gg_live_division_match%rowtype;
 v_now timestamptz:=clock_timestamp();
 v_paused_ms bigint;
 v_elapsed bigint;
 v_minute integer;
 v_phase text;
begin
 select * into v_row from public.gg_live_division_match where owner_id=p_owner and match_key=p_match_key;
 if not found then return jsonb_build_object('ok',false,'error','match_not_found'); end if;
 v_paused_ms:=v_row.paused_total_ms+
  case when v_row.paused_at is null then 0 else greatest(0,floor(extract(epoch from(v_now-v_row.paused_at))*1000)::bigint) end;
 v_elapsed:=greatest(0,floor(extract(epoch from(v_now-v_row.started_at))*1000)::bigint-v_paused_ms);
 if v_elapsed<30000 then
  v_minute:=least(45,greatest(1,floor(v_elapsed*45/30000)::integer+1)); v_phase:='first_half';
 elsif v_elapsed<33000 then v_minute:=45; v_phase:='halftime';
 elsif v_elapsed<63000 then v_minute:=least(90,46+floor((v_elapsed-33000)*45/30000)::integer); v_phase:='second_half';
 else v_minute:=90; v_phase:='finished'; end if;
 return jsonb_build_object('ok',true,'paused',v_row.paused_at is not null,'minute',v_minute,
  'phase',v_phase,'elapsed_ms',v_elapsed,'seq',v_row.seq,'status',v_row.status,'server_now',v_now);
end;
$$;
revoke all on function public.gg_division_clock_read(uuid,uuid) from public,anon,authenticated;
grant execute on function public.gg_division_clock_read(uuid,uuid) to service_role;
