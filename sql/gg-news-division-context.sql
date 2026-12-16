-- =====================================================================
-- GG NEWS · sql/gg-news-division-context.sql
-- سياق الماتش في الديفيجن: أندية الطرفين وتقييم الفريقين.
--
-- المشكلة: تريجر بوستات الديفيجن (gg_news_on_division_match) كان بيمرر
-- دايماً p_derby = null، وتقييم الفريق كان بييجي من gg_news_squad_ovr،
-- والدالة دي بتقارن أسماء اللاعيبة في gg_state.club->'starters' مع
-- gg_card_catalog.card_ref (معرّفات) فبترجع null لكل لاعب. النتيجة:
-- قاعدة «ديربي» وقاعدة «الاتنين 80+» مش بيشتغلوا في الديفيجن خالص.
--
-- الحل: صف ماتش الديفيجن بقى بيحمل أندية الطرفين وتقييم الفريقين،
-- والقواعد بتقرأ منهم. الأعمدة nullable، فالصفوف القديمة بتفضل شغالة
-- بالسلوك القديم بالظبط (fallback) من غير أي تغيير في نتايجها.
--
-- مين بيكتب الأعمدة: دالة السيرفر gg_division_apply (عن طريق gg-season
-- div_finish) — السيرفر هو اللي بيعرف نادي اللاعب من gg_season_runs
-- ونادي الخصم من teamNameOf(opp_id)، وتقييم فريقه من الـxi اللي لعبت،
-- وتقييم الخصم من فريق الخصم اللي السيرفر ولّده. مفيش أي قيمة بتيجي من
-- المتصفح، فمفيش باب لتزوير ديربي أو تقييم.
--
-- التنفيذ: Supabase SQL Editor بعد sql/gg-news-filter.sql. كل حاجة idempotent.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) أعمدة السياق على صف الماتش
-- ---------------------------------------------------------------------
alter table public.gg_division_matches
  add column if not exists club_a text,
  add column if not exists club_b text,
  add column if not exists ovr_a  int,
  add column if not exists ovr_b  int;

comment on column public.gg_division_matches.club_a is 'نادي اللاعب وقت الماتش (من gg_season_runs)';
comment on column public.gg_division_matches.club_b is 'نادي الخصم لو الخصم لاعب حقيقي (من teamNameOf)';
comment on column public.gg_division_matches.ovr_a  is 'متوسط تقييم التشكيلة اللي لعبت (11 كارت)';
comment on column public.gg_division_matches.ovr_b  is 'متوسط تقييم فريق الخصم اللي لعبت ضده';

-- ---------------------------------------------------------------------
-- 2) gg_division_apply_for: بتستقبل السياق وتخزنه في الصف
--    الأربعة اللي في الآخر optional — أي نداء قديم بـ6 باراميترز يفضل شغال
--    (بنمسح التوقيع القديم الأول عشان مايبقاش فيه overload ملتبس).
-- ---------------------------------------------------------------------
drop function if exists public.gg_division_apply(text, uuid, integer, integer, integer, integer);
drop function if exists public.gg_division_apply_for(uuid, text, uuid, integer, integer, integer, integer);

