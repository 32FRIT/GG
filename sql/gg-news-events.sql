-- =====================================================================
-- GG NEWS · sql/gg-news-events.sql
-- فيد «الأخبار» بقى بيتولّد من أحداث اللعبة الحقيقية بدل البوستات التجريبية.
-- التنفيذ: Supabase SQL Editor بعد sql/gg-news.sql. كل حاجة idempotent.
--
-- الفكرة: مفيش أي كتابة من الكلاينت على gg_news (زي ما هي، 403). كل بوست
-- بيتكتب جوه تريجر على الجدول اللي بيسجّل الحدث نفسه، فالخبر بيطلع من الحدث
-- الحقيقي مرة واحدة ومستحيل يتكرر أو يتزوّر من المتصفح.
--
-- الأنواع اللي بتتولّد:
--   pack   → gg_pack_win (لاعب سحب كارت من حزمة)
--   transfer → gg_trade_listings / gg_season_listings (صفقة في السوق)
--   match  → gg_division_matches (نتيجة ماتش ديفيجن)
--   result → gg_season_rounds (نتيجة جولة في الموسم)
--   cup    → gg_tournament_runs (فوز ببطولة)
--
-- أسماء الكروت بتتكتب لاتيني من gg_card_catalog، والكلاينت (js/05j-news.js)
-- بيحوّلها لعربي من data/players-ar.js وقت العرض لو الكارت موجود في الكتالوج المحلي.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) أعمدة النشر: مرجع الحدث (لمنع التكرار) وصاحبه (لمنع الغرق في الفيد)
-- ---------------------------------------------------------------------
alter table public.gg_news add column if not exists event_ref text;
alter table public.gg_news add column if not exists actor uuid;

create unique index if not exists gg_news_event_ref_key
  on public.gg_news (event_ref) where event_ref is not null;

create index if not exists gg_news_actor_idx
  on public.gg_news (actor, kind, published_at desc);

-- ---------------------------------------------------------------------
-- 2) أنواع البوستات الجديدة
-- ---------------------------------------------------------------------
-- الـ check القديم على kind كان مكتوب جوه create table (اسمه بيتغير حسب الجدول)،
-- فبنشيل أي قيد على العمود ده الأول وبعدين نحط قيد واحد بالاسم الثابت.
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
  check (kind in ('transfer', 'contract', 'fixture', 'result', 'coach', 'pack', 'match', 'cup'));

-- ---------------------------------------------------------------------
-- 3) أسماء الحزم والبطولات (اللي بتظهر في نص الخبر)
-- ---------------------------------------------------------------------
create table if not exists public.gg_news_labels (
  kind  text not null,
  key   text not null,
  label text not null,
  primary key (kind, key)
);
revoke all on public.gg_news_labels from public, anon, authenticated;

insert into public.gg_news_labels (kind, key, label) values
  ('pack', 'center-backs', 'حزمة قلوب الدفاع'),
  ('pack', 'star-keeper',  'حزمة حارس نجم'),
  ('pack', 'div-90',       'باك 90+'),
  ('pack', 'div-92',       'باك 92+'),
  ('pack', 'div-95-icon',  'باك 95+ الخاص'),
  ('pack', 'div-98-icon',  'باك 98+ الخاص'),
  ('cup',  'star-keeper',  'بطولة حارس نجم'),
  ('cup',  'center-backs', 'بطولة قلوب الدفاع')
on conflict (kind, key) do update set label = excluded.label;

-- ---------------------------------------------------------------------
-- 4) دوال مساعدة
-- ---------------------------------------------------------------------

-- اسم صاحب الحساب اللي بيظهر في الخبر
create or replace function public.gg_news_uname(p_uid uuid) returns text
language sql stable security definer set search_path = public as $$
  select nullif(btrim(coalesce(p.username, '')), '')
    from public.gg_profiles p
   where p.user_id = p_uid;
$$;

-- 6500000 → «6.5 مليون»
create or replace function public.gg_news_money(p bigint) returns text
language sql immutable as $$
  select case
    when p is null then '-'
    when p >= 1000000 then replace(trim(to_char(round(p / 1000000.0, 1), 'FM999999990.0')), '.0', '') || ' مليون'
    when p >= 1000    then replace(trim(to_char(round(p / 1000.0, 1), 'FM999999990.0')), '.0', '') || ' ألف'
    else p::text
  end;
$$;

-- النتيجة تفضل مقروءة جوه جملة عربي: بنحطها جوه عزل LTR
-- عشان "8-1" ماتتقلبش لـ"1-8" في وسط الكلام العربي.
create or replace function public.gg_news_score(p_gf int, p_ga int) returns text
language sql immutable as $$
  select E'\u2066' || coalesce(p_gf::text, '-') || '-' || coalesce(p_ga::text, '-') || E'\u2069';
