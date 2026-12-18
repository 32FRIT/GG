-- إعادة بناء الريتينجات القديمة من تاريخ الماتشات (مرجع للرجوع بس — مش بيلمس الجدول الشغال)
create table if not exists public.gg_division_rows_restored (
  restored_id bigserial primary key,
  computed_at timestamptz not null default now(),
  reason text,
  user_id uuid not null,
  matches integer not null,
  delta_sum integer not null,
  restored_rating integer not null,
  live_rating integer,
  live_division integer,
  row_data jsonb
);
alter table public.gg_division_rows_restored enable row level security;
revoke all on public.gg_division_rows_restored from anon, authenticated;
revoke all on sequence public.gg_division_rows_restored_restored_id_seq from anon, authenticated;

delete from public.gg_division_rows_restored where reason = 'rebuilt from gg_division_matches 2026-12-18';

insert into public.gg_division_rows_restored(computed_at, reason, user_id, matches, delta_sum, restored_rating, live_rating, live_division, row_data)
select now(), 'rebuilt from gg_division_matches 2026-12-18', m.user_id, m.n, m.s,
       greatest(0, 1000 + m.s), r.rating, r.division, to_jsonb(r)
  from (select user_id, count(*)::int as n, coalesce(sum(rating_delta),0)::int as s
          from public.gg_division_matches where mode = 'division' group by user_id) m
  left join public.gg_division_rows r on r.user_id = m.user_id and r.mode = 'division';

create or replace function public.gg_tmp_r() returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb;
begin
  select jsonb_build_object(
    'rows', count(*),
    'min_rating', min(restored_rating),
    'max_rating', max(restored_rating),
    'sum_matches', sum(matches),
    'top', (select jsonb_agg(t) from (select user_id, matches, restored_rating, live_rating, live_division
                                       from public.gg_division_rows_restored
                                      where reason = 'rebuilt from gg_division_matches 2026-12-18'
                                      order by restored_rating desc limit 8) t),
    'match_rows', (select count(*) from public.gg_division_matches where mode='division')
  ) into v from public.gg_division_rows_restored
   where reason = 'rebuilt from gg_division_matches 2026-12-18';
  return v;
end $function$;
grant execute on function public.gg_tmp_r() to anon, authenticated;
select 'built' as ok;
alter table public.gg_division_rows_restored add column if not exists known_rating integer;
alter table public.gg_division_rows_restored add column if not exists known_source text;

with k(username, rating) as (
  values ('tarek_sh',1527),('sherif_ashery',1459),('salah_masoud',1422),('reda_gamal',1413),
         ('said_ibrahim',1408),('khaled_mounir',1384),('audit_d18',688)
)
update public.gg_division_rows_restored t
   set known_rating = k.rating,
       known_source = 'leaderboard screenshot 2026-12-18 14:25'
  from k join public.gg_profiles p on lower(p.username::text) = k.username
 where p.user_id = t.user_id and t.reason = 'rebuilt from gg_division_matches 2026-12-18';

create or replace function public.gg_tmp_k() returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v jsonb;
begin
  select jsonb_agg(t) into v from (
    select p.username::text as name, r.restored_rating, r.known_rating, r.matches
      from public.gg_division_rows_restored r
      left join public.gg_profiles p on p.user_id = r.user_id
     where r.known_rating is not null
     order by r.known_rating desc) t;
  return v;
end $function$;
grant execute on function public.gg_tmp_k() to anon, authenticated;
select 'ok' as built;
