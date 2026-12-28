-- DayEnd database, version 1
-- Run once in a NEW Supabase project: SQL Editor -> paste everything -> Run.
-- It is one transaction: if any line fails, nothing is saved.
-- Money is stored in paise (Rs 200 = 20000), so there are no decimal errors.

begin;

-- ========== 1. TABLES ==========

-- One row per person. Supabase keeps the email and password in auth.users.
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  full_name   text not null default '',
  role        text not null default 'customer'
              check (role in ('customer', 'owner', 'admin')),
  created_at  timestamptz not null default now()
);

-- A bakery. Customers can order from it only after an admin approves it.
create table public.shops (
  id             uuid primary key default gen_random_uuid(),
  owner_id       uuid not null references public.profiles (id) on delete restrict,
  name           text not null check (length(trim(name)) between 2 and 80),
  address        text not null,
  latitude       double precision check (latitude between -90 and 90),
  longitude      double precision check (longitude between -180 and 180),
  fssai_license  text check (fssai_license ~ '^[0-9]{14}$'),
  status         text not null default 'pending'
                 check (status in ('pending', 'approved', 'rejected', 'suspended')),
  created_at     timestamptz not null default now()
);

-- One item for sale tonight, e.g. 6 croissants.
create table public.listings (
  id                    uuid primary key default gen_random_uuid(),
  shop_id               uuid not null references public.shops (id) on delete restrict,
  title                 text not null check (length(trim(title)) between 2 and 100),
  description           text not null default '',
  image_url             text,
  is_veg                boolean not null,
  original_price_paise  integer not null check (original_price_paise > 0),
  sale_price_paise      integer not null check (sale_price_paise > 0),
  quantity_total        integer not null check (quantity_total > 0),
  quantity_left         integer not null,
  pickup_start          timestamptz not null,
  pickup_end            timestamptz not null,
  best_before           timestamptz not null,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  check (sale_price_paise < original_price_paise),
  check (quantity_left between 0 and quantity_total),
  check (pickup_end > pickup_start),
  check (best_before >= pickup_end)   -- never sell food that expires before pickup
);

-- One customer's order. The price is copied here, so later edits to the
-- listing cannot change an old bill.
create table public.orders (
  id                uuid primary key default gen_random_uuid(),
  customer_id       uuid not null references public.profiles (id) on delete restrict,
  listing_id        uuid not null references public.listings (id) on delete restrict,
  quantity          integer not null check (quantity between 1 and 10),
  unit_price_paise  integer not null check (unit_price_paise > 0),
  total_paise       integer generated always as (quantity * unit_price_paise) stored,
  status            text not null default 'reserved'
                    check (status in ('reserved', 'paid', 'collected', 'expired')),
  pickup_code       uuid not null unique default gen_random_uuid(),  -- inside the QR
  expires_at        timestamptz not null,
  created_at        timestamptz not null default now(),
  collected_at      timestamptz
);

-- One Razorpay payment for one order.
create table public.payments (
  id                   uuid primary key default gen_random_uuid(),
  order_id             uuid not null unique references public.orders (id) on delete restrict,
  razorpay_order_id    text not null unique,
  razorpay_payment_id  text unique,
  amount_paise         integer not null check (amount_paise > 0),
  status               text not null default 'created'
                       check (status in ('created', 'captured', 'refund_due', 'refunded')),
  created_at           timestamptz not null default now()
);

-- ========== 2. INDEXES (faster searches) ==========

create index shops_owner_idx     on public.shops (owner_id);
create index listings_shop_idx   on public.listings (shop_id);
create index listings_open_idx   on public.listings (pickup_end) where is_active;
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_listing_idx  on public.orders (listing_id);
create index orders_expiry_idx   on public.orders (expires_at) where status = 'reserved';

-- ========== 3. FUNCTIONS (rules that must never break) ==========

