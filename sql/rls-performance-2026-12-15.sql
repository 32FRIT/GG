-- GG RLS performance hardening applied on 2026-12-15.
-- Auth identity expressions are evaluated once per statement instead of once per row.
DO $$
DECLARE
  r record;
  v_using text;
  v_check text;
  v_sql text;
BEGIN
  FOR r IN
    SELECT n.nspname, c.relname, p.polname,
           pg_get_expr(p.polqual, p.polrelid) AS using_expr,
           pg_get_expr(p.polwithcheck, p.polrelid) AS check_expr
      FROM pg_policy p
      JOIN pg_class c ON c.oid = p.polrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'public'
  LOOP
    v_using := r.using_expr;
    v_check := r.check_expr;
    IF v_using IS NOT NULL THEN
      v_using := replace(v_using, 'auth.uid()', '(select auth.uid())');
      v_using := replace(v_using, 'auth.jwt()', '(select auth.jwt())');
      v_using := replace(v_using, '( SELECT ( SELECT auth.uid() AS uid) AS uid)', '( SELECT auth.uid() AS uid)');
      v_using := replace(v_using, '( SELECT ( SELECT auth.jwt() AS jwt) AS jwt)', '( SELECT auth.jwt() AS jwt)');
    END IF;
    IF v_check IS NOT NULL THEN
      v_check := replace(v_check, 'auth.uid()', '(select auth.uid())');
      v_check := replace(v_check, 'auth.jwt()', '(select auth.jwt())');
      v_check := replace(v_check, '( SELECT ( SELECT auth.uid() AS uid) AS uid)', '( SELECT auth.uid() AS uid)');
      v_check := replace(v_check, '( SELECT ( SELECT auth.jwt() AS jwt) AS jwt)', '( SELECT auth.jwt() AS jwt)');
    END IF;
    IF v_using IS DISTINCT FROM r.using_expr OR v_check IS DISTINCT FROM r.check_expr THEN
      v_sql := format('ALTER POLICY %I ON %I.%I', r.polname, r.nspname, r.relname);
      IF v_using IS NOT NULL THEN v_sql := v_sql || format(' USING (%s)', v_using); END IF;
      IF v_check IS NOT NULL THEN v_sql := v_sql || format(' WITH CHECK (%s)', v_check); END IF;
      EXECUTE v_sql;
    END IF;
  END LOOP;
END
$$;

-- Replace overlapping gg_public SELECT policies with one equivalent read policy.
DROP POLICY IF EXISTS gg_public_friends ON public.gg_public;
DROP POLICY IF EXISTS gg_public_self ON public.gg_public;

CREATE POLICY gg_public_read ON public.gg_public
FOR SELECT TO authenticated
USING (user_id = (SELECT auth.uid()) OR public.gg_are_friends((SELECT auth.uid()), user_id));

CREATE POLICY gg_public_insert_own ON public.gg_public
FOR INSERT TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY gg_public_update_own ON public.gg_public
FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY gg_public_delete_own ON public.gg_public
FOR DELETE TO authenticated
USING (user_id = (SELECT auth.uid()));
