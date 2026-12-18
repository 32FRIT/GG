-- GG division: stored division + points ladder with safety floors + season reset by best division
-- 2026-12-18

-- 0) block columns on the authoritative ladder table
alter table public.gg_division_rows add column if not exists block_played int not null default 0;
alter table public.gg_division_rows add column if not exists block_pts int not null default 0;

-- 1) rules (single place)
create or replace function public.gg_division_promote_at(p_div int) returns int language sql immutable set search_path=public as $$
  select case when p_div in (10,9,8,7) then 18 when p_div in (6,5,4) then 20 else null end::int
$$;

-- أقل عدد نقاط يفضل بيه في نفس القسم بعد 10 ماتشات (أقسام 4-6 بس)
create or replace function public.gg_division_stay_at(p_div int) returns int language sql immutable set search_path=public as $$
  select case when p_div between 4 and 6 then 10 else null end::int
$$;

-- أرضية الأمان: مفيش نزول تحت 9 / 6 / 3 في نفس المرحلة
create or replace function public.gg_division_floor(p_div int) returns int language sql immutable set search_path=public as $$
  select case when p_div <= 3 then 3 when p_div <= 6 then 6 when p_div <= 9 then 9 else 10 end::int
$$;

-- حماية الأقسام 1-3 وسط الموسم (قابلة للتغيير من gg_config بدون نشر)
create or replace function public.gg_division_protect_top3() returns boolean language sql stable set search_path=public as $$
  select coalesce((select value from public.gg_config where key = 'division_protect_top3'), '1') <> '0'
$$;

insert into public.gg_config(key, value) values ('division_protect_top3', '1')
on conflict (key) do nothing;

-- 2) league_my_status: القسم المخزّن هو المصدر + بيانات خط النجاة
create or replace function public.league_my_status()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  me uuid := auth.uid();
  r record; v_rank int; v_stay int;
begin
  if me is null then raise exception 'no_auth'; end if;
  select * into r from public.gg_division_rows where user_id = me and mode = 'division';
  if not found then
    return jsonb_build_object('status', 'ok', 'my_delta', null, 'my_rating', 1000, 'rating', 1000,
      'division', 10, 'round_matches', 0, 'round_points', 0,
      'best_division', 10, 'change', null, 'rank', null,
      'season', null, 'played', 0, 'wins', 0, 'draws', 0, 'losses', 0, 'gain_left_today', 120,
      'stay_at', null, 'need_points', null, 'promote_at', 18, 'block_matches', 10);
  end if;
  v_rank := (select count(*) + 1 from public.gg_division_rows x
    where x.mode = 'division' and x.season_no = r.season_no and x.rating > r.rating)::int;
  v_stay := public.gg_division_stay_at(r.division);
  return jsonb_build_object('status', 'ok', 'my_delta', null,
    'my_rating', r.rating, 'rating', r.rating, 'division', r.division,
    'round_matches', coalesce(r.block_played, 0), 'round_points', coalesce(r.block_pts, 0),
    'best_division', coalesce(r.best_division, r.division), 'change', null,
    'rank', v_rank, 'season', r.season_no, 'played', r.played,
    'wins', r.w, 'draws', r.d, 'losses', r.l,
    'gain_left_today', 120,
    'stay_at', v_stay,
    'need_points', case when v_stay is null then null else greatest(0, v_stay - coalesce(r.block_pts, 0)) end,
    'promote_at', public.gg_division_promote_at(r.division),
    'block_matches', 10);
end $function$;

