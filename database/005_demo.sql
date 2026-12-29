-- DayEnd database, version 5: sample bakeries and private demo accounts.
--
-- real    a bakery someone signed up
-- sample  invented bakeries that always have food, so the site is never empty
-- demo    a private bakery made for one visitor; nobody else can see it

begin;

-- ========== 1. TABLES ==========

alter table public.profiles add column is_demo boolean not null default false;

alter table public.shops add column kind text not null default 'real'
  check (kind in ('real', 'sample', 'demo'));
alter table public.shops alter column owner_id drop not null;
alter table public.shops add constraint shops_need_an_owner check (kind = 'sample' or owner_id is not null);

-- What the sample bakeries sell every evening.
create table public.sample_items (
  id                    text primary key,
  shop_id               uuid not null references public.shops (id) on delete cascade,
  title                 text not null,
  description           text not null,
  image_url             text not null,
  is_veg                boolean not null,
  original_price_paise  integer not null,
  sale_price_paise      integer not null,
  is_active             boolean not null default true
);
alter table public.sample_items enable row level security;
revoke all on public.sample_items from anon, authenticated;

alter table public.listings add column sample_item_id text references public.sample_items (id) on delete set null;
create index listings_sample_idx on public.listings (sample_item_id, pickup_end) where sample_item_id is not null;

insert into public.shops (id, name, address, latitude, longitude, status, kind) values
  ('00000000-0000-4000-a000-000000000001', 'Rain Tree Bakes', 'Sample bakery, Jayanagar, Bengaluru', 12.9250, 77.5938, 'approved', 'sample'),
  ('00000000-0000-4000-a000-000000000002', 'Old Tin Oven', 'Sample bakery, Indiranagar, Bengaluru', 12.9719, 77.6412, 'approved', 'sample'),
  ('00000000-0000-4000-a000-000000000003', 'Butter Paper', 'Sample bakery, Malleshwaram, Bengaluru', 13.0031, 77.5643, 'approved', 'sample');

insert into public.sample_items values
  ('truffle-slice', '00000000-0000-4000-a000-000000000001', 'Chocolate truffle slice', 'Two layers with dark chocolate cream. Contains milk and wheat.', '/samples/truffle-slice.svg', true, 14000, 6000),
  ('masala-bun', '00000000-0000-4000-a000-000000000001', 'Masala bun', 'Soft bun with onion, chilli and coriander. Contains milk and wheat.', '/samples/masala-bun.svg', true, 4000, 1500),
  ('doughnuts', '00000000-0000-4000-a000-000000000002', 'Box of 3 doughnuts', 'Strawberry glaze with sprinkles. Contains egg, milk and wheat.', '/samples/doughnuts.svg', false, 21000, 9000),
  ('egg-puff', '00000000-0000-4000-a000-000000000002', 'Egg puff', 'Flaky pastry with half a boiled egg and masala. Contains egg and wheat.', '/samples/egg-puff.svg', false, 4500, 2000),
  ('milk-bread', '00000000-0000-4000-a000-000000000003', 'Milk bread loaf', 'Baked this morning, 400 g. Contains milk and wheat.', '/samples/milk-bread.svg', true, 7000, 3500),
  ('cupcakes', '00000000-0000-4000-a000-000000000003', 'Vanilla cupcakes, pack of 2', 'Eggless, with buttercream. Contains milk and wheat.', '/samples/cupcakes.svg', true, 16000, 7000);

-- ========== 2. SIGN-UP ==========

-- Same as before, and it remembers which accounts are temporary.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, role, is_demo)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'owner' then 'owner' else 'customer' end,
    coalesce(new.is_anonymous, false)
  );
  return new;
end $$;

-- Temporary accounts cannot upload pictures, because anyone can open a picture's link.
create or replace function public.is_shop_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'owner' and not is_demo
  );
$$;

-- ========== 3. KEEPING THE DEMO FRESH ==========

-- Deletes demo accounts older than 3 days, with everything they made.
create function public.clean_demos() returns integer
language plpgsql set search_path = '' as $$
declare
  v_people uuid[];
  v_listings uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_people from public.profiles
   where is_demo and created_at < now() - interval '3 days';
  select coalesce(array_agg(l.id), '{}') into v_listings
    from public.listings l join public.shops s on s.id = l.shop_id
   where s.kind = 'demo' and s.owner_id = any (v_people);

  delete from public.payments where order_id in
    (select id from public.orders where customer_id = any (v_people) or listing_id = any (v_listings));
  delete from public.orders where customer_id = any (v_people) or listing_id = any (v_listings);
  delete from public.listings where id = any (v_listings);
  delete from public.shops where kind = 'demo' and owner_id = any (v_people);
  delete from auth.users where id = any (v_people);

  -- Old sample food that nobody ordered.
  delete from public.listings l where l.sample_item_id is not null and l.pickup_end < now() - interval '3 days'
    and not exists (select 1 from public.orders o where o.listing_id = l.id);
  return cardinality(v_people);
end $$;

-- Makes sure every sample item is on sale. Called when someone opens the deals.
-- Usually there is nothing to do, and it only looks.
create function public.refresh_samples() returns void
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
    original_price_paise, sale_price_paise, quantity_total, quantity_left, pickup_start, pickup_end, best_before)
  select t.shop_id, t.id, t.title, t.description, t.image_url, t.is_veg, t.original_price_paise, t.sale_price_paise,
         8, 8,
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

-- A private bakery for one visitor, with food on sale and one paid order to hand over.
create function public.make_demo_shop(p_owner uuid) returns void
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
    sale_price_paise, quantity_total, quantity_left, pickup_start, pickup_end, best_before)
  select v_shop, title, description, image_url, is_veg, original_price_paise, sale_price_paise,
         8, 8, now() - interval '1 hour', now() + interval '3 hours', now() + interval '18 hours'
    from public.sample_items where id in ('truffle-slice', 'egg-puff');

  update public.listings set quantity_left = quantity_left - 2
   where shop_id = v_shop and title = 'Chocolate truffle slice'
  returning id into v_listing;
  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, status, expires_at)
  select p_owner, id, 2, sale_price_paise, 'paid', now() from public.listings where id = v_listing;
end $$;

revoke execute on function public.clean_demos(), public.refresh_samples(), public.make_demo_shop(uuid)
  from public, anon, authenticated;

commit;
