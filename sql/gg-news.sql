-- =====================================================================
-- GG NEWS · sql/gg-news.sql
-- فيد «الأخبار» جوه اللعبة: جدول البوستات + اللايكات + RPCs الكلاينت.
-- التنفيذ: Supabase SQL Editor (أو psql) مرة واحدة. كل حاجة idempotent.
-- الكلاينت (js/05j-news.js) بيتكلم مع: gg_news_feed / gg_news_like / gg_news_share.
-- النشر بيحصل من السيرفر بس (service_role) عن طريق gg_news_publish أو insert مباشر.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) جدول البوستات
-- ---------------------------------------------------------------------
create table if not exists public.gg_news (
  id             uuid primary key default gen_random_uuid(),
  kind           text not null check (kind in ('transfer','contract','fixture','result','coach')),
  title          text not null,
  body           text,

  -- اللاعب: id الكارت زي ما هو في data/custom-players.js (مش الاسم)
  player_card_id text,
  -- الأندية: slug مطابق لاسم الملف في assets/clubs/*.webp (مثال: real-madrid)
  club_from      text,
  club_to        text,
  home_club      text,
  away_club      text,
  club_slug      text,

  -- المدرب: id الكارت في data/coaches.js
  coach_id       text,

  -- المباراة (للمواجهة/النتيجة)
  competition    text,
  round          int,
  kickoff_at     timestamptz,
  home_score     int,
  away_score     int,

  source         text,                                -- نادي / دوري / صحافة
  likes_count    int not null default 0,
  share_count    int not null default 0,
  published_at   timestamptz not null default now(),
  created_at     timestamptz not null default now()
);

create index if not exists gg_news_feed_idx on public.gg_news (published_at desc, id desc);
create index if not exists gg_news_kind_idx on public.gg_news (kind, published_at desc);

-- ---------------------------------------------------------------------
-- 2) اللايكات (سطر لكل يوزر لكل بوست)
-- ---------------------------------------------------------------------
create table if not exists public.gg_news_likes (
  news_id    uuid not null references public.gg_news(id) on delete cascade,
  user_id    uuid not null,
  created_at timestamptz not null default now(),
  primary key (news_id, user_id)
);

create index if not exists gg_news_likes_user_idx on public.gg_news_likes (user_id);

-- العدّاد بيتحسب من الجدول نفسه، فمستحيل يختلف عن اللايكات الحقيقية
create or replace function public.gg_news_likes_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT') then
    update public.gg_news set likes_count = likes_count + 1 where id = new.news_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.gg_news set likes_count = greatest(0, likes_count - 1) where id = old.news_id;
    return old;
  end if;
  return null;
end $$;

drop trigger if exists gg_news_likes_trg on public.gg_news_likes;
create trigger gg_news_likes_trg
  after insert or delete on public.gg_news_likes
  for each row execute function public.gg_news_likes_sync();

-- ---------------------------------------------------------------------
-- 3) الصلاحيات (RLS)
--    القراءة للكل (حتى الضيف قبل ما يسجل)، والكتابة على السيرفر بس.
-- ---------------------------------------------------------------------
alter table public.gg_news enable row level security;
alter table public.gg_news_likes enable row level security;

drop policy if exists gg_news_read on public.gg_news;
create policy gg_news_read on public.gg_news
  for select to anon, authenticated using (true);

drop policy if exists gg_news_likes_read on public.gg_news_likes;
create policy gg_news_likes_read on public.gg_news_likes
  for select to authenticated using (user_id = auth.uid());

drop policy if exists gg_news_likes_insert on public.gg_news_likes;
create policy gg_news_likes_insert on public.gg_news_likes
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists gg_news_likes_delete on public.gg_news_likes;
create policy gg_news_likes_delete on public.gg_news_likes
  for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 4) الفيد (مع حالة اللايك بتاعة اليوزر اللي بيقرا)
-- ---------------------------------------------------------------------
create or replace function public.gg_news_feed(p_limit int default 20, p_before timestamptz default null)
returns table (
  id uuid, kind text, title text, body text,
  player_card_id text, club_from text, club_to text,
  home_club text, away_club text, club_slug text, coach_id text,
  competition text, round int, kickoff_at timestamptz,
  home_score int, away_score int, source text,
  likes_count int, share_count int, published_at timestamptz,
  liked_by_me boolean
)
language sql stable security invoker set search_path = public as $$
  select n.id, n.kind, n.title, n.body,
         n.player_card_id, n.club_from, n.club_to,
         n.home_club, n.away_club, n.club_slug, n.coach_id,
         n.competition, n.round, n.kickoff_at,
         n.home_score, n.away_score, n.source,
         n.likes_count, n.share_count, n.published_at,
         exists (select 1 from public.gg_news_likes l
                  where l.news_id = n.id and l.user_id = auth.uid()) as liked_by_me
    from public.gg_news n
   where p_before is null or n.published_at < p_before
   order by n.published_at desc, n.id desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

grant execute on function public.gg_news_feed(int, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 5) اللايك / الشير
-- ---------------------------------------------------------------------
create or replace function public.gg_news_like(p_news_id uuid, p_on boolean default true)
returns table (likes_count int, liked boolean)
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_count int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if not exists (select 1 from public.gg_news where id = p_news_id) then
    raise exception 'news_not_found';
  end if;

  if p_on then
    insert into public.gg_news_likes (news_id, user_id)
    values (p_news_id, v_uid)
    on conflict (news_id, user_id) do nothing;
  else
    delete from public.gg_news_likes where news_id = p_news_id and user_id = v_uid;
  end if;

  select n.likes_count into v_count from public.gg_news n where n.id = p_news_id;
  return query select v_count, p_on;
end $$;

grant execute on function public.gg_news_like(uuid, boolean) to authenticated;

create or replace function public.gg_news_share(p_news_id uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  update public.gg_news set share_count = share_count + 1
   where id = p_news_id
   returning share_count into v_count;
  return coalesce(v_count, 0);
end $$;

grant execute on function public.gg_news_share(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 6) النشر من السيرفر (أحداث اللعبة)
--    بيتنادي بمفتاح service_role من Edge Function أو من لوحة المالك.
--    p_payload نفس أعمدة الجدول: player_card_id / club_to / home_club ...
-- ---------------------------------------------------------------------
create or replace function public.gg_news_publish(p_kind text, p_payload jsonb)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  insert into public.gg_news (kind, title, body, player_card_id, club_from, club_to,
                              home_club, away_club, club_slug, coach_id,
                              competition, round, kickoff_at, home_score, away_score, source, published_at)
  values (p_kind,
          p_payload->>'title',
          p_payload->>'body',
          p_payload->>'player_card_id',
          p_payload->>'club_from',
          p_payload->>'club_to',
          p_payload->>'home_club',
          p_payload->>'away_club',
          p_payload->>'club_slug',
          p_payload->>'coach_id',
          p_payload->>'competition',
          (p_payload->>'round')::int,
          (p_payload->>'kickoff_at')::timestamptz,
          (p_payload->>'home_score')::int,
          (p_payload->>'away_score')::int,
          p_payload->>'source',
          coalesce((p_payload->>'published_at')::timestamptz, now()))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.gg_news_publish(text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 7) بيانات البداية (نفس البوستات اللي في التصميم) — تشتغل مرة واحدة
-- ---------------------------------------------------------------------
insert into public.gg_news (kind, title, body, player_card_id, club_to, published_at)
select 'transfer', 'بالمر يقترب من ريال مدريد',
       'اتفاق على كل البنود الشخصية، والصفقة تُحسم قبل يناير. أول طلب لريال هذا الشتاء.',
       'Cole Palmer', 'real-madrid', now() - interval '4 minutes'
where not exists (select 1 from public.gg_news where kind = 'transfer' and title like 'بالمر%');

insert into public.gg_news (kind, title, body, player_card_id, published_at)
select 'contract', 'ميسي يجدّد حتى 2028',
       'ثلاثة مواسم إضافية في فلوريدا، والإعلان الرسمي غدًا. ميسي يبقى حتى الـ41.',
       'LEO MESSI', now() - interval '26 minutes'
where not exists (select 1 from public.gg_news where kind = 'contract' and title like 'ميسي%');

insert into public.gg_news (kind, title, body, home_club, away_club, competition, round, published_at)
select 'fixture', 'ليفربول وأرسنال... قمة أنفيلد',
       'قمة البريميرليج: المتصدر يستقبل أقرب مطارديه في الجولة 14. ثلاث نقاط تفصل بينهما.',
       'liverpool', 'arsenal', 'Premier League', 14, now() - interval '1 hour'
where not exists (select 1 from public.gg_news where kind = 'fixture' and title like 'ليفربول%');

insert into public.gg_news (kind, title, body, home_club, away_club, competition, home_score, away_score, published_at)
select 'result', 'تشيلسي يوقف سيتي في الوقت القاتل',
       'هدف في الدقيقة 89 يمنع سيتي من الاقتراب من الصدارة. نقطة واحدة تُهدى للثاني.',
       'manchester-city', 'chelsea', 'Premier League', 1, 1, now() - interval '2 hours'
where not exists (select 1 from public.gg_news where kind = 'result' and title like 'تشيلسي%');

insert into public.gg_news (kind, title, body, club_slug, published_at)
select 'coach', 'تشيلسي يحسم مدربه الجديد',
       'عقد لثلاثة مواسم، والإعلان بعد المباراة الأخيرة في الكأس.',
       'chelsea', now() - interval '3 hours'
where not exists (select 1 from public.gg_news where kind = 'coach' and title like 'تشيلسي%');

-- ---------------------------------------------------------------------
-- 8) GRANTs — من غيرهم RLS لوحدها مش كفاية والفيد بيرجع 403
--    (gg_news_feed security invoker وبيقرا gg_news_likes جوه exists،
--     فالقراءة على جدول اللايكات لازمة حتى للضيف)
-- ---------------------------------------------------------------------
grant select on public.gg_news to anon, authenticated;
grant select, insert, delete on public.gg_news_likes to authenticated;
grant select on public.gg_news_likes to anon;
