-- ============ GG division: القسم من الريتينج (0-1500) ============
create or replace function public.gg_division_band(p_rating integer)
returns integer language sql immutable as $function$
  select case
    when coalesce(p_rating,0) >= 1500 then 1
    when p_rating >= 1200 then 2
    when p_rating >= 900  then 3
    when p_rating >= 700  then 4
    when p_rating >= 500  then 5
    when p_rating >= 400  then 6
    when p_rating >= 300  then 7
    when p_rating >= 200  then 8
    when p_rating >= 100  then 9
    else 10 end;
$function$;
grant execute on function public.gg_division_band(integer) to anon, authenticated;

create or replace function public.gg_division_next_at(p_rating integer)
returns integer language sql immutable as $function$
  select case
    when coalesce(p_rating,0) >= 1500 then null
    when p_rating >= 1200 then 1500
    when p_rating >= 900  then 1200
    when p_rating >= 700  then 900
    when p_rating >= 500  then 700
    when p_rating >= 400  then 500
    when p_rating >= 300  then 400
    when p_rating >= 200  then 300
    when p_rating >= 100  then 200
    else 100 end;
$function$;
grant execute on function public.gg_division_next_at(integer) to anon, authenticated;

alter table public.gg_division_rows alter column rating set default 0;

-- ============ apply_for: ريتينج بس، مفيش نقاط ============
create or replace function public.gg_division_apply_for(p_uid uuid, p_match_key text, p_opp_id uuid, p_opp_rating integer, p_gf integer, p_ga integer, p_division integer)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_season int; v_row public.gg_division_rows; v_score numeric; v_expected numeric;
  v_mult numeric; v_delta int; v_pts int; v_gd int; v_prev int; v_rating int; v_div int;
  v_change text := null;
begin
  if p_uid is null then raise exception 'not_signed_in'; end if;
  if p_gf is null or p_ga is null or p_gf < 0 or p_ga < 0 or p_gf > 30 or p_ga > 30 then
    raise exception 'bad_score';
  end if;
  select s.season_no into v_season from public.gg_division_seasons s
    where s.mode = 'division' and s.status = 'open' order by s.season_no desc limit 1;
  if v_season is null then raise exception 'no_season'; end if;
  insert into public.gg_division_rows (user_id, mode, season_no, division, rating, best_division)
    values (p_uid, 'division', v_season, 10, 0, 10)
    on conflict (user_id, mode) do nothing;
  select * into v_row from public.gg_division_rows where user_id = p_uid and mode = 'division' for update;
  v_prev := greatest(0, coalesce(v_row.rating, 0));
  v_score := case when p_gf > p_ga then 1 when p_gf = p_ga then 0.5 else 0 end;
  v_expected := 1 / (1 + power(10, (greatest(0, coalesce(p_opp_rating, v_prev)) - v_prev) / 400.0));
  v_gd := abs(p_gf - p_ga);
  v_mult := case when p_gf = p_ga then 1 when v_gd >= 3 then 1.3 when v_gd = 2 then 1.15 else 1 end;
  v_delta := round(24 * (v_score - v_expected) * v_mult);
  v_pts := case when p_gf > p_ga then 3 when p_gf = p_ga then 1 else 0 end;
  insert into public.gg_division_matches (user_id, mode, season_no, match_key, division, opp_id, opp_rating, gf, ga, rating_delta)
    values (p_uid, 'division', v_season, p_match_key, v_row.division, p_opp_id,
            greatest(0, coalesce(p_opp_rating, v_prev)), p_gf, p_ga, v_delta);

  v_rating := greatest(0, v_prev + v_delta);
  v_div := public.gg_division_band(v_rating);
  if v_div < v_row.division then v_change := 'promoted';
  elsif v_div > v_row.division then v_change := 'relegated';
  end if;

  update public.gg_division_rows r set
      played = r.played + 1,
      w = r.w + case when p_gf > p_ga then 1 else 0 end,
      d = r.d + case when p_gf = p_ga then 1 else 0 end,
      l = r.l + case when p_gf < p_ga then 1 else 0 end,
      gf = r.gf + p_gf, ga = r.ga + p_ga,
      pts = r.pts + v_pts,
      rating = v_rating,
      division = v_div,
      block_played = 0,
      block_pts = 0,
      best_division = least(coalesce(r.best_division, v_div), v_div),
      updated_at = now()
    where r.user_id = p_uid and r.mode = 'division'
    returning * into v_row;
  return jsonb_build_object('ok', true, 'season_no', v_season, 'division', v_row.division,
    'rating', v_row.rating, 'rating_before', v_prev, 'rating_delta', v_delta,
    'change', v_change, 'best_division', v_row.best_division);
