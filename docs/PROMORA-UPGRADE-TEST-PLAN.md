# PROMORA upgrade test plan

Run these checks on the Cloudflare Pages Preview for `promora-platform-upgrade` after applying Supabase migrations 0001–0005 in order on a non-production/test project first.

## Authentication and posting
- Browse the marketplace while signed out.
- Try every visible Post Advert entry while signed out; it must open sign-in/register and must not expose a working submission form.
- Try a direct anonymous insert into listings, seller_profiles and listing_images; Supabase must reject it.
- Sign in, post a listing, upload an image, and confirm the new listing is pending moderation.

## Marketplace
- Confirm only active Supabase listings appear; when Supabase is unavailable, the UI must not show sample catalogue items as live.
- Confirm search, category filters, favourites, listing questions, reviews and WhatsApp/phone contact still work.
- Confirm no product cart checkout, order creation, commission or buyer-to-seller payment workflow exists.

## Seller Centre
- Register/sign in as a seller and create or update a seller profile.
- Save and preview the public storefront.
- Confirm only active listings appear on the storefront.
- Copy the public store link and open it in a signed-out/private browser window.
- Update stock quantity and verify it persists.
- Open a listing detail and confirm view analytics update once per browser session.
- Confirm customer questions and in-app notifications appear.

## Buyer tools
- Follow and unfollow a seller.
- Create a price alert and confirm a qualifying price drop creates an in-app notification.
- Report a listing and confirm the buyer can see their report.

## Administration
- Sign in with an administrator role.
- Review, resolve or dismiss listing reports.
- Suspend a reported listing and confirm it disappears from public discovery.

## Payments
- Do not enable live Flutterwave credentials until the merchant account is approved.
- Test platform payments only for seller subscriptions and advertising packages.
- Never add product checkout or buyer-to-seller payment processing.


## Release gate
Do not merge or deploy to the production branch until all checks above pass, the Supabase migration state is confirmed, and the owner approves the release. Do not test real payments until Flutterwave merchant approval and encrypted server secrets are in place.
