-- =====================================================================
-- GG NEWS · sql/gg-news-filter.sql
-- فلتر بوستات الماتشات: مش كل ماتش يعمل خبر في الفيد.
-- البوست بيتنشر بس لو واحد من الشروط دي صح:
--   1) فارق ٣ أهداف أو أكتر
--   2) نهائي أو فوز ببطولة (بوستات الكؤوس شغالة من gg_news_on_cup_won زي ما هي)
--   3) أول ماتش في الموسم
--   4) الفريقين تقييمهم ٨٠ أو أكتر
--   5) ديربي معروف — بينشر مهما كانت النتيجة، واسم الديربي بيدخل العنوان
-- الباقي بيتسجل في جداول اللعبة زي ما هو، من غير بوست.
-- الكروت (pack) والانتقالات (transfer) والعقود زي ما هي، مش متأثرة.
-- التنفيذ: Supabase SQL Editor بعد sql/gg-news-events.sql. كل حاجة idempotent.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) قاموس الديربيات (مفاتيح بالـ slug اللي بيطابق أسماء أندية الكتالوج)
-- ---------------------------------------------------------------------
create table if not exists public.gg_news_derbies (
  club_a text not null,
  club_b text not null,
  label  text not null,
  primary key (club_a, club_b)
);
revoke all on public.gg_news_derbies from public, anon, authenticated;

-- نفس tiClubSlug بتاعة الكلاينت: حروف صغيرة، من غير تشكيل، وكل حاجة مش
-- حرف/رقم بتبقى شرطة. «Atlético Madrid» و«Atletico Madrid» بيبقوا نفس المفتاح.
create or replace function public.gg_news_slug(p text) returns text
language sql immutable as $$
  select btrim(regexp_replace(
           lower(translate(coalesce(p, ''),
             'áàâäãåéèêëíìîïóòôöõúùûüñçšžýÿÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇŠŽÝ',
             'aaaaaaeeeeiiiiooooouuuuncszyyaaaaaaeeeeiiiiooooouuuuncszyy')),
           '[^a-z0-9]+', '-', 'g'), '-');
$$;

insert into public.gg_news_derbies (club_a, club_b, label) values
  ('real-madrid',        'barcelona',            'الكلاسيكو'),
  ('atletico-madrid',    'real-madrid',          'ديربي مدريد'),
  ('barcelona',          'espanyol',             'ديربي برشلونة'),
  ('barcelona',          'rcd-espanyol',         'ديربي برشلونة'),
  ('real-betis',         'sevilla',              'ديربي إشبيلية'),
  ('everton',            'liverpool',            'ديربي ميرسيسايد'),
  ('arsenal',            'tottenham-hotspur',    'ديربي شمال لندن'),
  ('manchester-city',    'manchester-united',    'ديربي مانشستر'),
  ('ac-milan',           'inter',                'ديربي ميلانو'),
  ('ac-milan',           'inter-milan',          'ديربي ميلانو'),
  ('juventus',           'torino',               'ديربي تورينو'),
  ('lazio',              'roma',                 'ديربي روما'),
  ('lazio',              'as-roma',              'ديربي روما'),
  ('bayern-munich',      'borussia-dortmund',    'الكلاسيكو الألماني'),
  ('marseille',          'paris-saint-germain',  'الكلاسيكو الفرنسي')
on conflict (club_a, club_b) do update set label = excluded.label;

create or replace function public.gg_news_derby(p_a text, p_b text) returns text
language sql stable security definer set search_path = public as $$
  select d.label
    from public.gg_news_derbies d
   where (d.club_a = public.gg_news_slug(p_a) and d.club_b = public.gg_news_slug(p_b))
      or (d.club_a = public.gg_news_slug(p_b) and d.club_b = public.gg_news_slug(p_a))
   limit 1;
$$;

-- ---------------------------------------------------------------------
-- 2) قرار النشر — مكان واحد للفلتر كله
-- ---------------------------------------------------------------------
create or replace function public.gg_news_match_postable(
  p_gf     int,
  p_ga     int,
  p_first  boolean default false,   -- أول ماتش في الموسم
  p_final  boolean default false,   -- نهائي / آخر جولة
  p_ovr_a  int     default null,    -- تقييم فريقي
  p_ovr_b  int     default null,    -- تقييم فريق الخصم
  p_derby  text    default null     -- اسم الديربي لو الماتش ديربي
) returns boolean
language sql immutable as $$
  select coalesce(btrim(p_derby), '') <> ''
      or coalesce(p_final, false)
      or coalesce(p_first, false)
      or abs(coalesce(p_gf, 0) - coalesce(p_ga, 0)) >= 3
      or (coalesce(p_ovr_a, 0) >= 80 and coalesce(p_ovr_b, 0) >= 80);