-- 3) gg_division_apply_for: نقاط + ريتينج + صعود/هبوط بالنقاط مع الأرضيات
create or replace function public.gg_division_apply_for(p_uid uuid, p_match_key text, p_opp_id uuid, p_opp_rating integer, p_gf integer, p_ga integer, p_division integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_season int; v_row public.gg_division_rows; v_score numeric; v_expected numeric;
  v_mult numeric; v_delta int; v_pts int; v_gd int; v_prev int;
  v_div int; v_bp int; v_bpts int; v_change text := null; v_need int; v_prom int;
begin
  if p_uid is null then raise exception 'not_signed_in'; end if;
  if p_gf is null or p_ga is null or p_gf < 0 or p_ga < 0 or p_gf > 30 or p_ga > 30 then
    raise exception 'bad_score';
  end if;
  select s.season_no into v_season from public.gg_division_seasons s
    where s.mode = 'division' and s.status = 'open' order by s.season_no desc limit 1;
  if v_season is null then raise exception 'no_season'; end if;
  insert into public.gg_division_rows (user_id, mode, season_no, division, rating, best_division)
    values (p_uid, 'division', v_season, coalesce(p_division, 10), 1000, coalesce(p_division, 10))
    on conflict (user_id, mode) do nothing;
  select * into v_row from public.gg_division_rows where user_id = p_uid and mode = 'division' for update;
  v_prev := v_row.rating;
  v_score := case when p_gf > p_ga then 1 when p_gf = p_ga then 0.5 else 0 end;
  v_expected := 1 / (1 + power(10, (coalesce(p_opp_rating, v_row.rating) - v_row.rating) / 400.0));
  v_gd := abs(p_gf - p_ga);
  v_mult := case when p_gf = p_ga then 1 when v_gd >= 3 then 1.3 when v_gd = 2 then 1.15 else 1 end;
  v_delta := round(24 * (v_score - v_expected) * v_mult);
  v_pts := case when p_gf > p_ga then 3 when p_gf = p_ga then 1 else 0 end;
  insert into public.gg_division_matches (user_id, mode, season_no, match_key, division, opp_id, opp_rating, gf, ga, rating_delta)
    values (p_uid, 'division', v_season, p_match_key, v_row.division, p_opp_id,
            coalesce(p_opp_rating, v_row.rating), p_gf, p_ga, v_delta);

  -- ---- ladder: block points, promotion, relegation with safety floors ----
  v_div := v_row.division;
  v_bp := coalesce(v_row.block_played, 0);
  v_bpts := coalesce(v_row.block_pts, 0);
  if v_div >= 4 then
    v_bp := v_bp + 1;
    v_bpts := v_bpts + v_pts;
    v_prom := public.gg_division_promote_at(v_div);
    if v_prom is not null and v_bpts >= v_prom then
      v_div := v_div - 1;
      v_change := 'promoted';
      v_bp := 0; v_bpts := 0;
    elsif v_bp >= 10 then
      v_need := public.gg_division_stay_at(v_div);
      -- الهبوط مسموح بس لو مش بيعدّي أرضية الأمان (9/6/3)
      if v_need is not null and v_bpts < v_need and (v_div + 1) <= public.gg_division_floor(v_div) then
        v_div := v_div + 1;
        v_change := 'relegated';
      end if;
      v_bp := 0; v_bpts := 0;
    end if;
  else
    v_bp := 0; v_bpts := 0;
    -- 1-3 بالريتينج؛ ومفيش هبوط من 1-3 وسط الموسم (قابل للتغيير من gg_config)
    if v_div = 3 and v_row.rating + v_delta >= 1300 then
      v_div := 2; v_change := 'promoted';
    elsif v_div = 2 and v_row.rating + v_delta >= 1500 then
      v_div := 1; v_change := 'promoted';
    elsif not public.gg_division_protect_top3() then
      if v_div = 1 and v_row.rating + v_delta < 1450 then
        v_div := 2; v_change := 'relegated';
      elsif v_div = 2 and v_row.rating + v_delta < 1250 then
        v_div := 3; v_change := 'relegated';
      end if;
    end if;
  end if;

  update public.gg_division_rows r set
      played = r.played + 1,
      w = r.w + case when p_gf > p_ga then 1 else 0 end,
      d = r.d + case when p_gf = p_ga then 1 else 0 end,
      l = r.l + case when p_gf < p_ga then 1 else 0 end,
      gf = r.gf + p_gf, ga = r.ga + p_ga,
      pts = r.pts + v_pts,
      rating = greatest(0, r.rating + v_delta),
      division = v_div,
      block_played = v_bp,
      block_pts = v_bpts,
      best_division = least(coalesce(r.best_division, v_div), v_div),
      updated_at = now()
    where r.user_id = p_uid and r.mode = 'division'
    returning * into v_row;
  return jsonb_build_object('ok', true, 'season_no', v_season, 'division', v_row.division,
    'rating', v_row.rating, 'rating_before', v_prev, 'rating_delta', v_delta,
    'pts', v_row.pts, 'block_played', v_row.block_played, 'block_pts', v_row.block_pts,
    'change', v_change, 'best_division', v_row.best_division, 'row', to_jsonb(v_row));
exception when unique_violation then raise exception 'match_already_applied';
end $function$;
