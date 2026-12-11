import { envValue, json, verifyAndActivate } from "../../_lib/payments.js";

export async function onRequestPost({ request, env }) {
  try {
    const expected = envValue(env, "FLW_WEBHOOK_SECRET_HASH");
    const supplied = request.headers.get("verif-hash") || "";
    if (!expected || !supplied || supplied !== expected) return json({ error: "Invalid webhook signature." }, 401);
    const event = await request.json();
    const data = event?.data || {};
    if (data.id && data.tx_ref && (data.status === "successful" || event?.event === "charge.completed")) {
      await verifyAndActivate(env, String(data.id), String(data.tx_ref));
    }
    return json({ received: true });
  } catch (error) {
    return json({ error: error.message || "Webhook processing failed." }, 400);
  }
}