-- On sign-up, create the profile. Nobody can make themselves an admin.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    case when new.raw_user_meta_data ->> 'role' = 'owner' then 'owner' else 'customer' end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Reserve food. Checking and reducing the stock is ONE update, so two people
-- can never both get the last item.
create function public.reserve_listing(p_customer uuid, p_listing uuid, p_quantity integer)
returns public.orders
language plpgsql set search_path = '' as $$
declare
  v_price integer;
  v_order public.orders;
begin
  if p_quantity is null or p_quantity not between 1 and 10 then
    raise exception 'INVALID_QUANTITY';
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
  returning l.sale_price_paise into v_price;

  if not found then
    raise exception 'NOT_AVAILABLE';
  end if;

  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, expires_at)
  values (p_customer, p_listing, p_quantity, v_price, now() + interval '10 minutes')
  returning * into v_order;

  return v_order;
end $$;

-- Cancel unpaid orders after 10 minutes and put the food back on sale.
create function public.expire_unpaid_orders() returns integer
language plpgsql set search_path = '' as $$
declare
  v_order record;
  v_count integer := 0;
begin
  for v_order in
    select id, listing_id, quantity from public.orders
     where status = 'reserved' and expires_at <= now()
     order by listing_id, id
       for update skip locked
  loop
    update public.orders set status = 'expired' where id = v_order.id;
    update public.listings set quantity_left = quantity_left + v_order.quantity
     where id = v_order.listing_id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

-- Record a payment. The backend must check Razorpay's signature BEFORE this.
-- Razorpay can send the same message twice, so running it twice is safe.
create function public.confirm_payment(
  p_razorpay_order text, p_razorpay_payment text, p_amount_paise integer
) returns text
language plpgsql set search_path = '' as $$
declare
  v_payment public.payments;
begin
  select * into v_payment from public.payments
   where razorpay_order_id = p_razorpay_order for update;

  if not found then
    raise exception 'PAYMENT_NOT_FOUND';
  end if;
  if v_payment.status <> 'created' then
    return v_payment.status;                      -- already handled
  end if;
  if v_payment.amount_paise is distinct from p_amount_paise then
    raise exception 'AMOUNT_MISMATCH';
  end if;

  update public.orders set status = 'paid'
   where id = v_payment.order_id and status = 'reserved';

  -- Paid too late: the food was already released, so the customer is owed a refund.
  update public.payments
     set razorpay_payment_id = p_razorpay_payment,
         status = case when found then 'captured' else 'refund_due' end
   where id = v_payment.id
  returning * into v_payment;

  return v_payment.status;
end $$;

-- Owner scans the QR. Works once, only for a paid order, only for their own shop.
create function public.collect_order(p_owner uuid, p_pickup_code uuid)
returns public.orders
language plpgsql set search_path = '' as $$
declare
  v_order public.orders;
begin
  update public.orders o
     set status = 'collected', collected_at = now()
    from public.listings l
    join public.shops s on s.id = l.shop_id
   where o.pickup_code = p_pickup_code
     and o.listing_id = l.id
     and s.owner_id = p_owner
     and o.status = 'paid'
  returning o.* into v_order;

  if not found then
    raise exception 'INVALID_PICKUP_CODE';
  end if;
  return v_order;
end $$;

-- ========== 4. SECURITY ==========
-- Row Level Security is ON with no public rules, so a browser cannot read or
-- change any table directly. Only our Flask backend can.

alter table public.profiles enable row level security;
alter table public.shops    enable row level security;
alter table public.listings enable row level security;
alter table public.orders   enable row level security;
alter table public.payments enable row level security;

revoke all on public.profiles, public.shops, public.listings, public.orders, public.payments
  from anon, authenticated;

revoke execute on function
  public.handle_new_user(),
  public.reserve_listing(uuid, uuid, integer),
  public.expire_unpaid_orders(),
  public.confirm_payment(text, text, integer),
  public.collect_order(uuid, uuid)
  from public, anon, authenticated;

commit;
