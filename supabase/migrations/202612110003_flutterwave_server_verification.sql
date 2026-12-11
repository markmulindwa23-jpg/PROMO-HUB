-- Flutterwave payments must only be marked successful after server-side verification.
-- Manual admin verification remains available for legacy/manual payment records.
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
  if payment_row.provider='flutterwave' and coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Flutterwave payments must be verified by the trusted payment service';
  end if;
  if payment_row.status = 'successful' then raise exception 'Payment has already been verified'; end if;
  if payment_row.status <> 'pending' then raise exception 'Only pending payments can be verified'; end if;

  update public.platform_payment_records
  set status='successful',
      provider_reference=coalesce(nullif(reference_text,''), provider_reference),
      verified_by=auth.uid(),
      verified_at=now()
  where id=payment_uuid;

  insert into public.admin_audit_logs(actor_id,action,entity_type,entity_id,details)
  values (auth.uid(), 'platform_payment_verified', 'platform_payment', payment_uuid::text, jsonb_build_object('purpose',payment_row.purpose,'amount_ugx',payment_row.amount_ugx,'provider',payment_row.provider));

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
