-- PROMORA discovery, seller growth, storefronts and moderation.
-- This migration deliberately adds no buyer-to-seller checkout or product payment flow.

alter table public.seller_profiles
  add column if not exists store_slug text,
  add column if not exists logo_url text,
  add column if not exists banner_url text,
  add column if not exists website_url text,
  add column if not exists whatsapp_number text,
  add column if not exists social_links jsonb not null default '{}'::jsonb;

create unique index if not exists seller_profiles_store_slug_uidx
  on public.seller_profiles(lower(store_slug)) where store_slug is not null and store_slug <> '';

alter table public.listings
  add column if not exists video_url text;

create table if not exists public.seller_follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  seller_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, seller_id),
  check (follower_id <> seller_id)
);
create index if not exists seller_follows_seller_idx on public.seller_follows(seller_id, created_at desc);

create table if not exists public.listing_views (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  viewer_id uuid references auth.users(id) on delete set null,
  viewed_on date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists listing_views_listing_date_idx on public.listing_views(listing_id, viewed_on desc);
create unique index if not exists listing_views_signed_in_daily_uidx
  on public.listing_views(listing_id, viewer_id, viewed_on) where viewer_id is not null;

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  notification_type text not null,
  title text not null,
  body text not null default '',
  entity_type text,
  entity_id text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists user_notifications_owner_idx on public.user_notifications(user_id, created_at desc);

create table if not exists public.listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 80),
  details text,
  status text not null default 'pending' check (status in ('pending','reviewed','resolved','dismissed')),
  resolution_notes text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (listing_id, reporter_id)
);
create index if not exists listing_reports_status_idx on public.listing_reports(status, created_at desc);

alter table public.seller_follows enable row level security;
alter table public.listing_views enable row level security;
alter table public.user_notifications enable row level security;
alter table public.listing_reports enable row level security;

drop policy if exists "seller follows read own" on public.seller_follows;
create policy "seller follows read own" on public.seller_follows
for select to authenticated using (follower_id = auth.uid() or seller_id = auth.uid() or public.is_admin());
drop policy if exists "buyer follow seller" on public.seller_follows;
create policy "buyer follow seller" on public.seller_follows
for insert to authenticated with check (follower_id = auth.uid() and seller_id <> auth.uid());
drop policy if exists "buyer unfollow seller" on public.seller_follows;
create policy "buyer unfollow seller" on public.seller_follows
for delete to authenticated using (follower_id = auth.uid() or public.is_admin());

drop policy if exists "seller read listing views" on public.listing_views;
create policy "seller read listing views" on public.listing_views
for select to authenticated using (
  exists (select 1 from public.listings l where l.id = listing_id and (l.seller_id = auth.uid() or public.is_admin()))
);

drop policy if exists "notification owner read" on public.user_notifications;
create policy "notification owner read" on public.user_notifications
for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "notification owner update" on public.user_notifications;
create policy "notification owner update" on public.user_notifications
for update to authenticated using (user_id = auth.uid() or public.is_admin())
with check (user_id = auth.uid() or public.is_admin());

drop policy if exists "report owner or admin read" on public.listing_reports;
create policy "report owner or admin read" on public.listing_reports
for select to authenticated using (reporter_id = auth.uid() or public.is_admin());
drop policy if exists "signed in buyer report listing" on public.listing_reports;
create policy "signed in buyer report listing" on public.listing_reports
for insert to authenticated with check (
  reporter_id = auth.uid()
  and exists (select 1 from public.listings l where l.id = listing_id and l.status = 'active')
);
drop policy if exists "admin manage listing reports" on public.listing_reports;
create policy "admin manage listing reports" on public.listing_reports
for update to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.record_listing_view(listing_uuid uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.listings where id = listing_uuid and status = 'active') then
    return;
  end if;
  if auth.uid() is null then
    insert into public.listing_views(listing_id) values (listing_uuid);
  else
    insert into public.listing_views(listing_id, viewer_id) values (listing_uuid, auth.uid())
    on conflict (listing_id, viewer_id, viewed_on) where viewer_id is not null do nothing;
  end if;
  update public.listings
  set view_count = view_count + 1, updated_at = now()
  where id = listing_uuid and (
    auth.uid() is null or exists (
      select 1 from public.listing_views v
      where v.listing_id = listing_uuid and v.viewer_id = auth.uid() and v.viewed_on = current_date
    )
  );
