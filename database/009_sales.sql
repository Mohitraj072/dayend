-- DayEnd database, version 9: nine weeks of invented sales for demo bakeries,
-- so a visitor can see a working sales page. Real bakeries are not touched.

begin;

create function public.make_demo_history(p_shop uuid, p_owner uuid) returns void
language plpgsql set search_path = '' as $$
begin
  -- What was left over each evening: more early in the week, less at the weekend.
  insert into public.listings (shop_id, title, description, image_url, is_veg, original_price_paise,
    sale_price_paise, lowest_price_paise, quantity_total, quantity_left, pickup_start, pickup_end, best_before, created_at)
  select p_shop, t.title, t.description, t.image_url, t.is_veg, t.original_price_paise, t.sale_price_paise,
         t.lowest_price_paise, d.listed, d.listed, d.opens, d.opens + interval '3 hours 30 minutes',
         d.opens + interval '18 hours', d.opens - interval '1 hour'
    from public.sample_items t
    cross join lateral (
      select greatest(2, case t.id when 'truffle-slice' then 6 when 'egg-puff' then 10 else 8 end
               + (array[-2, 4, 3, 1, 0, -1, -3])[extract(dow from day)::integer + 1]
               + round(random() * 3 - 1.5)::integer) as listed,
             (day + time '18:00') at time zone 'Asia/Kolkata' as opens
        from (select (now() at time zone 'Asia/Kolkata')::date - n as day from generate_series(1, 63) as n) as days
    ) as d
   where t.id in ('truffle-slice', 'egg-puff', 'masala-bun');

  -- Most of it is sold, one or two pieces at a time, and mostly around 7 to 8 pm.
  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, status, expires_at, created_at, collected_at)
  select p_owner, s.id, least(2, s.sold - piece + 1),
         public.price_at(s.sale_price_paise, s.lowest_price_paise, s.pickup_start, s.pickup_end, s.bought),
         'collected', s.bought, s.bought, s.pickup_end
    from (select l.*, piece, l.pickup_start + (random() + random()) * interval '100 minutes' as bought
            from (select l.*, ceil(l.quantity_total * (0.6 + random() * 0.4))::integer as sold
                    from public.listings l where l.shop_id = p_shop and l.pickup_end < now()) as l
           cross join lateral generate_series(1, l.sold, 2) as piece) as s;

  update public.listings l set quantity_left = l.quantity_total - o.sold
    from (select listing_id, sum(quantity) as sold from public.orders group by listing_id) as o
   where o.listing_id = l.id and l.shop_id = p_shop and l.pickup_end < now();
end $$;

-- Same as before, and it adds the history.
create or replace function public.make_demo_shop(p_owner uuid) returns void
language plpgsql set search_path = '' as $$
declare
  v_shop uuid;
  v_listing uuid;
begin
  insert into public.shops (owner_id, name, address, fssai_license, status, kind)
  values (p_owner, 'My Demo Bakery', 'Demo address, Bengaluru', '00000000000000', 'approved', 'demo')
  on conflict (owner_id) do nothing returning id into v_shop;
  if v_shop is null then
    return;  -- already made
  end if;
  perform public.make_demo_history(v_shop, p_owner);

  insert into public.listings (shop_id, title, description, image_url, is_veg, original_price_paise,
    sale_price_paise, lowest_price_paise, quantity_total, quantity_left, pickup_start, pickup_end, best_before)
  select v_shop, title, description, image_url, is_veg, original_price_paise, sale_price_paise, lowest_price_paise,
         8, 8, now() - interval '1 hour', now() + interval '3 hours', now() + interval '18 hours'
    from public.sample_items where id in ('truffle-slice', 'egg-puff');

  update public.listings set quantity_left = quantity_left - 2
   where shop_id = v_shop and title = 'Chocolate truffle slice' and pickup_end > now()
  returning id into v_listing;
  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, status, expires_at)
  select p_owner, id, 2, sale_price_paise, 'paid', now() from public.listings where id = v_listing;
end $$;

revoke execute on function public.make_demo_history(uuid, uuid) from public, anon, authenticated;

commit;
