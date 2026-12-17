-- =====================================================================
-- GG NEWS · sql/gg-news-filter.sql
-- مطابق للحي بتاريخ ١٧ ديسمبر ٢٠٢٦ — الدالة الفعالة gg_news_squad_ovr_v2
--
-- فلتر بوستات الماتشات:
--   الموسم   → gg_news_match_postable (فرق ٣ أهداف، أول جولة، آخر جولة،
--              الفريقين ٨٠+، ديربي)
--   الديفيجن → تريجر gg_news_on_division_match بشروطه الأربعة
--              (فرق أهداف، الفريقين ٨٠+، مفاجأة، تحرك ترتيب ٢٠ نقطة)
--              + سقف ٢٠ بوست ديفيجن في اليوم
--
-- ⚠ تعريفات الدوال تحت منقولة حرفيًا من pg_get_functiondef في قاعدة البيانات.
--   ممنوع تتعدل بالتحرير اليدوي: تتعدل في القاعدة الأول، وبعدها يتولّد الملف
--   من pg_get_functiondef تاني. أي فرق بين الملف والقاعدة معناه إن الملف قديم.
--
-- التنفيذ: Supabase SQL Editor. كل حاجة idempotent.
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

-- ---------------------------------------------------------------------
-- 2) الدوال — منقولة حرفيًا من pg_get_functiondef
-- ---------------------------------------------------------------------

