create extension if not exists pgcrypto;

do $$ begin create type public.app_role as enum ('buyer','seller','admin');
exception when duplicate_object then null; end $$;
do $$ begin create type public.listing_status as enum ('draft','pending','active','rejected','suspended','sold');
exception when duplicate_object then null; end $$;
do $$ begin create type public.order_status as enum ('pending','accepted','processing','dispatched','delivered','cancelled','refunded');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 full_name text not null default '', phone text, account_type text not null default 'buyer'
 check(account_type in ('buyer','seller','both')), avatar_url text, city text,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.user_roles (
 user_id uuid not null references auth.users(id) on delete cascade,
 role public.app_role not null default 'buyer', created_at timestamptz not null default now(),
 primary key(user_id,role)
);
create table if not exists public.seller_profiles (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique references auth.users(id) on delete cascade,
 business_name text not null, description text, phone text, email text, location text,
 verification_status text not null default 'unverified'
 check(verification_status in ('unverified','pending','verified','rejected')),
 verification_notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.categories (
 id text primary key, name text not null unique, slug text not null unique,
 parent_id text references public.categories(id), is_active boolean not null default true, sort_order integer not null default 0
);
create table if not exists public.listings (
 id uuid primary key default gen_random_uuid(), seller_id uuid not null references auth.users(id) on delete cascade,
 category_id text references public.categories(id), title text not null check(char_length(title) between 3 and 140),
 description text not null default '', price_ugx bigint not null check(price_ugx >= 0),
 old_price_ugx bigint check(old_price_ugx is null or old_price_ugx >= 0),
 condition text not null default 'used' check(condition in ('new','used','refurbished','service')),
 city text not null default 'Kampala', area text, stock_quantity integer not null default 1 check(stock_quantity >= 0),
 status public.listing_status not null default 'pending', is_promoted boolean not null default false,
 promotion_expires_at timestamptz, warranty_text text, delivery_note text, view_count bigint not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.listing_images (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null references public.listings(id) on delete cascade,
 storage_path text not null, alt_text text, sort_order integer not null default 0, created_at timestamptz not null default now(),
 unique(listing_id,storage_path)
);
create table if not exists public.favorites (
 user_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 created_at timestamptz not null default now(), primary key(user_id,listing_id)
);
create table if not exists public.price_alerts (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 target_price_ugx bigint not null check(target_price_ugx >= 0), is_active boolean not null default true,
 last_notified_at timestamptz, created_at timestamptz not null default now(), unique(user_id,listing_id)
);
create table if not exists public.product_questions (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null references public.listings(id) on delete cascade,
 asker_id uuid not null references auth.users(id) on delete cascade,
 question text not null check(char_length(question) between 5 and 1500), created_at timestamptz not null default now()
);
create table if not exists public.product_answers (
 id uuid primary key default gen_random_uuid(), question_id uuid not null unique references public.product_questions(id) on delete cascade,
 responder_id uuid not null references auth.users(id) on delete cascade,
 answer text not null check(char_length(answer) between 2 and 2500), created_at timestamptz not null default now()
);
create table if not exists public.reviews (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null references public.listings(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id) on delete cascade,
 seller_id uuid not null references auth.users(id) on delete cascade,
 rating integer not null check(rating between 1 and 5), review_text text, created_at timestamptz not null default now(),
 unique(listing_id,reviewer_id)
);
create table if not exists public.orders (
 id uuid primary key default gen_random_uuid(),
 order_number text not null unique default ('PH-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,10))),
 buyer_id uuid not null references auth.users(id), seller_id uuid not null references auth.users(id),
 status public.order_status not null default 'pending',
 subtotal_ugx bigint not null check(subtotal_ugx >= 0), delivery_fee_ugx bigint not null default 0 check(delivery_fee_ugx >= 0),
 total_ugx bigint not null check(total_ugx >= 0), delivery_name text, delivery_phone text, delivery_city text,
 delivery_address text, buyer_note text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 listing_id uuid references public.listings(id) on delete set null, title_snapshot text not null,
 unit_price_ugx bigint not null check(unit_price_ugx >= 0), quantity integer not null check(quantity > 0),
 line_total_ugx bigint not null check(line_total_ugx >= 0)
);
create table if not exists public.payment_records (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.orders(id) on delete cascade,
 provider text not null, provider_reference text unique, amount_ugx bigint not null check(amount_ugx >= 0),
 currency text not null default 'UGX', status text not null default 'pending'
 check(status in ('pending','successful','failed','refunded')), created_at timestamptz not null default now()
);
create table if not exists public.advertising_packages (
 id text primary key, name text not null, price_ugx bigint not null check(price_ugx >= 0),
 duration_hours integer not null check(duration_hours > 0), description text, is_active boolean not null default true
);
create table if not exists public.advertisement_purchases (
 id uuid primary key default gen_random_uuid(), buyer_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid not null references public.listings(id) on delete cascade,
 package_id text not null references public.advertising_packages(id),
 payment_status text not null default 'pending' check(payment_status in ('pending','paid','failed','refunded')),
 starts_at timestamptz, expires_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.admin_audit_logs (
 id uuid primary key default gen_random_uuid(), actor_id uuid references auth.users(id) on delete set null,
 action text not null, entity_type text, entity_id text, details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);

create index if not exists listings_status_created_idx on public.listings(status,created_at desc);
create index if not exists listings_category_price_idx on public.listings(category_id,price_ugx);
create index if not exists orders_buyer_created_idx on public.orders(buyer_id,created_at desc);
create index if not exists orders_seller_created_idx on public.orders(seller_id,created_at desc);

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.user_roles where user_id=auth.uid() and role='admin'); $$;
create or replace function public.is_listing_seller(listing_uuid uuid) returns boolean language sql stable security definer set search_path=public
as $$ select exists(select 1 from public.listings where id=listing_uuid and seller_id=auth.uid()); $$;

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.seller_profiles enable row level security;
alter table public.categories enable row level security;
alter table public.listings enable row level security;
alter table public.listing_images enable row level security;
alter table public.favorites enable row level security;
alter table public.price_alerts enable row level security;
alter table public.product_questions enable row level security;
alter table public.product_answers enable row level security;
alter table public.reviews enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payment_records enable row level security;
alter table public.advertising_packages enable row level security;
alter table public.advertisement_purchases enable row level security;
alter table public.admin_audit_logs enable row level security;

create policy "profile read self admin" on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy "profile update self admin" on public.profiles for update to authenticated using(id=auth.uid() or public.is_admin()) with check(id=auth.uid() or public.is_admin());
create policy "profile insert self" on public.profiles for insert to authenticated with check(id=auth.uid());
create policy "roles read self admin" on public.user_roles for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy "roles admin manage" on public.user_roles for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "seller profile visible" on public.seller_profiles for select using(verification_status='verified' or user_id=auth.uid() or public.is_admin());
create policy "seller profile create self" on public.seller_profiles for insert to authenticated with check(user_id=auth.uid());
create policy "seller profile update self admin" on public.seller_profiles for update to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
create policy "categories visible" on public.categories for select using(is_active or public.is_admin());
create policy "categories admin" on public.categories for all to authenticated using(public.is_admin()) with check(public.is_admin());
create policy "listings visible" on public.listings for select using(status='active' or seller_id=auth.uid() or public.is_admin());
create policy "seller create pending listing" on public.listings for insert to authenticated with check(seller_id=auth.uid() and status in ('draft','pending'));
create policy "seller update listing admin" on public.listings for update to authenticated using(seller_id=auth.uid() or public.is_admin()) with check((seller_id=auth.uid() and status in ('draft','pending','sold')) or public.is_admin());
create policy "seller delete listing admin" on public.listings for delete to authenticated using(seller_id=auth.uid() or public.is_admin());
create policy "listing images visible" on public.listing_images for select using(exists(select 1 from public.listings l where l.id=listing_id and (l.status='active' or l.seller_id=auth.uid() or public.is_admin())));
create policy "listing image owner manage" on public.listing_images for all to authenticated using(public.is_listing_seller(listing_id) or public.is_admin()) with check(public.is_listing_seller(listing_id) or public.is_admin());
create policy "favorite owner" on public.favorites for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
create policy "price alert owner" on public.price_alerts for all to authenticated using(user_id=auth.uid() or public.is_admin()) with check(user_id=auth.uid() or public.is_admin());
create policy "questions public read" on public.product_questions for select using(true);
create policy "asker creates question" on public.product_questions for insert to authenticated with check(asker_id=auth.uid());
create policy "asker admin delete question" on public.product_questions for delete to authenticated using(asker_id=auth.uid() or public.is_admin());
create policy "answers public read" on public.product_answers for select using(true);
create policy "seller answers own listing" on public.product_answers for insert to authenticated with check(responder_id=auth.uid() and exists(select 1 from public.product_questions q join public.listings l on l.id=q.listing_id where q.id=question_id and l.seller_id=auth.uid()));
create policy "answer owner admin update" on public.product_answers for update to authenticated using(responder_id=auth.uid() or public.is_admin()) with check(responder_id=auth.uid() or public.is_admin());
create policy "reviews public read" on public.reviews for select using(true);
create policy "reviewer create own" on public.reviews for insert to authenticated with check(reviewer_id=auth.uid());
create policy "reviewer update own admin" on public.reviews for update to authenticated using(reviewer_id=auth.uid() or public.is_admin()) with check(reviewer_id=auth.uid() or public.is_admin());
create policy "order parties read" on public.orders for select to authenticated using(buyer_id=auth.uid() or seller_id=auth.uid() or public.is_admin());
create policy "buyer create order" on public.orders for insert to authenticated with check(buyer_id=auth.uid());
create policy "seller update order admin" on public.orders for update to authenticated using(seller_id=auth.uid() or public.is_admin()) with check(seller_id=auth.uid() or public.is_admin());
create policy "order parties read items" on public.order_items for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.buyer_id=auth.uid() or o.seller_id=auth.uid() or public.is_admin())));
create policy "buyer create own items" on public.order_items for insert to authenticated with check(exists(select 1 from public.orders o where o.id=order_id and o.buyer_id=auth.uid()));
create policy "payment parties read" on public.payment_records for select to authenticated using(exists(select 1 from public.orders o where o.id=order_id and (o.buyer_id=auth.uid() or o.seller_id=auth.uid() or public.is_admin())));
create policy "packages public read" on public.advertising_packages for select using(is_active or public.is_admin());
create policy "ad purchase owner read" on public.advertisement_purchases for select to authenticated using(buyer_id=auth.uid() or public.is_admin());
create policy "ad purchase owner create pending" on public.advertisement_purchases for insert to authenticated with check(buyer_id=auth.uid() and payment_status='pending');
create policy "audit admin read" on public.admin_audit_logs for select to authenticated using(public.is_admin());

