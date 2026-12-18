-- gg_inventory_sync — التعريف الشغال على السيرفر (18 ديسمبر 2026)
-- بتضيف ملكية كروت من قايمة الجهاز مرة واحدة، بعد التحقق من gg_card_catalog.
-- مفيش إنشاء كروت جديدة، ومفيش حذف، ومفيش تغيير في ريت/مركز/سعر.

CREATE OR REPLACE FUNCTION public.gg_inventory_sync(p_items jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
declare
  u uuid := auth.uid();
  total int := 0; added int := 0; skipped int := 0; bumped int := 0;
  k text; rec jsonb; v int; bad jsonb := '[]'::jsonb;
begin
  if u is null then raise exception 'no_session'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'object' then raise exception 'bad_items'; end if;
  select count(*) into total from jsonb_object_keys(p_items);
  if total > 2000 then raise exception 'too_many_items'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  for k, rec in select key, value from jsonb_each(p_items) loop
    v := case when jsonb_typeof(rec) = 'number' then (rec #>> '{}')::int
              when jsonb_typeof(rec) = 'object' then coalesce((rec->>'qty')::int, 1)
              else 1 end;
    if v is null or v <= 0 then
      skipped := skipped + 1;
      bad := bad || jsonb_build_object('id', k, 'reason', 'bad_qty');
      continue;
    end if;
    if not exists (select 1 from public.gg_card_catalog c where c.card_ref = k) then
      skipped := skipped + 1;
      bad := bad || jsonb_build_object('id', k, 'reason', 'not_in_catalog');
      continue;
    end if;
    update public.gg_inventory set qty = v, updated_at = now()
      where user_id = u and card_ref = k and qty < v;
    if found then
      bumped := bumped + 1;
    else
      if not exists (select 1 from public.gg_inventory where user_id = u and card_ref = k) then
        insert into public.gg_inventory (user_id, card_ref, qty, updated_at) values (u, k, v, now());
        added := added + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('added', added, 'bumped', bumped, 'skipped', skipped, 'reported', total,
                            'rejected', bad, 'server_authoritative', true);
end $function$;