$$;

-- النشر نفسه: مكان واحد بيدخل منه كل بوست.
--   p_event_ref → لو الحدث ده اتكتب قبل كده، مفيش بوست تاني.
--   p_throttle  → نفس اللاعب مايطلعش أكتر من بوست كل 10 دقايق لكل نوع.
create or replace function public.gg_news_push(
  p_kind      text,
  p_event_ref text,
  p_actor     uuid,
  p_title     text,
  p_body      text,
  p_payload   jsonb   default '{}'::jsonb,
  p_throttle  boolean default true
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_title is null or btrim(p_title) = '' then return null; end if;

  if p_event_ref is not null and exists (
    select 1 from public.gg_news where event_ref = p_event_ref
  ) then
    return null;
  end if;

  if p_throttle and p_actor is not null and exists (
    select 1 from public.gg_news
     where actor = p_actor
       and kind = p_kind
       and published_at > now() - interval '10 minutes'
  ) then
    return null;
  end if;

  insert into public.gg_news (
    kind, title, body, player_card_id, club_from, club_to, home_club, away_club,
    club_slug, coach_id, competition, round, kickoff_at, home_score, away_score,
    source, published_at, event_ref, actor
  ) values (
    p_kind, p_title, p_body,
    p_payload->>'player_card_id', p_payload->>'club_from', p_payload->>'club_to',
    p_payload->>'home_club', p_payload->>'away_club', p_payload->>'club_slug',
    p_payload->>'coach_id', p_payload->>'competition',
    (p_payload->>'round')::int, (p_payload->>'kickoff_at')::timestamptz,
    (p_payload->>'home_score')::int, (p_payload->>'away_score')::int,
    coalesce(p_payload->>'source', 'GG'),
    coalesce((p_payload->>'published_at')::timestamptz, now()),
    p_event_ref, p_actor
  )
  on conflict do nothing
  returning id into v_id;

  return v_id;
end $$;

revoke all on function public.gg_news_push(text, text, uuid, text, text, jsonb, boolean)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) التريجرات — كل واحد بيمسك حدث حقيقي
-- ---------------------------------------------------------------------

-- 5.1 كارت من حزمة
create or replace function public.gg_news_on_pack_win() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user text; v_name text; v_rating int; v_pos text; v_pack text;
begin
  begin
    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;

    select c.name, c.rating, c.position into v_name, v_rating, v_pos
      from public.gg_card_catalog c where c.card_ref = new.card_ref;
    if v_name is null then return new; end if;

    v_pack := coalesce(
      (select label from public.gg_news_labels where kind = 'pack' and key = new.pack_id),
      'الحزم');

    perform public.gg_news_push(
      'pack',
      'pack:' || new.user_id || ':' || new.card_ref || ':' || coalesce(new.won_at, now()),
      new.user_id,
      v_user || ' سحب «' || v_name || '» من ' || v_pack,
      'تقييم ' || coalesce(v_rating::text, '-') || coalesce(' · ' || v_pos, '') || '. كارت جديد في تشكيلته.',
      jsonb_build_object(
        'player_card_id', new.card_ref,
        'source', 'GG',
        'published_at', coalesce(new.won_at, now()))
    );
  exception when others then
    null;  -- خبر بايظ مايوقفش فتح الحزمة
  end;
  return new;
end $$;

drop trigger if exists gg_news_pack_win_trg on public.gg_pack_win;
create trigger gg_news_pack_win_trg
  after insert on public.gg_pack_win
  for each row execute function public.gg_news_on_pack_win();

-- 5.2 صفقة في السوق
create or replace function public.gg_news_on_trade_sold() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_seller text; v_buyer text; v_name text;
begin
  begin
    if new.status <> 'sold' or coalesce(old.status, '') = 'sold' or new.buyer is null then
      return new;
    end if;

    v_seller := public.gg_news_uname(new.seller);
    v_buyer  := public.gg_news_uname(new.buyer);
    select c.name into v_name from public.gg_card_catalog c where c.card_ref = new.card_ref;

    if v_name is null or v_buyer is null then return new; end if;

    perform public.gg_news_push(
      'transfer',
      'trade:' || new.id,
      new.buyer,
      '«' || v_name || '» ينتقل لـ ' || v_buyer,
      'صفقة في السوق: ' || public.gg_news_money(new.price)
        || ' من ' || coalesce(v_seller, 'لاعب') || ' لـ ' || v_buyer || '.',
      jsonb_build_object(
        'player_card_id', new.card_ref,
        'source', 'السوق',
        'published_at', coalesce(new.sold_at, now()))
    );
  exception when others then
    null;
  end;
  return new;
end $$;