insert into public.categories(id,name,slug,sort_order) values
('electronics','Electronics','electronics',1),('fashion','Fashion','fashion',2),
('home-garden','Home & Garden','home-garden',3),('food-supermarket','Food & Supermarket','food-supermarket',4),
('kids-family','Kids & Family','kids-family',5),('beauty-health','Beauty & Health','beauty-health',6),
('sports-tourism','Sports & Tourism','sports-tourism',7),('automotive','Automotive','automotive',8),
('real-estate','Real Estate','real-estate',9),('agriculture','Agriculture','agriculture',10),
('services-jobs','Services & Jobs','services-jobs',11),('promos-deals','Promos & Deals','promos-deals',12)
on conflict(id) do nothing;

insert into public.advertising_packages(id,name,price_ugx,duration_hours,description) values
('starter-24h','Starter Promotion',5000,24,'Promote an advert for 24 hours'),
('weekly-7d','Weekly Promotion',20000,168,'Promote an advert for 7 days'),
('monthly-30d','Monthly Promotion',50000,720,'Promote an advert for 30 days')
on conflict(id) do nothing;


-- Create buyer profile and baseline buyer role automatically at registration.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles(id, full_name, phone)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name',''),
    nullif(new.raw_user_meta_data->>'phone','')
  ) on conflict (id) do nothing;
  insert into public.user_roles(user_id, role)
  values (new.id, 'buyer') on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Public read access for moderated listing images; uploads and changes remain seller-folder restricted.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

