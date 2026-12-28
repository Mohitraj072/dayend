-- DayEnd database, version 3: customers can cancel, and cannot hold food without paying.

begin;

alter table public.orders drop constraint orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('reserved', 'paid', 'collected', 'expired', 'cancelled'));

-- Same as before, plus a limit: at most 2 unpaid orders at a time. Without it,
-- one person could keep reserving everything and block real customers.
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
  returning l.sale_price_paise into v_price;

  if not found then
    raise exception 'NOT_AVAILABLE';
  end if;

  insert into public.orders (customer_id, listing_id, quantity, unit_price_paise, expires_at)
  values (p_customer, p_listing, p_quantity, v_price, now() + interval '10 minutes')
  returning * into v_order;

  return v_order;
end $$;

-- Cancel an unpaid order and put the food back on sale. Works once.
create function public.cancel_order(p_customer uuid, p_order uuid) returns boolean
language plpgsql set search_path = '' as $$
declare
  v_order public.orders;
begin
  update public.orders set status = 'cancelled'
   where id = p_order and customer_id = p_customer and status = 'reserved'
  returning * into v_order;

  if not found then
    return false;
  end if;
  update public.listings set quantity_left = quantity_left + v_order.quantity
   where id = v_order.listing_id;
  return true;
end $$;

revoke execute on function public.cancel_order(uuid, uuid) from public, anon, authenticated;

commit;
