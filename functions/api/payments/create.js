import { dbRequest, envValue, json, requireUser } from "../../_lib/payments.js";

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    if (!user.email) return json({ error: "Add an email address to your account before making a payment." }, 400);\n    if (!envValue(env, "FLW_SECRET_KEY")) throw new Error("Payment service is not configured: missing Flutterwave secret key.");\n    const input = await request.json();
    const purpose = input?.purpose;
    if (!["subscription", "advertising"].includes(purpose)) return json({ error: "Unsupported payment purpose." }, 400);

    let amount, subscriptionId = null, advertisementPurchaseId = null;
    if (purpose === "subscription") {
      const planId = String(input.planId || "");
      if (!planId) return json({ error: "Choose a subscription plan." }, 400);
      const plans = await dbRequest(env, "seller_subscription_plans?id=eq." + encodeURIComponent(planId) + "&is_active=eq.true&select=id,price_ugx");
      if (!plans?.length) return json({ error: "This subscription plan is unavailable." }, 404);
      amount = Number(plans[0].price_ugx);
      const rows = await dbRequest(env, "seller_subscriptions", { method: "POST", body: { seller_id: user.id, plan_id: plans[0].id, status: "pending" } });
      subscriptionId = rows?.[0]?.id;
    } else {
      const listingId = String(input.listingId || "");
      const packageId = String(input.packageId || "");
      if (!listingId || !packageId) return json({ error: "Choose an active listing and an advertising package." }, 400);
      const listings = await dbRequest(env, "listings?id=eq." + encodeURIComponent(listingId) + "&seller_id=eq." + encodeURIComponent(user.id) + "&status=eq.active&select=id");
      if (!listings?.length) return json({ error: "Only your approved, active listings can be promoted." }, 403);
      const packs = await dbRequest(env, "advertising_packages?id=eq." + encodeURIComponent(packageId) + "&is_active=eq.true&select=id,price_ugx");
      if (!packs?.length) return json({ error: "This advertising package is unavailable." }, 404);
      amount = Number(packs[0].price_ugx);
      const rows = await dbRequest(env, "advertisement_purchases", { method: "POST", body: { buyer_id: user.id, seller_id: user.id, listing_id: listingId, package_id: packs[0].id, payment_status: "pending" } });
      advertisementPurchaseId = rows?.[0]?.id;
    }
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("Invalid platform price configured.");

    const txRef = "PROMORA-" + purpose.toUpperCase() + "-" + crypto.randomUUID();
    const paymentRows = await dbRequest(env, "platform_payment_records", {
      method: "POST",
      body: {
        payer_id: user.id, purpose, subscription_id: subscriptionId,
        advertisement_purchase_id: advertisementPurchaseId,
        provider: "flutterwave", provider_reference: txRef,
        amount_ugx: amount, currency: "UGX", status: "pending"
      }
    });
    const payment = paymentRows?.[0];
    if (!payment) throw new Error("Could not create the platform payment record.");

    const origin = (envValue(env, "APP_URL") || new URL(request.url).origin).replace(/\\/+$/, "");
    const flwResponse = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST",
      headers: { authorization: "Bearer " + envValue(env, "FLW_SECRET_KEY"), "content-type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef,
        amount,
        currency: "UGX",
        redirect_url: origin + "/?payment=flutterwave",
        payment_options: "card, mobilemoneyuganda",
        customer: { email: user.email, name: user.user_metadata?.full_name || user.email, phonenumber: user.phone || undefined },
        meta: { promora_payment_id: payment.id, purpose },
        customizations: { title: "PROMORA", description: purpose === "subscription" ? "Seller subscription" : "Listing advertising", logo: origin + "/assets/promora-logo.svg" }
      })
    });
    const checkout = await flwResponse.json();
    if (!flwResponse.ok || checkout.status !== "success" || !checkout.data?.link) {
      await dbRequest(env, "platform_payment_records?id=eq." + encodeURIComponent(payment.id), { method: "PATCH", body: { status: "failed" } });
      throw new Error(checkout.message || "Flutterwave could not start checkout.");
    }
    return json({ checkoutUrl: checkout.data.link, txRef, paymentId: payment.id });
  } catch (error) {
    return json({ error: error.message || "Could not start payment." }, 400);
  }
}
