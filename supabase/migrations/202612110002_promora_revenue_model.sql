-- PROMORA revenue model: sellers pay for subscriptions and advertising only.
-- Product discovery and seller contact remain outside PROMORA payment processing.
-- Existing legacy order tables are retained for data safety but disabled for new browser transactions.

create table if not exists public.seller_subscription_plans (
  id text primary key,
  name text not null,
  description text,
  price_ugx bigint not null check (price_ugx > 0),
  duration_days integer not null check (duration_days > 0),
  listing_limit integer,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.seller_subscriptions (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references auth.users(id) on delete cascade,
  plan_id text not null references public.seller_subscription_plans(id),
  status text not null default 'pending' check (status in ('pending','active','expired','cancelled')),
  starts_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists seller_subscriptions_owner_idx on public.seller_subscriptions(seller_id, created_at desc);
create index if not exists seller_subscriptions_expiry_idx on public.seller_subscriptions(status, expires_at);

alter table public.advertisement_purchases
  add column if not exists seller_id uuid references auth.users(id) on delete cascade;
update public.advertisement_purchases ap
set seller_id = l.seller_id
from public.listings l
where ap.listing_id = l.id and ap.seller_id is null;

create table if not exists public.platform_payment_records (
  id uuid primary key default gen_random_uuid(),
  payer_id uuid not null references auth.users(id) on delete cascade,
  purpose text not null check (purpose in ('subscription','advertising')),
  subscription_id uuid references public.seller_subscriptions(id) on delete restrict,
  advertisement_purchase_id uuid references public.advertisement_purchases(id) on delete restrict,
  provider text not null default 'manual',
  provider_reference text unique,
  amount_ugx bigint not null check (amount_ugx > 0),
  currency text not null default 'UGX' check (currency = 'UGX'),
  status text not null default 'pending' check (status in ('pending','successful','failed','refunded')),
  payment_note text,
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (purpose = 'subscription' and subscription_id is not null and advertisement_purchase_id is null)
    or
    (purpose = 'advertising' and advertisement_purchase_id is not null and subscription_id is null)
  )
);
create index if not exists platform_payments_owner_idx on public.platform_payment_records(payer_id, created_at desc);
create index if not exists platform_payments_status_idx on public.platform_payment_records(status, created_at desc);

alter table public.seller_subscription_plans enable row level security;
alter table public.seller_subscriptions enable row level security;
alter table public.platform_payment_records enable row level security;

drop policy if exists "buyer create order" on public.orders;
drop policy if exists "seller update order admin" on public.orders;
drop policy if exists "buyer create own items" on public.order_items;
drop policy if exists "reviewer create own" on public.reviews;
drop policy if exists "reviewer update own admin" on public.reviews;
drop policy if exists "ad purchase owner create pending" on public.advertisement_purchases;

-- Product order/payment records are not part of PROMORA's business model.
-- Keep legacy rows and tables intact, but remove browser access to create/update them.
drop policy if exists "order parties read" on public.orders;
create policy "legacy orders admin read only" on public.orders
for select to authenticated using (public.is_admin());
drop policy if exists "order parties read items" on public.order_items;
create policy "legacy order items admin read only" on public.order_items
for select to authenticated using (public.is_admin());
drop policy if exists "payment parties read" on public.payment_records;
create policy "legacy product payments admin read only" on public.payment_records
for select to authenticated using (public.is_admin());

drop policy if exists "subscription plans public read" on public.seller_subscription_plans;
create policy "subscription plans public read" on public.seller_subscription_plans
for select using (is_active or public.is_admin());
drop policy if exists "subscription plans admin manage" on public.seller_subscription_plans;
create policy "subscription plans admin manage" on public.seller_subscription_plans
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "seller subscription owner read" on public.seller_subscriptions;
create policy "seller subscription owner read" on public.seller_subscriptions
for select to authenticated using (seller_id = auth.uid() or public.is_admin());
drop policy if exists "seller subscription owner create pending" on public.seller_subscriptions;
create policy "seller subscription owner create pending" on public.seller_subscriptions
for insert to authenticated with check (
  seller_id = auth.uid() and status = 'pending' and starts_at is null and expires_at is null
  and exists (select 1 from public.seller_subscription_plans p where p.id = plan_id and p.is_active)
);
drop policy if exists "seller subscription admin update" on public.seller_subscriptions;
create policy "seller subscription admin update" on public.seller_subscriptions
for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ad purchase owner read" on public.advertisement_purchases;
create policy "ad purchase owner read" on public.advertisement_purchases
for select to authenticated using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());
create policy "ad purchase owner create pending" on public.advertisement_purchases
for insert to authenticated with check (
  buyer_id = auth.uid() and seller_id = auth.uid() and payment_status = 'pending'
  and starts_at is null and expires_at is null
  and exists (select 1 from public.listings l where l.id = listing_id and l.seller_id = auth.uid() and l.status = 'active')
  and exists (select 1 from public.advertising_packages p where p.id = package_id and p.is_active)
);

