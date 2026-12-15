-- GG server-match foundation (staging only).
-- This schema is intentionally not connected to any live game mode yet.
create table if not exists public.gg_live_match_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  create_id uuid not null,
  mode text not null check (mode in ('standard')),
  engine_version text not null,
  seed bigint not null check (seed >= 0 and seed <= 4294967295),
  state jsonb not null,
  seq bigint not null default 0 check (seq >= 0),
  minute integer not null default 0 check (minute between 0 and 90),
  status text not null default 'active' check (status in ('active','finished','abandoned')),
  result jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 hours'),
  unique(owner_id, create_id)
);
create table if not exists public.gg_live_match_events (
  session_id uuid not null references public.gg_live_match_sessions(id) on delete cascade,
  seq bigint not null,
  event jsonb not null,
  created_at timestamptz not null default now(),
  primary key(session_id, seq)
);
create table if not exists public.gg_live_match_receipts (
  session_id uuid not null references public.gg_live_match_sessions(id) on delete cascade,
  request_id uuid not null,
  intent jsonb not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  primary key(session_id, request_id)
);
create index if not exists gg_live_match_sessions_owner_expiry_idx
  on public.gg_live_match_sessions(owner_id, expires_at);
create index if not exists gg_live_match_events_session_seq_idx
  on public.gg_live_match_events(session_id, seq);
alter table public.gg_live_match_sessions enable row level security;
alter table public.gg_live_match_events enable row level security;
alter table public.gg_live_match_receipts enable row level security;
revoke all on public.gg_live_match_sessions from anon, authenticated;
revoke all on public.gg_live_match_events from anon, authenticated;
revoke all on public.gg_live_match_receipts from anon, authenticated;
grant all on public.gg_live_match_sessions to service_role;
grant all on public.gg_live_match_events to service_role;
grant all on public.gg_live_match_receipts to service_role;
create or replace function public.gg_live_match_commit(
  p_owner uuid, p_session uuid, p_expected_seq bigint, p_request uuid,
  p_intent jsonb, p_minute integer, p_status text, p_state jsonb,
  p_events jsonb, p_result jsonb
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  v_session public.gg_live_match_sessions%rowtype;
  v_receipt public.gg_live_match_receipts%rowtype;
  v_event jsonb;
  v_seq bigint;
  v_count bigint := 0;
  v_response jsonb;
begin
  if p_status not in ('active','finished','abandoned')
     or p_minute < 0 or p_minute > 90
     or jsonb_typeof(coalesce(p_events,'[]'::jsonb)) <> 'array'
     or jsonb_typeof(p_state) <> 'object' then
    raise exception 'invalid_match_commit' using errcode = '22023';
  end if;
  select * into v_session from public.gg_live_match_sessions
    where id = p_session and owner_id = p_owner for update;
  if not found then return jsonb_build_object('ok',false,'error','session_not_found'); end if;
  select * into v_receipt from public.gg_live_match_receipts
    where session_id = p_session and request_id = p_request;
  if found then
    if v_receipt.intent = p_intent then return v_receipt.response; end if;
    return jsonb_build_object('ok',false,'error','request_id_reused');
  end if;
  if v_session.status <> 'active' then return jsonb_build_object('ok',false,'error','session_closed'); end if;
  if v_session.seq <> p_expected_seq then
    return jsonb_build_object('ok',false,'error','stale_seq','seq',v_session.seq);
  end if;
  v_seq := v_session.seq;
  for v_event in select value from jsonb_array_elements(coalesce(p_events,'[]'::jsonb))
  loop
    v_seq := v_seq + 1;
    insert into public.gg_live_match_events(session_id,seq,event) values (p_session,v_seq,v_event);
    v_count := v_count + 1;
  end loop;
  if v_count = 0 then v_seq := v_seq + 1; end if;
  update public.gg_live_match_sessions set seq=v_seq, minute=p_minute, status=p_status,
    state=p_state, result=p_result where id=p_session;
  v_response := jsonb_build_object('ok',true,'sessionId',p_session,'seq',v_seq,
    'minute',p_minute,'status',p_status,'teams',p_state->'teams',
    'events',coalesce(p_events,'[]'::jsonb),
    'result',case when p_status='finished' then p_result else null end);
  insert into public.gg_live_match_receipts(session_id,request_id,intent,response)
    values (p_session,p_request,p_intent,v_response);
  return v_response;
end;
$$;
revoke all on function public.gg_live_match_commit(uuid,uuid,bigint,uuid,jsonb,integer,text,jsonb,jsonb,jsonb)
  from public, anon, authenticated;
grant execute on function public.gg_live_match_commit(uuid,uuid,bigint,uuid,jsonb,integer,text,jsonb,jsonb,jsonb)
  to service_role;
