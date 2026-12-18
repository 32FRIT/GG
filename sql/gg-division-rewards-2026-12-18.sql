-- GG division season rewards: pack by best division + top-3 position coins, delivered together
-- 2026-12-18

create or replace function public.gg_division_tick()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_open gg_division_seasons; v_next integer; v_now timestamptz := now();
  v_month timestamptz := date_trunc('month', (now() at time zone 'Africa/Cairo')) at time zone 'Africa/Cairo';
begin
  select * into v_open from gg_division_seasons
   where mode = 'division' and status = 'open' order by season_no desc limit 1;

  if v_open is null then
    insert into gg_division_seasons (season_no, mode, starts_at, ends_at, status)
    values (coalesce((select max(season_no) from gg_division_seasons where mode = 'division'), 0) + 1,
            'division', v_month, v_month + interval '1 month', 'open')
    returning * into v_open;
    return jsonb_build_object('season', v_open.season_no, 'closed', null);
  end if;

  if v_open.ends_at is null then
    update gg_division_seasons set ends_at = v_month + interval '1 month'
     where season_no = v_open.season_no and mode = 'division' returning * into v_open;
  end if;

  if v_now < v_open.ends_at then
    return jsonb_build_object('season', v_open.season_no, 'closed', null);
  end if;

  -- مكافآت آخر الموسم: باك حسب أعلى قسم وصله + كوينز لمراكز أول 3 + 800 لأي مركز تاني
  insert into gg_division_rewards (season_no, mode, user_id, rank, amount, pack_id)
  select v_open.season_no, 'division', q.user_id, q.rn,
         case when q.rn = 1 then 20000 when q.rn = 2 then 12000 when q.rn = 3 then 6000 else 800 end,
         case q.best when 1 then 'div-98-icon' when 2 then 'div-95-icon'
                     when 3 then 'div-92' when 4 then 'div-90' else null end
    from (
      select r.user_id,
             least(coalesce(r.best_division, r.division), r.division) as best,
             row_number() over (order by r.rating desc, r.pts desc, (r.gf - r.ga) desc, r.user_id) rn
        from gg_division_rows r
       where r.mode = 'division' and r.season_no = v_open.season_no and r.played > 0
    ) q
  on conflict (season_no, mode, user_id) do nothing;

  update gg_division_seasons set status = 'closed'
   where mode = 'division' and season_no = v_open.season_no;

  v_next := v_open.season_no + 1;
  insert into gg_division_seasons (season_no, mode, starts_at, ends_at, status)
  values (v_next, 'division', v_open.ends_at, v_open.ends_at + interval '1 month', 'open')
  on conflict (season_no) do update set status = 'open', starts_at = excluded.starts_at, ends_at = excluded.ends_at;

  -- إعادة التعيين آخر الموسم: مفيش نزول — اللاعب يبدأ الموسم الجديد في القسم اللي خلص فيه
  update gg_division_rows
     set season_no = v_next, played = 0, w = 0, d = 0, l = 0, gf = 0, ga = 0, pts = 0,
         block_played = 0, block_pts = 0,
         best_division = division,
         ticket = null, updated_at = v_now
   where mode = 'division';

  return jsonb_build_object('season', v_next, 'closed', v_open.season_no);
end $function$;

-- الاستلام: الباك والكوينز مع بعض، ومرة واحدة
create or replace function public.gg_division_claim()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  v_row public.gg_division_rewards;
  v_before bigint;
  v_after bigint;
  u uuid := auth.uid();
  v_pack text := null;
begin
  if u is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in');
  end if;

  select * into v_row
  from public.gg_division_rewards
  where user_id = u and mode = 'division' and claimed_at is null
  order by season_no desc
  limit 1
  for update;

  if v_row is null then
    return jsonb_build_object('ok', true, 'claimed', false, 'amount', 0, 'pack', null);
  end if;

  if v_row.pack_id is not null then
    insert into public.gg_pack_grant (user_id, pack_id, source)
    values (u, v_row.pack_id, 'division:' || v_row.season_no);
    v_pack := v_row.pack_id;
  end if;

  if coalesce(v_row.amount, 0) > 0 then
    select coins into v_before from public.gg_wallets where user_id = u;
    if v_before is null then
      insert into public.gg_wallets (user_id, coins, updated_at) values (u, 0, now())
      on conflict (user_id) do nothing;
      v_before := 0;
    end if;
    v_after := public.gg_wallet_write(
      p_user => u,
      p_delta => v_row.amount,
      p_source => 'division_reward',
      p_ref => 'division:' || v_row.season_no,
      p_actor => u,
      p_actor_role => 'system',
      p_note => 'مكافأة الديفيجن - المركز ' || v_row.rank
    );
  end if;

  update public.gg_division_rewards
     set claimed_at = now()
   where id = v_row.id and claimed_at is null;

  if not found then raise exception 'reward_already_claimed'; end if;

  return jsonb_build_object('ok', true, 'claimed', true, 'pack', v_pack,
                            'amount', coalesce(v_row.amount, 0), 'rank', v_row.rank,
                            'season', v_row.season_no, 'coins_before', v_before,
                            'coins_after', coalesce(v_after, v_before));
end
$function$;

-- مكافأة اللاعب الحالي (للشاشة): الباك والكوينز والمركز
create or replace function public.gg_division_reward_mine()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  u uuid := auth.uid();
  r public.gg_division_rewards;
  v_open int;
begin
  if u is null then return jsonb_build_object('ok', false, 'error', 'not_signed_in'); end if;
  select season_no into v_open from gg_division_seasons
   where mode = 'division' and status = 'open' order by season_no desc limit 1;
  select * into r from gg_division_rewards
   where user_id = u and mode = 'division' order by season_no desc limit 1;
  if not found then
    return jsonb_build_object('ok', true, 'reward', null, 'season', v_open);
  end if;
  return jsonb_build_object('ok', true, 'season', v_open, 'reward', jsonb_build_object(
    'season', r.season_no, 'rank', r.rank, 'amount', coalesce(r.amount, 0),
    'pack', r.pack_id, 'claimed', r.claimed_at is not null));
end $function$;

-- فرص الباك: نرجّع كمان الباكات الممنوحة (عشان اللاعب يشوف ويفتح مكافأته)
create or replace function public.gg_pack_chances()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  u uuid := auth.uid();
  v_per int;
  v_used int;
  v_grants int;
begin
  if u is null then raise exception 'no_session'; end if;

  v_per := coalesce((
    select value from public.gg_config where key = 'pack_open_per_day'
  ), 5)::int;

  select count(*) into v_used
  from public.gg_pack_win
  where user_id = u and grant_id is null
    and won_at >= public.gg_cairo_today();

  select count(*) into v_grants
  from public.gg_pack_grant
  where user_id = u and used_at is null;

  return jsonb_build_object(
    'chances_left', greatest(v_per - v_used, 0) + v_grants,
    'per_day', v_per,
    'grants', coalesce((
      select jsonb_agg(jsonb_build_object('pack', g.pack_id, 'id', g.id, 'source', g.source))
      from public.gg_pack_grant g
      where g.user_id = u and g.used_at is null
    ), '[]'::jsonb),
    'won', coalesce((
      select jsonb_agg(jsonb_build_object(
        'pack', w.pack_id, 'card', w.card_ref, 'sold', w.sold_at is not null
      ))
      from public.gg_pack_win w where w.user_id = u
    ), '[]'::jsonb)
  );
end
$function$;