drop policy if exists "platform payments owner read" on public.platform_payment_records;
create policy "platform payments owner read" on public.platform_payment_records
for select to authenticated using (payer_id = auth.uid() or public.is_admin());
drop policy if exists "platform payments owner create pending" on public.platform_payment_records;
create policy "platform payments owner create pending" on public.platform_payment_records
for insert to authenticated with check (
  payer_id = auth.uid() and status = 'pending' and verified_by is null and verified_at is null
  and (
    (purpose = 'subscription' and exists (
      select 1 from public.seller_subscriptions s where s.id = subscription_id and s.seller_id = auth.uid() and s.status = 'pending'
    ) and amount_ugx = (select p.price_ugx from public.seller_subscriptions s join public.seller_subscription_plans p on p.id=s.plan_id where s.id=subscription_id))
    or
    (purpose = 'advertising' and exists (
      select 1 from public.advertisement_purchases a join public.advertising_packages p on p.id=a.package_id
      where a.id=advertisement_purchase_id and a.seller_id=auth.uid() and a.payment_status='pending' and p.price_ugx=amount_ugx
    ))
  )
);

-- Verification is an explicit admin/server operation; browser users cannot mark a payment paid.
create or replace function public.admin_verify_platform_payment(payment_uuid uuid, reference_text text default null)
returns void language plpgsql security definer set search_path = public
as $$
declare
  payment_row public.platform_payment_records%rowtype;
  duration_value integer;
begin
  if not public.is_admin() and coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Only an administrator or trusted payment service can verify payments';
  end if;
  select * into payment_row from public.platform_payment_records where id=payment_uuid for update;
  if not found then raise exception 'Payment record not found'; end if;
  if payment_row.status = 'successful' then raise exception 'Payment has already been verified'; end if;
  if payment_row.status <> 'pending' then raise exception 'Only pending payments can be verified'; end if;

  update public.platform_payment_records
  set status='successful',
      provider_reference=coalesce(nullif(reference_text,''), provider_reference),
      verified_by=auth.uid(),
      verified_at=now()
  where id=payment_uuid;

  insert into public.admin_audit_logs(actor_id,action,entity_type,entity_id,details)
  values (auth.uid(), 'platform_payment_verified', 'platform_payment', payment_uuid::text, jsonb_build_object('purpose',payment_row.purpose,'amount_ugx',payment_row.amount_ugx));

  if payment_row.purpose='subscription' then
    select p.duration_days into duration_value
    from public.seller_subscriptions s join public.seller_subscription_plans p on p.id=s.plan_id
    where s.id=payment_row.subscription_id;
    update public.seller_subscriptions
    set status='active', starts_at=now(), expires_at=now() + make_interval(days=>duration_value), updated_at=now()
    where id=payment_row.subscription_id and status='pending';
  else
    update public.advertisement_purchases
    set payment_status='paid', starts_at=now(),
        expires_at=now() + make_interval(hours=(
          select p.duration_hours from public.advertising_packages p
          where p.id=advertisement_purchases.package_id
        ))
    where id=payment_row.advertisement_purchase_id and payment_status='pending';
    update public.listings l
    set is_promoted=true,
        promotion_expires_at=(select a.expires_at from public.advertisement_purchases a where a.id=payment_row.advertisement_purchase_id),
        updated_at=now()
    where l.id=(select a.listing_id from public.advertisement_purchases a where a.id=payment_row.advertisement_purchase_id);
  end if;
end;
$$;
revoke all on function public.admin_verify_platform_payment(uuid,text) from public;
grant execute on function public.admin_verify_platform_payment(uuid,text) to authenticated, service_role;

-- Seller-facing listing questions and reviews are independent of a product purchase.
create policy "reviewer create own" on public.reviews for insert to authenticated
with check (reviewer_id=auth.uid() and exists (
  select 1 from public.listings l where l.id=public.reviews.listing_id and l.seller_id=public.reviews.seller_id and l.status='active'
));
create policy "reviewer update own admin" on public.reviews for update to authenticated
using (reviewer_id=auth.uid() or public.is_admin())
with check (reviewer_id=auth.uid() or public.is_admin());

grant select on public.seller_subscription_plans to anon, authenticated;
grant select on public.seller_subscriptions, public.platform_payment_records to authenticated;
grant insert, update, delete on public.seller_subscription_plans to authenticated;
grant insert on public.seller_subscriptions, public.platform_payment_records, public.advertisement_purchases to authenticated;
grant update on public.seller_subscriptions, public.platform_payment_records to authenticated;