create or replace function public.gg_division_apply(
  p_match_key  text,
  p_opp_id     uuid,
  p_opp_rating integer,
  p_gf         integer,
  p_ga         integer,
  p_division   integer,
  p_club_a     text default null,
  p_club_b     text default null,
  p_ovr_a      integer default null,
  p_ovr_b      integer default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  return public.gg_division_apply_for(
    auth.uid(), p_match_key, p_opp_id, p_opp_rating, p_gf, p_ga, p_division,
    p_club_a, p_club_b, p_ovr_a, p_ovr_b);
end $$;

create or replace function public.gg_division_apply_for(
  p_uid        uuid,
  p_match_key  text,
  p_opp_id     uuid,
  p_opp_rating integer,
  p_gf         integer,
  p_ga         integer,
  p_division   integer,
  p_club_a     text default null,
  p_club_b     text default null,
  p_ovr_a      integer default null,
  p_ovr_b      integer default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_season int;
  v_row public.gg_division_rows;
  v_score numeric;
  v_expected numeric;
  v_mult numeric;
  v_delta int;
  v_pts int;
  v_gd int;
  v_prev int;
  v_club_a text;
  v_club_b text;
begin
  if p_uid is null then raise exception 'not_signed_in'; end if;
  if p_gf is null or p_ga is null or p_gf < 0 or p_ga < 0 or p_gf > 30 or p_ga > 30 then
    raise exception 'bad_score';
  end if;

  /* الأندية: نص نضيف محدود الطول، والفاضي بيبقى null */
  v_club_a := nullif(btrim(left(coalesce(p_club_a, ''), 60)), '');
  v_club_b := nullif(btrim(left(coalesce(p_club_b, ''), 60)), '');

  select s.season_no into v_season
    from public.gg_division_seasons s
   where s.mode = 'division' and s.status = 'open'
   order by s.season_no desc limit 1;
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

  insert into public.gg_division_matches (
    user_id, mode, season_no, match_key, division, opp_id, opp_rating,
    gf, ga, rating_delta, club_a, club_b, ovr_a, ovr_b)
  values (
    p_uid, 'division', v_season, p_match_key, v_row.division, p_opp_id,
    coalesce(p_opp_rating, v_row.rating), p_gf, p_ga, v_delta,
    v_club_a, v_club_b,
    case when p_ovr_a is null then null else greatest(0, least(99, p_ovr_a)) end,
    case when p_ovr_b is null then null else greatest(0, least(99, p_ovr_b)) end);

  update public.gg_division_rows r
     set played = r.played + 1,
         w = r.w + case when p_gf > p_ga then 1 else 0 end,
         d = r.d + case when p_gf = p_ga then 1 else 0 end,
         l = r.l + case when p_gf < p_ga then 1 else 0 end,
         gf = r.gf + p_gf,
         ga = r.ga + p_ga,
         pts = r.pts + v_pts,
         rating = greatest(0, r.rating + v_delta),
         updated_at = now()
   where r.user_id = p_uid and r.mode = 'division'
  returning * into v_row;

  return jsonb_build_object(
    'ok', true, 'season_no', v_season, 'division', v_row.division,
    'rating', v_row.rating, 'rating_before', v_prev, 'rating_delta', v_delta,
    'pts', v_row.pts, 'row', to_jsonb(v_row));
exception when unique_violation then
  raise exception 'match_already_applied';
end $$;

-- نفس الصلاحيات: السيرفر بس
revoke all on function public.gg_division_apply(text, uuid, integer, integer, integer, integer, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.gg_division_apply_for(uuid, text, uuid, integer, integer, integer, integer, text, text, integer, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3) تريجر بوستات الديفيجن — بيقرأ السياق من الصف
--    لو الأعمدة فاضية (صفوف قديمة) بيرجع للسلوك القديم بالظبط.
-- ---------------------------------------------------------------------
create or replace function public.gg_news_on_division_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_user text; v_opp text; v_verb text; v_delta text;
  v_first boolean;
  v_ovr_a int; v_ovr_b int;
  v_club_a text; v_club_b text;
  v_derby text; v_kind text; v_title text; v_body text;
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

    /* تقييم الفريقين: من صف الماتش، وإلا من تشكيلة اللاعب زي الأول */
    v_ovr_a := coalesce(new.ovr_a, public.gg_news_squad_ovr(new.user_id));
    v_ovr_b := coalesce(new.ovr_b,
                        case when new.opp_id is not null
                             then public.gg_news_squad_ovr(new.opp_id) end);

    v_club_a := nullif(btrim(coalesce(new.club_a, '')), '');
    v_club_b := nullif(btrim(coalesce(new.club_b, '')), '');
    v_derby := public.gg_news_derby(v_club_a, v_club_b);

    if not public.gg_news_match_postable(
         new.gf, new.ga, v_first, false, v_ovr_a, v_ovr_b, v_derby) then
      return new;
    end if;

    v_opp := public.gg_news_uname(new.opp_id);
    v_verb := case when new.gf > new.ga then 'كسب'
                   when new.gf = new.ga then 'تعادل'
                   else 'خسر' end;
    v_delta := case when coalesce(new.rating_delta, 0) >= 0
                    then '+' || coalesce(new.rating_delta, 0)::text
                    else coalesce(new.rating_delta, 0)::text end;

    v_kind := case when v_derby is not null then 'derby' else 'match' end;

    v_title := case when v_derby is not null
                    then v_derby || ': ' || v_user || ' ' || v_verb || ' بنتيجة '
                         || public.gg_news_score(new.gf, new.ga)
                    else v_user || ' ' || v_verb || ' بنتيجة '
                         || public.gg_news_score(new.gf, new.ga)
                         || ' في ديفيجن ' || coalesce(new.division::text, '-') end;

    v_body := case when v_derby is not null
                   then 'ديفيجن ' || coalesce(new.division::text, '-') || '. '
                        || case when v_opp is not null then 'الخصم: ' || v_opp || '. ' else '' end
                        || 'الريتينج ' || v_delta || '.'
                   else case when v_opp is not null then 'الخصم: ' || v_opp || '. ' else '' end
                        || 'الريتينج ' || v_delta || '.' end;

    perform public.gg_news_push(
      v_kind,
      'div:' || coalesce(new.match_key, new.id::text),
      new.user_id,
      v_title,
      v_body,
      jsonb_build_object(
        'home_score', new.gf,
        'away_score', new.ga,
        'home_club', public.gg_news_slug(v_club_a),
        'away_club', public.gg_news_slug(v_club_b),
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
-- 4) صلاحيات الدالة الجديدة للسيرفر بس (زي باقي دوال gg_news)
-- ---------------------------------------------------------------------
revoke all on function public.gg_news_on_division_match() from public, anon, authenticated;