drop trigger if exists gg_news_trade_sold_trg on public.gg_trade_listings;
create trigger gg_news_trade_sold_trg
  after update on public.gg_trade_listings
  for each row execute function public.gg_news_on_trade_sold();

-- 5.3 صفقة في سوق الموسم
create or replace function public.gg_news_on_season_sold() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_seller text; v_buyer text;
begin
  begin
    if new.status <> 'sold' or coalesce(old.status, '') = 'sold' or new.buyer_id is null then
      return new;
    end if;

    v_seller := public.gg_news_uname(new.seller_id);
    v_buyer  := public.gg_news_uname(new.buyer_id);
    if v_buyer is null or coalesce(new.player_name, '') = '' then return new; end if;

    perform public.gg_news_push(
      'transfer',
      'season-trade:' || new.id,
      new.buyer_id,
      '«' || new.player_name || '» ينتقل لـ ' || v_buyer,
      'صفقة في سوق الموسم: ' || public.gg_news_money(new.price)
        || ' من ' || coalesce(v_seller, 'لاعب') || ' لـ ' || v_buyer || '.',
      jsonb_build_object(
        'source', 'سوق الموسم',
        'published_at', coalesce(new.sold_at, now()))
    );
  exception when others then
    null;
  end;
  return new;
end $$;

drop trigger if exists gg_news_season_sold_trg on public.gg_season_listings;
create trigger gg_news_season_sold_trg
  after update on public.gg_season_listings
  for each row execute function public.gg_news_on_season_sold();

-- 5.4 نتيجة ماتش ديفيجن
create or replace function public.gg_news_on_division_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user text; v_opp text; v_verb text; v_delta text;
begin
  begin
    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;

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

-- 5.5 نتيجة جولة في الموسم
create or replace function public.gg_news_on_season_round() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user text; v_verb text;
begin
  begin
    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;
    if new.gf is null or new.ga is null then return new; end if;

    v_verb := case when new.gf > new.ga then 'كسب'
                   when new.gf = new.ga then 'تعادل'
                   else 'خسر' end;

    perform public.gg_news_push(
      'match',
      'season:' || new.user_id || ':' || new.season || ':' || new.round,
      new.user_id,
      v_user || ' ' || v_verb || ' بنتيجة ' || public.gg_news_score(new.gf, new.ga) || ' في الموسم',
      'الجولة ' || (coalesce(new.round, 0) + 1) || ' خلصت. النتيجة محسوبة على السيرفر.',
      jsonb_build_object(
        'home_score', new.gf,
        'away_score', new.ga,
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

-- 5.6 فوز ببطولة
create or replace function public.gg_news_on_cup_won() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_user text; v_label text;
begin
  begin
    if not (coalesce(new.done, false) and coalesce(new.won, false)) then return new; end if;
    if coalesce(old.done, false) and coalesce(old.won, false) then return new; end if;

    v_user := public.gg_news_uname(new.user_id);
    if v_user is null or v_user ilike 'test%' then return new; end if;

    v_label := coalesce(
      (select label from public.gg_news_labels where kind = 'cup' and key = new.event),
      'البطولة');

    perform public.gg_news_push(
      'cup',
      'cup:' || new.user_id || ':' || new.event,
      new.user_id,
      v_user || ' ياخد ' || v_label,
      'كمّل ' || coalesce(new.total, 3) || ' جولات وطلع بالكأس.',
      jsonb_build_object(
        'source', 'البطولات',
        'published_at', now())
    );
  exception when others then
    null;
  end;
  return new;
end $$;

drop trigger if exists gg_news_cup_won_trg on public.gg_tournament_runs;
create trigger gg_news_cup_won_trg
  after update on public.gg_tournament_runs
  for each row execute function public.gg_news_on_cup_won();

-- ---------------------------------------------------------------------
-- 6) تنظيف البوستات التجريبية القديمة (الـ5 اللي كانوا في التصميم)
--    بالعنوان بالظبط، عشان الملف يبقى آمن لو اتشغّل تاني.
-- ---------------------------------------------------------------------
delete from public.gg_news
 where event_ref is null
   and title in (
     'بالمر يقترب من ريال مدريد',
     'ميسي يجدّد حتى 2028',
     'ليفربول وأرسنال... قمة أنفيلد',
     'تشيلسي يوقف سيتي في الوقت القاتل',
     'تشيلسي يحسم مدربه الجديد'
   );

-- النتائج القديمة اللي اتكتبت قبل عزل الاتجاه: بنلف الرقم-الرقم بعزل LTR
update public.gg_news
   set title = regexp_replace(title, '([0-9]+-[0-9]+)', E'\u2066\\1\u2069', 'g')
 where kind in ('match', 'result')
   and event_ref is not null
   and title !~ E'\u2066';

-- جولات الموسم اللي اتكتبت قبل التعديل كانت بنوع «نتيجة» من غير لوجوهات،
-- فبقت «ماتش» زي باقي ماتشات اللعبة (نفس البوست، event_ref مش بيتلمس).
update public.gg_news
   set kind = 'match'
 where kind = 'result'
   and event_ref like 'season:%';

-- ---------------------------------------------------------------------
-- 7) باك-فيل: الأحداث اللي حصلت قبل التريجرات، بنفس صياغة الخبر
--    (مرة واحدة، و event_ref بيمنع أي تكرار لو الملف اتشغّل تاني)
-- ---------------------------------------------------------------------
insert into public.gg_news (kind, title, body, player_card_id, source, published_at, event_ref, actor)
select 'pack',
       u.username || ' سحب «' || c.name || '» من ' || coalesce(l.label, 'الحزم'),
       'تقييم ' || coalesce(c.rating::text, '-') || coalesce(' · ' || c.position, '') || '. كارت جديد في تشكيلته.',
       w.card_ref, 'GG', coalesce(w.won_at, now()),
       'pack:' || w.user_id || ':' || w.card_ref || ':' || coalesce(w.won_at, now()),
       w.user_id
  from public.gg_pack_win w
  join public.gg_profiles u on u.user_id = w.user_id
  join public.gg_card_catalog c on c.card_ref = w.card_ref
  left join public.gg_news_labels l on l.kind = 'pack' and l.key = w.pack_id
 where coalesce(u.username, '') <> '' and u.username not ilike 'test%'