-- gg_news_slug: تنضيف الاسم لكي ديربي: حروف صغيرة، من غير تشكيل، وكل حاجة مش حرف/رقم بتبقى شرطة.
CREATE OR REPLACE FUNCTION public.gg_news_slug(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  select btrim(regexp_replace(
           lower(translate(coalesce(p, ''),
             'áàâäãåéèêëíìîïóòôöõúùûüñçšžýÿÁÀÂÄÃÅÉÈÊËÍÌÎÏÓÒÔÖÕÚÙÛÜÑÇŠŽÝ',
             'aaaaaaeeeeiiiiooooouuuuncszyyaaaaaaeeeeiiiiooooouuuuncszyy')),
           '[^a-z0-9]+', '-', 'g'), '-');
$function$

-- gg_news_derby: اسم الديربي لو الماتش بين ناديين معروفين، وإلا NULL.
CREATE OR REPLACE FUNCTION public.gg_news_derby(p_a text, p_b text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select d.label
    from public.gg_news_derbies d
   where (d.club_a = public.gg_news_slug(p_a) and d.club_b = public.gg_news_slug(p_b))
      or (d.club_a = public.gg_news_slug(p_b) and d.club_b = public.gg_news_slug(p_a))
   limit 1;
$function$

-- gg_news_match_postable: قرار النشر في الموسم — مكان واحد لشروط الموسم.
CREATE OR REPLACE FUNCTION public.gg_news_match_postable(p_gf integer, p_ga integer, p_first boolean DEFAULT false, p_final boolean DEFAULT false, p_ovr_a integer DEFAULT NULL::integer, p_ovr_b integer DEFAULT NULL::integer, p_derby text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'pg_catalog', 'public', 'extensions', 'pg_temp'
AS $function$
  select coalesce(btrim(p_derby), '') <> ''
      or coalesce(p_final, false)
      or coalesce(p_first, false)
      or abs(coalesce(p_gf, 0) - coalesce(p_ga, 0)) >= 3
      or (coalesce(p_ovr_a, 0) >= 80 and coalesce(p_ovr_b, 0) >= 80);
$function$

-- gg_news_squad_ovr: قديمة (superseded): كانت بتقرا gg_state وتقارن الاسم بـcard_ref فبترجع NULL دايمًا. سايبينها للتوافق، مفيش حاجة بتنادي عليها.
CREATE OR REPLACE FUNCTION public.gg_news_squad_ovr(p_uid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select round(avg(c.rating))::int
    from public.gg_state s
    cross join lateral jsonb_array_elements_text(coalesce(s.club -> 'starters', '[]'::jsonb)) as e(card_ref)
    join public.gg_card_catalog c on c.card_ref = e.card_ref
   where s.user_id = p_uid;
$function$

-- gg_news_squad_ovr_v2: الفعالة: تقييم التشكيلة الأساسية من حفظ اللاعب الحي في gg_profiles، مطابقة بـcard_ref، وبترجع NULL لو أقل من ٩ من الـ١١ اتحلّوا.
CREATE OR REPLACE FUNCTION public.gg_news_squad_ovr_v2(p_uid uuid)
 RETURNS integer
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ with club as ( select (p.data ->> 'gg_guest_progress_v1')::jsonb -> 'club' as c from public.gg_profiles p where p.user_id = p_uid and left(coalesce(p.data ->> 'gg_guest_progress_v1', ''), 1) = '{' limit 1 ), rated as ( select cc.rating from club cross join lateral jsonb_array_elements_text(coalesce(club.c -> 'starters', '[]'::jsonb)) as e(card_ref) join public.gg_card_catalog cc on cc.card_ref = e.card_ref ) select case when count(*) >= 9 then round(avg(rating))::int end from rated; $function$

-- gg_news_season_sides: طرفي جولة الموسم (النادي والتقييم) من state بتاع gg_season_runs.
CREATE OR REPLACE FUNCTION public.gg_news_season_sides(p_uid uuid, p_season integer, p_round integer)
 RETURNS TABLE(club_a text, club_b text, ovr_a integer, ovr_b integer, is_last boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$

-- gg_news_on_division_match: تريجر ماتشات الديفيجن — بالفلتر والسقف اليومي، وبينادي gg_news_squad_ovr_v2.
CREATE OR REPLACE FUNCTION public.gg_news_on_division_match()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
declare
  v_user text; v_opp text; v_verb text; v_delta text;
  v_ovr_a int; v_ovr_b int; v_diff int; v_notable boolean := false;
  v_cap int := 20; v_today int; v_reason text := '';
begin
  begin
    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;
    if new.gf is null or new.ga is null then return new; end if;

    v_ovr_a := public.gg_news_squad_ovr_v2(new.user_id);
    if new.opp_id is not null then v_ovr_b := public.gg_news_squad_ovr_v2(new.opp_id); end if;
    v_diff := abs(coalesce(new.gf,0) - coalesce(new.ga,0));

    /* 1) فرق أهداف 3 أو أكتر */
    if v_diff >= 3 then v_notable := true; v_reason := 'فرق أهداف'; end if;
    /* 2) ماتش كبير: الفريقين 80+ */
    if coalesce(v_ovr_a,0) >= 80 and coalesce(v_ovr_b,0) >= 80 then v_notable := true; v_reason := 'ماتش كبير'; end if;
    /* 3) مفاجأة: فرق تقييم التشكيلتين 5+ والنتيجة ضد الترشيح */
    if abs(coalesce(v_ovr_a,0) - coalesce(v_ovr_b,0)) >= 5
       and ((coalesce(v_ovr_a,0) < coalesce(v_ovr_b,0) and new.gf > new.ga)
         or (coalesce(v_ovr_a,0) > coalesce(v_ovr_b,0) and new.gf < new.ga)) then
      v_notable := true; v_reason := 'مفاجأة';
    end if;
    /* 4) تحرك ترتيب كبير: 20 نقطة تقييم أو أكتر في ماتش واحد */
    if abs(coalesce(new.rating_delta,0)) >= 20 then v_notable := true; v_reason := 'تحرك ترتيب'; end if;

    if not v_notable then return new; end if;

    /* سقف يومي (بتوقيت القاهرة) عشان الفيد مايغرقش */
    select count(*) into v_today from public.gg_news
     where event_ref like 'div:%'
       and published_at >= (date_trunc('day', (now() at time zone 'Africa/Cairo')) at time zone 'Africa/Cairo');
    if v_today >= v_cap then return new; end if;

    v_opp := public.gg_news_uname(new.opp_id);
    v_verb := case when new.gf > new.ga then 'كسب' when new.gf = new.ga then 'تعادل' else 'خسر' end;
    v_delta := case when coalesce(new.rating_delta,0) >= 0 then '+' || coalesce(new.rating_delta,0)::text else coalesce(new.rating_delta,0)::text end;

    perform public.gg_news_push('match','div:' || coalesce(new.match_key,new.id::text), new.user_id,
      v_user || ' ' || v_verb || ' بنتيجة ' || public.gg_news_score(new.gf,new.ga) || ' في ديفيجن ' || coalesce(new.division::text,'-'),
      case when v_opp is not null then 'الخصم: ' || v_opp || '. ' else '' end || 'الريتينج ' || v_delta || '. ' || v_reason || '.',
      jsonb_build_object('home_score',new.gf,'away_score',new.ga,'competition','ديفيجن','source','ديفيجن','published_at',coalesce(new.created_at,now())));
  exception when others then null; end;
  return new;
end $function$

-- gg_news_on_season_round: تريجر جولات الموسم — بالفلتر + اسم الديربي ولوجوهات الناديين.
CREATE OR REPLACE FUNCTION public.gg_news_on_season_round()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
end $function$

-- ---------------------------------------------------------------------
-- 3) نوع البوست «ديربي»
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
-- 4) تريجر ماتشات الديفيجن
-- ---------------------------------------------------------------------
drop trigger if exists gg_news_division_match_trg on public.gg_division_matches;
create trigger gg_news_division_match_trg
  after insert on public.gg_division_matches
  for each row execute function public.gg_news_on_division_match();

-- ---------------------------------------------------------------------
-- 5) تريجر جولات الموسم
-- ---------------------------------------------------------------------
drop trigger if exists gg_news_season_round_trg on public.gg_season_rounds;
create trigger gg_news_season_round_trg
  after insert on public.gg_season_rounds
  for each row execute function public.gg_news_on_season_round();

-- ---------------------------------------------------------------------
-- 6) صلاحيات: الدوال دي للسيرفر بس (زي gg_news_push)
-- ---------------------------------------------------------------------
revoke all on function public.gg_news_squad_ovr(uuid) from public, anon, authenticated;
revoke all on function public.gg_news_squad_ovr_v2(uuid) from public, anon, authenticated;
revoke all on function public.gg_news_season_sides(uuid, int, int) from public, anon, authenticated;