$$;

-- ---------------------------------------------------------------------
-- 3) تقييم الفريق — من التشكيلة الأساسية (11 كارت) في gg_state
-- ---------------------------------------------------------------------
create or replace function public.gg_news_squad_ovr(p_uid uuid) returns int
language sql stable security definer set search_path = public as $$
  select round(avg(c.rating))::int
    from public.gg_state s
    cross join lateral jsonb_array_elements_text(coalesce(s.club -> 'starters', '[]'::jsonb)) as e(card_ref)
    join public.gg_card_catalog c on c.card_ref = e.card_ref
   where s.user_id = p_uid;
$$;

-- ---------------------------------------------------------------------
-- 4) طرفي جولة الموسم: النادي والتقييم من state بتاع gg_season_runs
--    (الموسم هو الوضع الوحيد اللي الأندية فيه أندية حقيقية معروفة على السيرفر)
-- ---------------------------------------------------------------------
create or replace function public.gg_news_season_sides(p_uid uuid, p_season int, p_round int)
returns table (club_a text, club_b text, ovr_a int, ovr_b int, is_last boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  st jsonb;
  v_me text;
  v_opp text;
  v_club_a text; v_club_b text;
  v_ovr_a int; v_ovr_b int;
  v_last int;
begin
  select r.state into st
    from public.gg_season_runs r
   where r.user_id = p_uid and r.season = p_season;
  if st is null then return; end if;

  select c ->> 'id' into v_me
    from jsonb_array_elements(coalesce(st -> 'clubs', '[]'::jsonb)) c
   where coalesce((c ->> 'mine')::boolean, false)
   limit 1;
  v_me := coalesce(v_me, 'me');

  select case when p ->> 0 = v_me then p ->> 1 else p ->> 0 end into v_opp
    from jsonb_array_elements(coalesce(st -> 'fixtures' -> p_round, '[]'::jsonb)) p
   where p ->> 0 = v_me or p ->> 1 = v_me
   limit 1;

  select c ->> 'club',
         (select round(avg((x ->> 'r')::numeric))::int
            from jsonb_array_elements(coalesce(c -> 'squad', '[]'::jsonb)) x)
    into v_club_a, v_ovr_a
    from jsonb_array_elements(coalesce(st -> 'clubs', '[]'::jsonb)) c
   where c ->> 'id' = v_me
   limit 1;

  select c ->> 'club',
         (select round(avg((x ->> 'r')::numeric))::int
            from jsonb_array_elements(coalesce(c -> 'squad', '[]'::jsonb)) x)
    into v_club_b, v_ovr_b
    from jsonb_array_elements(coalesce(st -> 'clubs', '[]'::jsonb)) c
   where c ->> 'id' = v_opp
   limit 1;

  v_last := jsonb_array_length(coalesce(st -> 'fixtures', '[]'::jsonb)) - 1;

  club_a := v_club_a;
  club_b := v_club_b;
  ovr_a  := v_ovr_a;
  ovr_b  := v_ovr_b;
  is_last := (p_round is not null and v_last >= 0 and p_round >= v_last);
  return next;
end $$;

-- ---------------------------------------------------------------------
-- 5) نوع البوست «ديربي»
-- ---------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.gg_news'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.gg_news drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.gg_news add constraint gg_news_kind_check
  check (kind in ('transfer', 'contract', 'fixture', 'result', 'coach', 'pack', 'match', 'cup', 'derby'));

-- ---------------------------------------------------------------------
-- 6) تريجر ماتشات الديفيجن — بالفلتر
--    الديفيجن مش متسجل فيه أندية على السيرفر (كل لاعب بيلعب بتشكيلته)،
--    فالديربي مش بيتحسب هنا. تقييم الفريق بيتحسب من تشكيلة اللاعبين.
-- ---------------------------------------------------------------------
create or replace function public.gg_news_on_division_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_user text; v_opp text; v_verb text; v_delta text;
  v_first boolean; v_ovr_a int; v_ovr_b int;
