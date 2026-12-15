-- GG · شراء كارت من السوق على السيرفر
-- المشكلة: الشراء كان كلاينت — الكوينز بتتخصم من المحفظة على السيرفر
-- (gg_coins_apply بمصدر spend) بس الكارت بيتحفظ على الجهاز بس، فمفيش صف
-- في gg_inventory، والتخلي بعدها بيرجع not_owned والكارت مبيتباعش.
-- الدالة دي بتعمل الاتنين في ترانزاكشن واحدة: بتزوّد صف المخزون وبتخصم
-- من المحفظة عن طريق gg_wallet_write (نفس مسار gg_card_sell بالعكس).
-- السعر من كتالوج السيرفر (gg_card_catalog.base_price) مش من الكلاينت.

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
    return jsonb_build_object('status','pack_only',
      'balance',(select coins from public.gg_wallets where user_id = u));
  end if;
  v_price := coalesce(c.base_price, 0);
  if v_price <= 0 then
    return jsonb_build_object('status','no_price',
      'balance',(select coins from public.gg_wallets where user_id = u));
  end if;
  perform public.gg_coins_get();  -- صف المحفظة موجود قبل الخصم
  begin
    /* المخزون الأول وبعدين المحفظة: نفس ترتيب الأقفال في gg_card_sell */
    insert into public.gg_inventory (user_id, card_ref, qty, updated_at)
    values (u, p_card, 1, now())
    on conflict (user_id, card_ref) do update
      set qty = public.gg_inventory.qty + 1, updated_at = now();
    /* كارت اتباع قبل كده وبقى ممنوع يتفتح من باك تاني: الشراء بيرجّعه ملك */
    delete from public.gg_card_tombstone where user_id = u and card_ref = p_card;
    v_bal := public.gg_wallet_write(u, -v_price, 'market_buy', 'card_buy:' || p_card, u, 'player', null);
  exception when others then
    if sqlerrm = 'insufficient' then
      return jsonb_build_object('status','insufficient',
        'balance',(select coins from public.gg_wallets where user_id = u),
        'price', v_price);
    end if;
    raise;
  end;
  select coalesce(sum(qty), 0) into v_qty
    from public.gg_inventory where user_id = u and card_ref = p_card and qty > 0;
  return jsonb_build_object('status','ok','coins',v_price,'balance',v_bal,'qty',v_qty);
end
$function$;

revoke all on function public.gg_card_buy(text) from public;
grant execute on function public.gg_card_buy(text) to authenticated;
