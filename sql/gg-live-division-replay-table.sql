create table if not exists public.gg_live_division_match (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  match_key uuid not null,
  seed bigint not null check (seed >= 0 and seed <= 4294967295),
  engine_version text not null,
  home jsonb not null,
  away jsonb not null,
  change_log jsonb,
  result jsonb,
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  constraint gg_live_division_match_owner_key unique (owner_id, match_key),
  constraint gg_live_division_match_home_object check (jsonb_typeof(home) = 'object'),
  constraint gg_live_division_match_away_object check (jsonb_typeof(away) = 'object'),
  constraint gg_live_division_match_log_array check (change_log is null or jsonb_typeof(change_log) = 'array'),
  constraint gg_live_division_match_result_object check (result is null or jsonb_typeof(result) = 'object')
);
create index if not exists gg_live_division_match_owner_created_idx
  on public.gg_live_division_match (owner_id, created_at desc);
alter table public.gg_live_division_match enable row level security;
revoke all on table public.gg_live_division_match from anon, authenticated;
grant select, insert, update, delete on table public.gg_live_division_match to service_role;