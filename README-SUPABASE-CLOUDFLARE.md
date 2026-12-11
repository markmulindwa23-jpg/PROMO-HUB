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
3. `supabase/migrations/202612110003_flutterwave_server_verification.sql`
4. `supabase/migrations/202612110004_promora_growth_features.sql`
5. `supabase/migrations/202612110005_require_login_to_post.sql`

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
Flutterwave hosted checkout code is prepared for seller subscriptions and advertising packages only. Do not enable live checkout until the merchant account is approved and the encrypted Cloudflare secrets are configured. Checkout is created by Cloudflare Pages Functions, and the server verifies the Flutterwave transaction status, unique reference, exact UGX amount and currency before the existing database RPC activates the subscription or promotion. The browser redirect is not trusted as proof of payment.

### Flutterwave deployment
1. Apply migration `202612110003_flutterwave_server_verification.sql` in Supabase SQL Editor after the first two migrations. It prevents administrators from manually marking Flutterwave records as paid; only the trusted server role can verify them.
2. In Cloudflare Pages, open **Settings → Environment variables** and add these for both Preview and Production as appropriate: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `FLW_SECRET_KEY`, `FLW_WEBHOOK_SECRET_HASH`, and `APP_URL`. Store `SUPABASE_SERVICE_ROLE_KEY`, `FLW_SECRET_KEY`, and `FLW_WEBHOOK_SECRET_HASH` as encrypted secrets. Never put them in browser files or GitHub.
3. Set `APP_URL` to the exact deployed PROMORA origin.
4. In Flutterwave Dashboard, enable UGX card and Uganda Mobile Money collections, then configure the webhook URL as `https://YOUR_PROMORA_DOMAIN/api/payments/webhook` and set the webhook secret hash to the same value as `FLW_WEBHOOK_SECRET_HASH`.
5. Test with Flutterwave test credentials first. Confirm successful and failed payments, webhook retries, duplicate callbacks, wrong amounts, and both subscription and advertising activation before enabling live credentials.

The checkout offers card and Uganda Mobile Money where enabled on the merchant account. Flutterwave account verification and enabled payment channels are required. See the official [Flutterwave checkout guide](https://developer.flutterwave.com/docs/collections-inflow/flutterwave-standard), [transaction verification guide](https://developer.flutterwave.com/docs/transaction-verification), and [webhook guide](https://developer.flutterwave.com/docs/webhooks).

## Current interface
- Supabase Auth sign-in and registration.
- Seller advert submission to Supabase, pending moderation; both the interface and Supabase permissions require an authenticated account before a listing can be published.
- Optional seller WhatsApp/phone contact and listing image upload.
- Seller subscriptions and advertising request centre.
- Admin listing moderation, seller verification, plan management and manual payment verification.
- Product discovery and direct seller contact; no product checkout.

The old storefront contains a sample catalogue for disconnected preview use. The connected listing loader now clears that sample catalogue if Supabase fails, rather than presenting demo products as live listings. Confirm live data, seller storefront permissions and migration 0004 before public launch.

## Cloudflare Pages
Connect the GitHub repository to Cloudflare Pages:
- Framework preset: None.
- Build command: leave blank.
- Build output directory: `/` (repository root).
- Preview branch: `promora-platform-upgrade`.
Keep the existing production branch `supabase-cloudflare-foundation` untouched until the preview is tested and explicitly approved for release.

## Pre-launch checklist
- Apply migrations 0001 through 0004 in Supabase, in order.
- Confirm `listing-images` bucket and seller-folder policies.
- Register an admin account and assign the admin role with SQL.
- Add seller subscription plans.
- Test that a signed-out visitor can browse but cannot open or submit the advert form; after signing in, advert submission and image upload work. Also verify anonymous API inserts into listings, seller_profiles and listing_images are denied.
- Test registration, advert submission, image upload, approval, subscription request and payment verification.
- Complete Flutterwave merchant onboarding and configure encrypted Cloudflare secrets before enabling automated platform payments.
- Verify all catalogue cards load live active listings rather than demo data.
- Test storefront privacy, seller analytics, inventory updates, follows, price-drop notifications and listing reports.
- Test desktop and mobile layouts before merging to production.


## Release safety
The upgrade branch is a preview only. Do not run database migrations against production or change the Cloudflare production branch until the preview has passed the test plan and the owner explicitly approves release. The Supabase publishable key in `src/config.js` is public by design; never add service-role or payment secrets to GitHub. Rotate any secret previously exposed outside the secure dashboard.
