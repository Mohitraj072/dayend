-- DayEnd database, version 2: one shop per owner, and food photos.

begin;

-- One owner, one shop. This also replaces the older, plain index.
drop index public.shops_owner_idx;
create unique index shops_one_per_owner on public.shops (owner_id);

-- Food photos live in Supabase Storage. Anyone can view them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food-photos', 'food-photos', true, 2097152, array['image/jpeg']);

-- Tells the storage rule below whether the logged-in person is an owner.
create function public.is_shop_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and role = 'owner'
  );
$$;
revoke execute on function public.is_shop_owner() from public, anon;
grant execute on function public.is_shop_owner() to authenticated;

-- Only owners can upload, and only into a folder named with their own user id.
create policy "Owners upload their own food photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'food-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.is_shop_owner()
  );

commit;
