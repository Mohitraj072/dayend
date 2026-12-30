-- DayEnd database, version 7: prices that fall by themselves.
--
-- A bakery can set a lowest price. The price then falls every 30 minutes, from
-- sale_price_paise when pickup starts to lowest_price_paise in the last half hour.
-- Nothing runs in the background: the price is worked out whenever someone looks.

begin;

alter table public.listings add column lowest_price_paise integer
  check (lowest_price_paise > 0 and lowest_price_paise < sale_price_paise);
alter table public.sample_items add column lowest_price_paise integer;

-- ========== 1. THE PRICE RULE (the only copy of it) ==========

-- How many times the price falls. Pickup from 6:00 to 8:00 has 4 half hours, so 3 drops.
create function public.price_drops(p_from timestamptz, p_until timestamptz) returns integer
language sql immutable set search_path = '' as $$
  select ceil(extract(epoch from p_until - p_from) / 1800)::integer - 1;
$$;

-- The price at one moment. Prices between the first and the lowest are whole rupees.
create function public.price_at(
  p_first integer, p_lowest integer, p_from timestamptz, p_until timestamptz, p_at timestamptz default now()
) returns integer
language sql immutable set search_path = '' as $$
  select case
    when p_lowest is null or done <= 0 then p_first
    when done >= drops then p_lowest
    else least(p_first, ceil((p_first - (p_first - p_lowest)::numeric * done / drops) / 100)::integer * 100)
  end
  from (select public.price_drops(p_from, p_until) as drops,
               floor(extract(epoch from p_at - p_from) / 1800)::integer as done) as t;
$$;

-- Every price of the evening, for the chart: [{"at": ..., "price_paise": ...}, ...]
-- Null when the price does not fall.
create function public.price_steps(
  p_first integer, p_lowest integer, p_from timestamptz, p_until timestamptz
) returns jsonb
language sql stable set search_path = '' as $$
  select case when p_lowest is not null then (
    select jsonb_agg(jsonb_build_object('at', at, 'price_paise', price) order by at)
      from (select at, price, lag(price) over (order by at) as before
              from (select p_from + n * interval '30 minutes' as at,
                           public.price_at(p_first, p_lowest, p_from, p_until, p_from + n * interval '30 minutes') as price
                      from generate_series(0, public.price_drops(p_from, p_until)) as n) as all_steps) as steps
     where price is distinct from before) end;
$$;

-- ========== 2. RESERVING ==========

-- Same as before, except that the price is the one at this moment. It is copied into the
-- order, so a later drop never changes what someone who is already paying owes.
create or replace function public.reserve_listing(p_customer uuid, p_listing uuid, p_quantity integer)
returns public.orders
language plpgsql set search_path = '' as $$
declare
  v_price integer;
  v_order public.orders;
begin
  if p_quantity is null or p_quantity not between 1 and 10 then
    raise exception 'INVALID_QUANTITY';
  end if;

  -- Locking the profile makes one customer's requests wait for each other,
  -- so sending many at the same moment cannot beat the limit.
  perform 1 from public.profiles where id = p_customer for no key update;
  if (select count(*) from public.orders
       where customer_id = p_customer and status = 'reserved' and expires_at > now()) >= 2 then
    raise exception 'TOO_MANY_UNPAID';
  end if;

  update public.listings l
     set quantity_left = l.quantity_left - p_quantity
    from public.shops s
   where l.id = p_listing
     and s.id = l.shop_id
     and s.status = 'approved'
     and l.is_active
     and l.pickup_end > now()
     and l.quantity_left >= p_quantity
  returning public.price_at(l.sale_price_paise, l.lowest_price_paise, l.pickup_start, l.pickup_end) into v_price;

  if not found then
    raise exception 'NOT_AVAILABLE';
  end if;

  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, expires_at)
  values (p_customer, p_listing, p_quantity, v_price, now() + interval '10 minutes')
  returning * into v_order;

  return v_order;
end $$;

-- ========== 3. SAMPLES AND DEMOS ==========

update public.sample_items t set sale_price_paise = v.first, lowest_price_paise = v.lowest
  from (values ('truffle-slice', 10000, 6000), ('doughnuts', 17000, 9000), ('cupcakes', 11000, 7000))
    as v (id, first, lowest)
 where t.id = v.id;

-- The sample food that is on sale right now.
update public.listings l set sale_price_paise = t.sale_price_paise, lowest_price_paise = t.lowest_price_paise
  from public.sample_items t
 where l.sample_item_id = t.id and l.pickup_end > now() and t.lowest_price_paise is not null;

-- Same as before, and it copies the lowest price too.
create or replace function public.refresh_samples() returns void
language plpgsql set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_day date;
begin
  if not exists (
    select 1 from public.sample_items t where t.is_active and not exists (
      select 1 from public.listings l
       where l.sample_item_id = t.id and l.pickup_end > now() and l.quantity_left > 2)
  ) then
    return;
  end if;

  perform pg_advisory_xact_lock(720001);  -- two visitors at once must not add everything twice

  update public.listings
     set quantity_total = quantity_total + 8, quantity_left = quantity_left + 8
   where sample_item_id is not null and pickup_end > now() and quantity_left <= 2;

  -- Pickup is 6:00 to 10:30 pm tonight, or tomorrow when tonight is nearly over.
  v_day := case when now() < (v_today + time '21:30') at time zone 'Asia/Kolkata'
                then v_today else v_today + 1 end;
  insert into public.listings (shop_id, sample_item_id, title, description, image_url, is_veg,
    original_price_paise, sale_price_paise, lowest_price_paise, quantity_total, quantity_left,
    pickup_start, pickup_end, best_before)
  select t.shop_id, t.id, t.title, t.description, t.image_url, t.is_veg,
         t.original_price_paise, t.sale_price_paise, t.lowest_price_paise, 8, 8,
         (v_day + time '18:00') at time zone 'Asia/Kolkata',
         (v_day + time '22:30') at time zone 'Asia/Kolkata',
         (v_day + 1 + time '12:00') at time zone 'Asia/Kolkata'
    from public.sample_items t
   where t.is_active and not exists (
     select 1 from public.listings l where l.sample_item_id = t.id and l.pickup_end > now());

  -- Cleaning up must never stop the deals page from opening.
  begin
    perform public.clean_demos();
  exception when others then
    raise warning 'clean_demos failed: %', sqlerrm;
  end;
end $$;

-- Same as before, and it copies the lowest price too.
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

  insert into public.listings (shop_id, title, description, image_url, is_veg, original_price_paise,
    sale_price_paise, lowest_price_paise, quantity_total, quantity_left, pickup_start, pickup_end, best_before)
  select v_shop, title, description, image_url, is_veg, original_price_paise, sale_price_paise, lowest_price_paise,
         8, 8, now() - interval '1 hour', now() + interval '3 hours', now() + interval '18 hours'
    from public.sample_items where id in ('truffle-slice', 'egg-puff');

  update public.listings set quantity_left = quantity_left - 2
   where shop_id = v_shop and title = 'Chocolate truffle slice'
  returning id into v_listing;
  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, status, expires_at)
  select p_owner, id, 2, sale_price_paise, 'paid', now() from public.listings where id = v_listing;
end $$;

revoke execute on function
  public.price_drops(timestamptz, timestamptz),
  public.price_at(integer, integer, timestamptz, timestamptz, timestamptz),
  public.price_steps(integer, integer, timestamptz, timestamptz)
  from public, anon, authenticated;

commit;
