-- DayEnd database, version 8: ratings and favourite bakeries.

begin;

-- One rating for one collected order. There is no free text, so nobody can post
-- insults or phone numbers, and nobody has to check comments.
create table public.reviews (
  order_id     uuid primary key references public.orders (id) on delete cascade,
  customer_id  uuid not null references public.profiles (id) on delete cascade,
  shop_id      uuid not null references public.shops (id) on delete cascade,
  stars        smallint not null check (stars between 1 and 5),
  tags         text[] not null default '{}'
               check (tags <@ array['fresh', 'good_value', 'big_portion', 'friendly', 'easy_to_find']),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index reviews_shop_idx on public.reviews (shop_id);
create index reviews_customer_idx on public.reviews (customer_id);

create table public.favourites (
  customer_id  uuid not null references public.profiles (id) on delete cascade,
  shop_id      uuid not null references public.shops (id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (customer_id, shop_id)
);
create index favourites_shop_idx on public.favourites (shop_id);

-- The average is always worked out from the ratings, so the two can never disagree.
-- Shops with no rating are not in this list.
create view public.shop_ratings with (security_invoker = true) as
  select shop_id, round(avg(stars), 1)::double precision as rating, count(*)::integer as rating_count
    from public.reviews group by shop_id;

alter table public.reviews enable row level security;
alter table public.favourites enable row level security;
revoke all on public.reviews, public.favourites, public.shop_ratings from anon, authenticated;

commit;
