# PROMORA — Supabase + GitHub + Cloudflare Pages

PROMORA is a discovery and advertising marketplace. Buyers browse listings and contact sellers directly. PROMORA does **not** process product purchases, product orders, cart payments, commissions, or buyer-to-seller money.

PROMORA revenue is limited to:
- Seller subscriptions.
- Paid listing advertising / promotion packages.

## Stack
- Supabase: Postgres, Auth, Storage and Row Level Security.
- GitHub: source control.
- Cloudflare Pages: static hosting.

## Existing setup
The Supabase project URL and publishable key are configured in `src/config.js`. The publishable key is intended for browser use; never commit a service-role/secret key or database password.

The first administrator must be assigned manually after registering that account:
```sql
insert into public.user_roles(user_id, role)
select id, 'admin' from auth.users
where email = 'YOUR_ADMIN_EMAIL'
on conflict do nothing;
```

## Database migrations
Apply migrations in order in Supabase SQL Editor:
1. `supabase/migrations/202612110001_initial_marketplace.sql`
2. `supabase/migrations/202612110002_promora_revenue_model.sql`

The second migration:
- Adds seller subscription plans and subscription history.
- Adds platform payment records for subscriptions and advertising only.
- Allows seller requests for subscription and advertising packages.
- Restricts payment verification to administrators / trusted server role.
- Adds an admin RPC that activates the subscription or promotion only after verification.
- Removes browser policies that enabled new product orders and product payment records.
- Retains old order-related tables and existing data; they are legacy and must not be used.

## Storage
The first migration configures the public `listing-images` bucket with a 5MB image limit and seller-owned upload paths. If the bucket/policies were changed manually, review them in Supabase Storage before launch.

## Seller subscriptions
Subscription plan prices are deliberately not guessed. After applying the migration, sign in as an administrator, open **Business Centre → Admin controls**, and add the plans with their UGX price, duration and listing limit. The plans then appear to sellers.

## Advertising packages
The existing packages are:
- Starter Promotion: UGX 5,000 / 24 hours.
- Weekly Promotion: UGX 20,000 / 7 days.
- Monthly Promotion: UGX 50,000 / 30 days.

A seller requests a package for an approved listing. The request remains pending until the administrator verifies the external payment and marks it successful in Business Centre.

## Payments
The current implementation creates pending platform payment records and supports manual administrator verification. It does **not** yet integrate a live Mobile Money, card, bank or payment-provider checkout. A real provider must be selected and its server-side webhook verified before automated payment confirmation can be enabled. Never trust a browser callback as proof of payment.

## Current interface
- Supabase Auth sign-in and registration.
- Seller advert submission to Supabase, pending moderation.
- Optional seller WhatsApp/phone contact and listing image upload.
- Seller subscriptions and advertising request centre.
- Admin listing moderation, seller verification, plan management and manual payment verification.
- Product discovery and direct seller contact; no product checkout.

Some older storefront sections and demo catalogue content may still require migration to fully live Supabase data. Do not treat demo/local-only values as published listings.

## Cloudflare Pages
Connect the GitHub repository to Cloudflare Pages:
- Framework preset: None.
- Build command: leave blank.
- Build output directory: `/` (repository root).
- Preview branch: `supabase-cloudflare-foundation`.
Keep `main` as production until the preview is tested.

## Pre-launch checklist
- Apply both SQL migrations in Supabase.
- Confirm `listing-images` bucket and seller-folder policies.
- Register an admin account and assign the admin role with SQL.
- Add seller subscription plans.
- Test registration, advert submission, image upload, approval, subscription request and payment verification.
- Select and integrate a payment provider for automated platform payments.
- Verify all catalogue cards load live active listings rather than demo data.
- Test desktop and mobile layouts before merging to production.
