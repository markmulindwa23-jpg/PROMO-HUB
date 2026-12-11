-- Require an authenticated Supabase session for every public listing write.
-- Visitors retain public read access to active listings, but cannot publish or modify posts.
begin;

revoke insert, update, delete on table public.listings from public, anon;
revoke insert, update, delete on table public.seller_profiles from public, anon;
revoke insert, update, delete on table public.listing_images from public, anon;

grant insert, update, delete on table public.listings to authenticated;
grant insert, update, delete on table public.seller_profiles to authenticated;
grant insert, update, delete on table public.listing_images to authenticated;

-- Keep the existing authenticated-only RLS policies as the second enforcement layer.
drop policy if exists "seller create pending listing" on public.listings;
create policy "seller create pending listing"
on public.listings
for insert
to authenticated
with check (seller_id = auth.uid() and status in ('draft','pending'));

commit;
