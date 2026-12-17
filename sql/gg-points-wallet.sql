-- GG · محفظة GG Coins على السيرفر + توجيه شحن الكوينز لمحفظته
-- المشكلة: gg_owner_grant بيكتب دايمًا في gg_wallets (اليورو)، فطلب شحن كوينز
-- موافق عليه كان بيوصل يورو. الحل: محفظة كوينز + فرع في gg_owner_grant على مرجع
-- الطلب (coins_request:...).
-- Rollback في آخر الملف.

-- ================= 1) جدول الكوينز =================
create table if not exists public.gg_points_wallets (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  points     bigint not null default 0 check (points >= 0),
  updated_at timestamptz not null default now()
);

alter table public.gg_points_wallets enable row level security;

drop policy if exists gg_points_wallets_select on public.gg_points_wallets;
create policy gg_points_wallets_select on public.gg_points_wallets
  for select to authenticated using (user_id = auth.uid());

-- ================= 2) الكاتب الداخلي =================
create or replace function public.gg_points_write(
  p_user uuid,
  p_delta bigint,
  p_reason text default '',
  p_ref text default ''
) returns bigint
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  v_bal bigint;
begin
  if p_user is null then raise exception 'no_session'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'bad_delta'; end if;

  insert into public.gg_points_wallets (user_id, points)
  values (p_user, 0)
  on conflict (user_id) do nothing;

  update public.gg_points_wallets
     set points = points + p_delta,
         updated_at = now()
   where user_id = p_user
     and points + p_delta >= 0
  returning points into v_bal;

  if v_bal is null then raise exception 'insufficient'; end if;
  return v_bal;
end
$function$;

-- ================= 3) قراءة الرصيد =================
create or replace function public.gg_points_get()
returns bigint
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  u uuid := auth.uid();
  v bigint;
begin
  if u is null then raise exception 'no_session'; end if;
  insert into public.gg_points_wallets (user_id, points)
  values (u, 0)
  on conflict (user_id) do nothing;
  select points into v from public.gg_points_wallets where user_id = u;
  return coalesce(v, 0);
end
$function$;

-- ================= 4) كتابة من الكلاينت =================
create or replace function public.gg_points_apply(
  p_delta bigint,
  p_reason text default '',
  p_ref text default ''
) returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  u uuid := auth.uid();
  r text := coalesce(nullif(btrim(p_reason), ''), 'earn');
  v bigint;
begin
  if u is null then raise exception 'no_session'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'bad_delta'; end if;
  if r not in ('earn', 'spend', 'refund', 'release', 'device_migrate') then
    raise exception 'source_not_allowed';
  end if;
  if abs(p_delta) > 100000 then raise exception 'too_big'; end if;

  -- الترحيل من الجهاز مرة واحدة: لو المحفظة فيها رصيد خلاص، بنتجاهله
  if r = 'device_migrate' then
    if exists (select 1 from public.gg_points_wallets where user_id = u and points > 0) then
      select points into v from public.gg_points_wallets where user_id = u;
      return jsonb_build_object('points', coalesce(v, 0));
    end if;
  end if;

  v := public.gg_points_write(u, p_delta, r, p_ref);
  return jsonb_build_object('points', v);
end
$function$;

-- ================= 5) صلاحيات =================
revoke all on function public.gg_points_write(uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.gg_points_get() to authenticated;
grant execute on function public.gg_points_apply(bigint, text, text) to authenticated;

-- ================= 6) gg_owner_grant: فرع الكوينز =================
-- نفس الجسم الأصلي بالحرف + فرع واحد في الأول: أي مرجع بيبدأ بـcoins_request
-- بيروح محفظة الكوينز بدل اليورو. باقي المراجع (owner_gift العادي، اليورو) زي ما هي.
create or replace function public.gg_owner_grant(
  p_user uuid,
  p_delta bigint,
  p_source text default 'owner_gift',
  p_ref text default null,
  p_actor uuid default null,
  p_note text default null
) returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  v_source text := lower(btrim(coalesce(p_source, '')));
  v_ref text := coalesce(p_ref, '');
  n bigint;
begin
  if v_source not in ('owner_gift', 'purchase') then raise exception 'bad_source'; end if;
  if p_delta is null or p_delta <= 0 then raise exception 'bad_delta'; end if;

  /* طلب شحن كوينز: بيتحوّل لمحفظة الكوينز، مش اليورو */
  if v_ref like 'coins_request:%' then
    n := public.gg_points_write(p_user, p_delta, v_source, v_ref);
    return jsonb_build_object('points', n, 'source', v_source, 'delta', p_delta, 'wallet', 'points');
  end if;

  if not exists (select 1 from public.gg_wallets where user_id = p_user) then
    perform public.gg_coins_seed(p_user);
  end if;
  n := public.gg_wallet_write(p_user, p_delta, v_source, v_ref, p_actor, 'owner:service_role', p_note);
  return jsonb_build_object('coins', n, 'source', v_source, 'delta', p_delta);
end
$function$;

-- ================= Rollback =================
-- create or replace function public.gg_owner_grant(...) -- بالنسخة القديمة (بدون فرع coins_request)
-- drop function if exists public.gg_points_apply(bigint, text, text);
-- drop function if exists public.gg_points_get();
-- drop function if exists public.gg_points_write(uuid, bigint, text, text);
-- drop table if exists public.gg_points_wallets;
