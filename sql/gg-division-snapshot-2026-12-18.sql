-- ============ نسخة احتياطية لجدول الأقسام/الريتينجات قبل أي انتقال موسم ============
create table if not exists public.gg_division_rows_backup (
  backup_id bigserial primary key,
  taken_at timestamptz not null default now(),
  reason text,
  season_no integer,
  row_data jsonb not null
);
alter table public.gg_division_rows_backup enable row level security;
revoke all on public.gg_division_rows_backup from anon, authenticated;
revoke all on sequence public.gg_division_rows_backup_backup_id_seq from anon, authenticated;

create or replace function public.gg_division_snapshot(p_reason text)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $function$
declare v_n integer;
begin
  insert into public.gg_division_rows_backup(taken_at, reason, season_no, row_data)
  select now(), coalesce(p_reason, 'manual'), r.season_no, to_jsonb(r)
    from public.gg_division_rows r
   where r.mode = 'division';
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
revoke all on function public.gg_division_snapshot(text) from anon, authenticated;

-- ============ tick: snapshot قبل أي إعادة تعيين ============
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

  -- نسخة كاملة من الأقسام والريتينجات قبل أي تغيير (شبكة أمان)
  perform public.gg_division_snapshot('before season ' || v_open.season_no || ' reset');

  v_next := v_open.season_no + 1;
  insert into gg_division_seasons (season_no, mode, starts_at, ends_at, status)
  values (v_next, 'division', v_open.ends_at, v_open.ends_at + interval '1 month', 'open')
  on conflict (season_no) do update set status = 'open', starts_at = excluded.starts_at, ends_at = excluded.ends_at;

  update gg_division_rows
     set season_no = v_next, played = 0, w = 0, d = 0, l = 0, gf = 0, ga = 0, pts = 0,
         block_played = 0, block_pts = 0,
         rating = greatest(1000, 1000 + round((greatest(1000, coalesce(rating, 1000)) - 1000) * 0.6)::int),
         division = public.gg_division_band(greatest(1000, 1000 + round((greatest(1000, coalesce(rating, 1000)) - 1000) * 0.6)::int)),
         best_division = public.gg_division_band(greatest(1000, 1000 + round((greatest(1000, coalesce(rating, 1000)) - 1000) * 0.6)::int)),
         ticket = null, updated_at = v_now
   where mode = 'division';

  return jsonb_build_object('season', v_next, 'closed', v_open.season_no);
end $function$;

-- خط أساس دلوقتي
select public.gg_division_snapshot('baseline 2026-12-18 after rating v2') as snapshotted,
       (select count(*) from public.gg_division_rows_backup) as backup_rows;