create policy "seller upload own listing images" on storage.objects
for insert to authenticated
with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "seller update own listing images" on storage.objects
for update to authenticated
using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "seller delete own listing images" on storage.objects
for delete to authenticated
using (bucket_id = 'listing-images' and (storage.foldername(name))[1] = auth.uid()::text);


-- Tighten sensitive transitions: seller approval, promotion and payment/order writes
-- must be performed by an administrator or trusted server, never by a browser seller.
create or replace function public.protect_marketplace_trust_fields()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(auth.role(),'') <> 'service_role' and not public.is_admin() then
    if tg_table_name = 'seller_profiles'
       and new.verification_status is distinct from old.verification_status then
      raise exception 'Seller verification can only be changed by an administrator';
    end if;
    if tg_table_name = 'listings' then
      if new.status = 'active' and old.status is distinct from 'active' then
        raise exception 'Listings require administrator approval before activation';
      end if;
      if new.is_promoted is distinct from old.is_promoted
         or new.promotion_expires_at is distinct from old.promotion_expires_at then
        raise exception 'Paid promotion can only be activated by trusted server processing';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_seller_verification_fields on public.seller_profiles;
create trigger protect_seller_verification_fields
before update on public.seller_profiles
for each row execute function public.protect_marketplace_trust_fields();

drop trigger if exists protect_listing_trust_fields on public.listings;
create trigger protect_listing_trust_fields
before update on public.listings
for each row execute function public.protect_marketplace_trust_fields();

-- Orders and payment status are created/updated by trusted server functions/webhooks only.
drop policy if exists "buyer create order" on public.orders;
drop policy if exists "seller update order admin" on public.orders;
drop policy if exists "buyer create own items" on public.order_items;

-- A review is allowed only after a delivered order containing that listing.
drop policy if exists "reviewer create own" on public.reviews;
create policy "verified buyer review" on public.reviews for insert to authenticated
with check (
  reviewer_id = auth.uid()
  and exists (
    select 1 from public.orders o
    join public.order_items oi on oi.order_id = o.id
    where o.buyer_id = auth.uid()
      and o.status = 'delivered'
      and oi.listing_id = public.reviews.listing_id
  )
);
