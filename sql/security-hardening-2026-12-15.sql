-- GG security hardening applied to Supabase production on 2026-12-15.
-- Safe to re-run: all statements are CREATE OR REPLACE / REVOKE / GRANT / ALTER.
-- No player balances, card inventory, coach inventory rows, or match records are rewritten.

CREATE OR REPLACE FUNCTION public.gg_coach_sync(p_items jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  u uuid := auth.uid();
  v_current jsonb := '{}'::jsonb;
  v_count integer := 0;
BEGIN
  IF u IS NULL THEN RAISE EXCEPTION 'no_session'; END IF;

  -- Legacy compatibility endpoint: client counts are not proof of ownership.
  -- Read-only response; actual ownership changes only through server purchase/sale RPCs.
  SELECT COALESCE(jsonb_object_agg(coach_ref, qty), '{}'::jsonb), COALESCE(sum(qty),0)::integer
    INTO v_current, v_count
    FROM public.gg_coach_inventory
   WHERE user_id = u AND qty > 0;

  RETURN jsonb_build_object(
    'ok', true,
    'read_only', true,
    'kept', v_count,
    'skipped', 0,
    'sold_blocked', 0,
    'inventory', v_current
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.gg_lobby_xi(p_user uuid, p_instance text DEFAULT NULL::text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT jsonb_build_object(
    'xi', COALESCE(c.c->'xi', '[]'::jsonb),
    'formation', c.c->>'formation',
    'updatedAt', (extract(epoch FROM r.updated_at) * 1000)::bigint
  )
  FROM public.gg_season_runs r
  CROSS JOIN LATERAL (
    SELECT cc
      FROM jsonb_array_elements(COALESCE(r.state->'clubs', '[]'::jsonb)) cc
     WHERE (cc->>'id') = 'me' OR (cc->>'mine')::boolean IS TRUE
     LIMIT 1
  ) c(c)
  WHERE r.user_id = p_user
    AND r.mode = 'season'
    AND (p_instance IS NULL OR r.instance_id = p_instance)
    AND (auth.uid() IS NOT NULL OR (auth.jwt()->>'role') = 'service_role')
  ORDER BY r.updated_at DESC
  LIMIT 1
$function$;

REVOKE ALL ON FUNCTION public.gg_coach_sync(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_coach_sync(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.gg_lobby_xi(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_lobby_xi(uuid, text) TO authenticated;

-- Trigger functions are invoked by their triggers, not through PostgREST RPC.
REVOKE ALL ON FUNCTION public.gg_lobby_seat_cpu_name() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_on_cup_won() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_on_division_match() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_on_pack_win() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_on_season_round() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_on_season_sold() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_on_trade_sold() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_season_offer_notify() FROM PUBLIC, anon, authenticated;

-- User-scoped season operations remain available to authenticated users, not anonymous callers.
REVOKE ALL ON FUNCTION public.gg_season_archive_old(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_season_archive_old(text) TO authenticated;
REVOKE ALL ON FUNCTION public.gg_season_market_reset(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_season_market_reset(text) TO authenticated;
REVOKE ALL ON FUNCTION public.gg_season_next_no(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_season_next_no(text) TO authenticated;

-- Remove mutable search_path warnings on the flagged helper/trigger functions.
ALTER FUNCTION public.gg_league_rounds_immutable() SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_lobby_first_prep(timestamptz) SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_news_match_postable(integer, integer, boolean, boolean, integer, integer, text) SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_news_money(bigint) SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_news_score(integer, integer) SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_news_slug(text) SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_season_runs_guard() SET search_path TO pg_catalog, public, extensions, pg_temp;
ALTER FUNCTION public.gg_season_state_hollow(jsonb) SET search_path TO pg_catalog, public, extensions, pg_temp;

-- Public news likes/shares are not anonymous mutation endpoints.
REVOKE ALL ON FUNCTION public.gg_news_likes_sync() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.gg_news_like(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_news_like(uuid, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.gg_news_share(p_news_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  PERFORM public.gg_rate_hit('news_share:' || v_uid::text, 20, 600);
  UPDATE public.gg_news
     SET share_count = share_count + 1
   WHERE id = p_news_id
   RETURNING share_count INTO v_count;
  RETURN COALESCE(v_count, 0);
END
$function$;

REVOKE ALL ON FUNCTION public.gg_news_share(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.gg_news_share(uuid) TO authenticated;