begin
  begin
    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;

    /* أول ماتش في الموسم = مفيش ماتش قبله لنفس اللاعب في نفس رقم الموسم */
    v_first := not exists (
      select 1 from public.gg_division_matches m
       where m.user_id = new.user_id
         and m.season_no = new.season_no
         and (m.created_at, m.id) < (new.created_at, new.id)
    );

    v_ovr_a := public.gg_news_squad_ovr(new.user_id);
    if new.opp_id is not null then
      v_ovr_b := public.gg_news_squad_ovr(new.opp_id);
    end if;

    if not public.gg_news_match_postable(new.gf, new.ga, v_first, false, v_ovr_a, v_ovr_b, null) then
      return new;
    end if;

    v_opp := public.gg_news_uname(new.opp_id);
    v_verb := case when new.gf > new.ga then 'كسب'
                   when new.gf = new.ga then 'تعادل'
                   else 'خسر' end;
    v_delta := case when coalesce(new.rating_delta, 0) >= 0
                    then '+' || coalesce(new.rating_delta, 0)::text
                    else coalesce(new.rating_delta, 0)::text end;

    perform public.gg_news_push(
      'match',
      'div:' || coalesce(new.match_key, new.id::text),
      new.user_id,
      v_user || ' ' || v_verb || ' بنتيجة ' || public.gg_news_score(new.gf, new.ga)
        || ' في ديفيجن ' || coalesce(new.division::text, '-'),
      case when v_opp is not null then 'الخصم: ' || v_opp || '. ' else '' end
        || 'الريتينج ' || v_delta || '.',
      jsonb_build_object(
        'home_score', new.gf,
        'away_score', new.ga,
        'competition', 'ديفيجن',
        'source', 'ديفيجن',
        'published_at', coalesce(new.created_at, now()))
    );
  exception when others then
    null;
  end;
  return new;
end $$;

drop trigger if exists gg_news_division_match_trg on public.gg_division_matches;
create trigger gg_news_division_match_trg
  after insert on public.gg_division_matches
  for each row execute function public.gg_news_on_division_match();

-- ---------------------------------------------------------------------
-- 7) تريجر جولات الموسم — بالفلتر + اسم الديربي ولوجوهات الناديين
-- ---------------------------------------------------------------------
create or replace function public.gg_news_on_season_round() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_user text; v_verb text;
  s record;
  v_derby text; v_kind text; v_title text; v_body text;
begin
  begin
    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;
    if new.gf is null or new.ga is null then return new; end if;

    select * into s from public.gg_news_season_sides(new.user_id, new.season, new.round);
    v_derby := public.gg_news_derby(s.club_a, s.club_b);

    if not public.gg_news_match_postable(
         new.gf, new.ga,
         coalesce(new.round, 0) = 0,      -- أول جولة في الموسم
         coalesce(s.is_last, false),      -- آخر جولة
         s.ovr_a, s.ovr_b,
         v_derby) then
      return new;
    end if;

    v_verb := case when new.gf > new.ga then 'كسب'
                   when new.gf = new.ga then 'تعادل'
                   else 'خسر' end;

    v_kind := case when v_derby is not null then 'derby' else 'match' end;

    v_title := case when v_derby is not null
                    then v_derby || ': ' || v_user || ' ' || v_verb || ' بنتيجة '
                         || public.gg_news_score(new.gf, new.ga)
                    else v_user || ' ' || v_verb || ' بنتيجة '
                         || public.gg_news_score(new.gf, new.ga) || ' في الموسم' end;

    v_body := case when v_derby is not null
                   then 'الجولة ' || (coalesce(new.round, 0) + 1) || ' في الموسم.'
                   else 'الجولة ' || (coalesce(new.round, 0) + 1) || ' خلصت.' end
              || ' النتيجة محسوبة على السيرفر.';

    perform public.gg_news_push(
      v_kind,
      'season:' || new.user_id || ':' || new.season || ':' || new.round,
      new.user_id,
      v_title,
      v_body,
      jsonb_build_object(
        'home_score', new.gf,
        'away_score', new.ga,
        'home_club', public.gg_news_slug(s.club_a),
        'away_club', public.gg_news_slug(s.club_b),
        'competition', 'الموسم',
        'source', 'الموسم',
        'published_at', coalesce(new.ended_at, new.created_at, now()))
    );
  exception when others then
    null;
  end;
  return new;
end $$;

drop trigger if exists gg_news_season_round_trg on public.gg_season_rounds;
create trigger gg_news_season_round_trg
  after insert on public.gg_season_rounds
  for each row execute function public.gg_news_on_season_round();

-- ---------------------------------------------------------------------
-- 8) صلاحيات: الدالة الجديدة للسيرفر بس (زي gg_news_push)
-- ---------------------------------------------------------------------
revoke all on function public.gg_news_squad_ovr(uuid) from public, anon, authenticated;
revoke all on function public.gg_news_season_sides(uuid, int, int) from public, anon, authenticated;