end;
$$;
revoke all on function public.record_listing_view(uuid) from public;
grant execute on function public.record_listing_view(uuid) to anon, authenticated, service_role;

create or replace function public.create_promora_notification(
  target_user uuid, kind text, heading text, message_text text, target_type text default null, target_id text default null
) returns void language plpgsql security definer set search_path = public
as $$
begin
  if target_user is not null and target_user <> auth.uid() then
    insert into public.user_notifications(user_id, notification_type, title, body, entity_type, entity_id)
    values (target_user, kind, heading, coalesce(message_text,''), target_type, target_id);
  end if;
end;
$$;
revoke all on function public.create_promora_notification(uuid,text,text,text,text,text) from public;
grant execute on function public.create_promora_notification(uuid,text,text,text,text,text) to service_role;

create or replace function public.notify_promora_question()
returns trigger language plpgsql security definer set search_path = public
as $$
declare seller_user uuid; listing_title text;
begin
  select seller_id, title into seller_user, listing_title from public.listings where id = new.listing_id;
  perform public.create_promora_notification(seller_user, 'question', 'New product question',
    'A buyer asked a question about ' || coalesce(listing_title, 'your listing') || '.', 'listing', new.listing_id::text);
  return new;
end;
$$;
drop trigger if exists promora_question_notification on public.product_questions;
create trigger promora_question_notification after insert on public.product_questions
for each row execute function public.notify_promora_question();

create or replace function public.notify_promora_answer()
returns trigger language plpgsql security definer set search_path = public
as $$
declare asker_user uuid; listing_title text;
begin
  select q.asker_id, l.title into asker_user, listing_title
  from public.product_questions q join public.listings l on l.id = q.listing_id
  where q.id = new.question_id;
  perform public.create_promora_notification(asker_user, 'answer', 'Seller replied',
    'The seller replied to your question about ' || coalesce(listing_title, 'a listing') || '.', 'question', new.question_id::text);
  return new;
end;
$$;
drop trigger if exists promora_answer_notification on public.product_answers;
create trigger promora_answer_notification after insert on public.product_answers
for each row execute function public.notify_promora_answer();

create or replace function public.notify_promora_follow()
returns trigger language plpgsql security definer set search_path = public
as $$
declare follower_name text;
begin
  select coalesce(full_name,'A PROMORA buyer') into follower_name from public.profiles where id = new.follower_id;
  perform public.create_promora_notification(new.seller_id, 'follower', 'New store follower',
    coalesce(follower_name, 'A PROMORA buyer') || ' started following your store.', 'seller', new.follower_id::text);
  return new;
end;
$$;
drop trigger if exists promora_follow_notification on public.seller_follows;
create trigger promora_follow_notification after insert on public.seller_follows
for each row execute function public.notify_promora_follow();

create or replace function public.notify_promora_price_alert()
returns trigger language plpgsql security definer set search_path = public
as $$
declare alert_row record;
begin
  if new.price_ugx is distinct from old.price_ugx and new.price_ugx < old.price_ugx then
    for alert_row in
      select id, user_id, target_price_ugx from public.price_alerts
      where listing_id = new.id and is_active = true
        and target_price_ugx >= new.price_ugx
        and (last_notified_at is null or last_notified_at < now() - interval '30 days')
    loop
      insert into public.user_notifications(user_id, notification_type, title, body, entity_type, entity_id)
      values (alert_row.user_id, 'price_drop', 'A watched price has dropped',
        new.title || ' is now UGX ' || to_char(new.price_ugx, 'FM999,999,999,999'), 'listing', new.id::text);
      update public.price_alerts set last_notified_at = now() where id = alert_row.id;
    end loop;
  end if;
  return new;
end;
$$;
drop trigger if exists promora_price_alert_notification on public.listings;
create trigger promora_price_alert_notification after update of price_ugx on public.listings
for each row execute function public.notify_promora_price_alert();

grant select, insert, delete on public.seller_follows to authenticated;
grant select on public.listing_views to authenticated;
grant select, update on public.user_notifications to authenticated;
grant select, insert, update on public.listing_reports to authenticated;
