# PROMO-HUB — Supabase + GitHub + Cloudflare Pages

This branch establishes the backend foundation for the supplied PROMO-HUB marketplace.

## Stack
- Supabase: Postgres, Auth, Storage and Row Level Security.
- GitHub: source control and deployment trigger.
- Cloudflare Pages: static hosting.

## Supabase setup
1. Create a Supabase project.
2. Run `supabase/migrations/202612110001_initial_marketplace.sql` in SQL Editor.
3. Create a Storage bucket named `listing-images`.
4. Copy the Project URL and publishable key (or legacy anon key) from Project Settings → API into `src/config.js`.

Never put a service-role/secret key or database password in browser code or GitHub. The first administrator must be assigned manually in Supabase SQL Editor after registering that account: `insert into public.user_roles(user_id, role) select id, 'admin' from auth.users where email = 'YOUR_ADMIN_EMAIL' on conflict do nothing;`.

## Important implementation status
The original storefront interactions still need to be migrated from localStorage/mock flows. Before launch:
- replace demo sign-in with Supabase Auth;
- remove public Admin Studio access and enforce admin permissions through RLS;
- replace localStorage listing writes with database operations;
- replace mock checkout with trusted server-created orders and verified payment callbacks (direct browser order/payment writes are intentionally blocked by RLS);
- add Storage policies for seller-owned uploads;
- implement scheduled price alerts and notifications;
- add server-side validation, rate limits, moderation and audit logging.

The SQL and JS files are a foundation, not a claim that the old UI is already fully connected.

## Cloudflare Pages
Connect this GitHub repository to Cloudflare Pages. Use Framework preset: None, no build command, and the repository root as the output directory. Use this feature branch for preview testing; keep `main` as production until the preview is verified. Git-connected Pages deploys automatically on pushes.

## Next step
Add the Supabase Project URL and public publishable/anon key. Do not share the service-role key.
