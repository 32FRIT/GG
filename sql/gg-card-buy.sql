-- GG · شراء كارت/مدرب من السوق على السيرفر
-- المشكلة: الشراء كان كلاينت — الكوينز بتتخصم من المحفظة على السيرفر
-- (gg_coins_apply بمصدر spend) بس الكارت/المدرب بيتحفظ على الجهاز بس،
-- فمفيش صف في gg_inventory / gg_coach_inventory، والتخلي بعدها بيرجع
-- not_owned والحاجة مبتتباعش. الدالتين بيعملوا الاتنين في ترانزاكشن واحدة.
-- السعر من كتالوج السيرفر مش من الكلاينت.
-- Rollback: drop function if exists public.gg_card_buy(text);
--           drop function if exists public.gg_coach_buy(text);

create or replace function public.gg_card_buy(p_card text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  u uuid := auth.uid();
  c public.gg_card_catalog;
  v_price bigint;
  v_bal bigint;
  v_qty int;
begin
  if u is null then raise exception 'no_session'; end if;
  if p_card is null or btrim(p_card) = '' then raise exception 'bad_card'; end if;
  select * into c from public.gg_card_catalog where card_ref = p_card;
  if not found then raise exception 'unknown_card'; end if;
  if coalesce(c.pack_only, false) then
    return jsonb_build_object('status','pack_only','balance',(select coins from public.gg_wallets where user_id = u));
  end if;
  v_price := coalesce(c.base_price, 0);
  if v_price <= 0 then
    return jsonb_build_object('status','no_price','balance',(select coins from public.gg_wallets where user_id = u));
  end if;
  perform public.gg_coins_get();
  begin
    insert into public.gg_inventory (user_id, card_ref, qty, updated_at)
    values (u, p_card, 1, now())
    on conflict (user_id, card_ref) do update
      set qty = public.gg_inventory.qty + 1, updated_at = now();
    delete from public.gg_card_tombstone where user_id = u and card_ref = p_card;
    v_bal := public.gg_wallet_write(u, -v_price, 'market_purchase', 'card_buy:' || p_card, u, 'player', null);
  exception when others then
    if sqlerrm = 'insufficient' then
      return jsonb_build_object('status','insufficient','balance',(select coins from public.gg_wallets where user_id = u),'price',v_price);
    end if;
    raise;
  end;
  select coalesce(sum(qty), 0) into v_qty from public.gg_inventory where user_id = u and card_ref = p_card and qty > 0;
  return jsonb_build_object('status','ok','coins',v_price,'balance',v_bal,'qty',v_qty);
end
$function$;

create or replace function public.gg_coach_buy(p_coach text)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'pg_temp'
as $function$
declare
  u uuid := auth.uid();
  c public.gg_catalog_coaches;
  v_price bigint;
  v_bal bigint;
  v_qty int;
begin
  if u is null then raise exception 'no_session'; end if;
  if p_coach is null or btrim(p_coach) = '' then raise exception 'bad_coach'; end if;
  select * into c from public.gg_catalog_coaches where name = btrim(p_coach) order by price desc limit 1;
  if not found then raise exception 'unknown_coach'; end if;
  v_price := coalesce(c.price, 0);
  if v_price <= 0 then
    return jsonb_build_object('status','no_price','balance',(select coins from public.gg_wallets where user_id = u));
  end if;
  perform public.gg_coins_get();
  begin
    insert into public.gg_coach_inventory (user_id, coach_ref, qty, updated_at)
    values (u, c.name, 1, now())
    on conflict (user_id, coach_ref) do update
      set qty = public.gg_coach_inventory.qty + 1, updated_at = now();
    delete from public.gg_coach_tombstone where user_id = u and coach_ref = c.name;
    v_bal := public.gg_wallet_write(u, -v_price, 'market_purchase', 'coach_buy:' || c.name, u, 'player', null);
  exception when others then
    if sqlerrm = 'insufficient' then
      return jsonb_build_object('status','insufficient','balance',(select coins from public.gg_wallets where user_id = u),'price',v_price);
    end if;
    raise;
  end;
  select coalesce(sum(qty), 0) into v_qty from public.gg_coach_inventory where user_id = u and coach_ref = c.name and qty > 0;
  return jsonb_build_object('status','ok','coins',v_price,'balance',v_bal,'qty',v_qty);
end
$function$;

revoke all on function public.gg_card_buy(text) from public;
revoke all on function public.gg_coach_buy(text) from public;
grant execute on function public.gg_card_buy(text) to authenticated;
grant execute on function public.gg_coach_buy(text) to authenticated;
