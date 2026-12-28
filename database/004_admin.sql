-- DayEnd database, version 4: a record of every admin decision.

begin;

create table public.admin_log (
  id          bigint generated always as identity primary key,
  admin_id    uuid not null references public.profiles (id) on delete restrict,
  action      text not null check (action in ('approved', 'rejected', 'suspended', 'refunded')),
  shop_id     uuid references public.shops (id) on delete restrict,
  order_id    uuid references public.orders (id) on delete restrict,
  created_at  timestamptz not null default now(),
  check (num_nonnulls(shop_id, order_id) = 1)
);

alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;

commit;