exception when unique_violation then raise exception 'match_already_applied';
end $function$;

-- ============ league_my_status: قسم + ريتينج + المسافة للقسم اللي فوق ============
create or replace function public.league_my_status()
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  me uuid := auth.uid();
  r record; v_rank int; v_rating int; v_div int; v_next int; v_from int;
begin
  if me is null then raise exception 'no_auth'; end if;
  select * into r from public.gg_division_rows where user_id = me and mode = 'division';
  if not found then
    return jsonb_build_object('status','ok','my_delta',null,'my_rating',0,'rating',0,
      'division',10,'round_matches',0,'round_points',0,'best_division',10,'change',null,'rank',null,
      'season',null,'played',0,'wins',0,'draws',0,'losses',0,'gain_left_today',120,
      'stay_at',null,'need_points',null,'promote_at',null,'block_matches',null,
      'next_division',9,'next_at',100,'rating_to_next',100,'band_from',0);
  end if;
  v_rating := greatest(0, coalesce(r.rating, 0));
  v_div := public.gg_division_band(v_rating);
  if v_div <= 3 then
    v_rank := (select count(*) + 1 from public.gg_division_rows x
      where x.mode = 'division' and x.season_no = r.season_no and x.division <= 3 and x.rating > v_rating)::int;
  end if;
  v_next := public.gg_division_next_at(v_rating);
  v_from := case v_div when 1 then 1500 when 2 then 1200 when 3 then 900 when 4 then 700 when 5 then 500
                       when 6 then 400 when 7 then 300 when 8 then 200 when 9 then 100 else 0 end;
  return jsonb_build_object('status','ok','my_delta',null,
    'my_rating', v_rating, 'rating', v_rating, 'division', v_div,
    'round_matches', 0, 'round_points', 0,
    'best_division', coalesce(r.best_division, v_div), 'change', null,
    'rank', v_rank, 'season', r.season_no, 'played', r.played,
    'wins', r.w, 'draws', r.d, 'losses', r.l, 'gain_left_today', 120,
    'stay_at', null, 'need_points', null, 'promote_at', null, 'block_matches', null,
    'next_division', case when v_next is null then null else v_div - 1 end,
    'next_at', v_next,
    'rating_to_next', case when v_next is null then 0 else greatest(0, v_next - v_rating) end,
    'band_from', v_from);
end $function$;

-- ============ tick: soft reset = round(rating*0.6) والقسم من الريتينج ============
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

  -- إعادة التعيين: soft reset للريتينج (×0.6) والقسم بيتحسب من الريتينج الجديد
  update gg_division_rows
     set season_no = v_next, played = 0, w = 0, d = 0, l = 0, gf = 0, ga = 0, pts = 0,
         block_played = 0, block_pts = 0,
         rating = greatest(0, round(coalesce(rating, 0) * 0.6)::int),
         division = public.gg_division_band(greatest(0, round(coalesce(rating, 0) * 0.6)::int)),
         best_division = public.gg_division_band(greatest(0, round(coalesce(rating, 0) * 0.6)::int)),
         ticket = null, updated_at = v_now
   where mode = 'division';

  return jsonb_build_object('season', v_next, 'closed', v_open.season_no);
end $function$;

-- ============ اللاعبين الحاليين: ريتينج صفر وقسم 10 ============
update public.gg_division_rows
   set rating = 0, division = 10, best_division = 10,
       block_played = 0, block_pts = 0, updated_at = now()
 where mode = 'division';

select public.gg_division_band(0) as b0, public.gg_division_band(1500) as b1500,
       count(*) filter (where rating = 0 and division = 10) as wiped,
       count(*) as total
  from public.gg_division_rows where mode = 'division';