on conflict do nothing;

insert into public.gg_news (kind, title, body, player_card_id, home_score, away_score,
                            competition, source, published_at, event_ref, actor)
select 'match',
       coalesce(us.username, 'لاعب') || ' '
         || case when m.gf > m.ga then 'كسب' when m.gf = m.ga then 'تعادل' else 'خسر' end
         || ' بنتيجة ' || public.gg_news_score(m.gf, m.ga) || ' في ديفيجن ' || coalesce(m.division::text, '-'),
       case when uo.username is not null then 'الخصم: ' || uo.username || '. ' else '' end
         || 'الريتينج ' || case when coalesce(m.rating_delta, 0) >= 0
                                then '+' || coalesce(m.rating_delta, 0)::text
                                else coalesce(m.rating_delta, 0)::text end || '.',
       null, m.gf, m.ga, 'ديفيجن', 'ديفيجن', coalesce(m.created_at, now()),
       'div:' || coalesce(m.match_key, m.id::text), m.user_id
  from public.gg_division_matches m
  left join public.gg_profiles us on us.user_id = m.user_id
  left join public.gg_profiles uo on uo.user_id = m.opp_id
 where coalesce(us.username, '') <> '' and us.username not ilike 'test%'
on conflict do nothing;

insert into public.gg_news (kind, title, body, home_score, away_score,
                            competition, source, published_at, event_ref, actor)
select 'match',
       coalesce(us.username, 'لاعب') || ' '
         || case when r.gf > r.ga then 'كسب' when r.gf = r.ga then 'تعادل' else 'خسر' end
         || ' بنتيجة ' || public.gg_news_score(r.gf, r.ga) || ' في الموسم',
       'الجولة ' || (coalesce(r.round, 0) + 1) || ' خلصت. النتيجة محسوبة على السيرفر.',
       r.gf, r.ga, 'الموسم', 'الموسم', coalesce(r.ended_at, r.created_at, now()),
       'season:' || r.user_id || ':' || r.season || ':' || r.round, r.user_id
  from public.gg_season_rounds r
  left join public.gg_profiles us on us.user_id = r.user_id
 where coalesce(us.username, '') <> '' and us.username not ilike 'test%'
   and r.gf is not null and r.ga is not null
on conflict do nothing;

insert into public.gg_news (kind, title, body, source, published_at, event_ref, actor)
select 'cup',
       coalesce(us.username, 'لاعب') || ' ياخد '
         || coalesce((select label from public.gg_news_labels where kind = 'cup' and key = t.event), 'البطولة'),
       'كمّل ' || coalesce(t.total, 3) || ' جولات وطلع بالكأس.',
       'البطولات', coalesce(t.updated_at, now()),
       'cup:' || t.user_id || ':' || t.event, t.user_id
  from public.gg_tournament_runs t
  left join public.gg_profiles us on us.user_id = t.user_id
 where coalesce(t.done, false) and coalesce(t.won, false)
   and coalesce(us.username, '') <> '' and us.username not ilike 'test%'
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 8) صلاحيات: الجداول الجديدة مش مقروءة من الكلاينت، والكتابة زي ما هي
-- ---------------------------------------------------------------------
revoke all on public.gg_news_labels from public, anon, authenticated;
grant select on public.gg_news to anon, authenticated;
