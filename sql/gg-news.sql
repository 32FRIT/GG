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
    -- الأندية: slug مطابق لاسم الملف في assets/clubs/*.webp (مثال: real-madrid
