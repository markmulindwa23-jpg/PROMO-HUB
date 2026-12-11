import { envValue, json, requireUser, verifyAndActivate, dbRequest } from "../../_lib/payments.js";

export async function onRequestPost({ request, env }) {
  try {
    const user = await requireUser(request, env);
    const input = await request.json();
    const txRef = String(input.txRef || "");
    const transactionId = String(input.transactionId || "");
    if (!txRef || !transactionId) return json({ error: "Missing payment reference." }, 400);
    const rows = await dbRequest(env, "platform_payment_records?provider=eq.flutterwave&provider_reference=eq." + encodeURIComponent(txRef) + "&payer_id=eq." + encodeURIComponent(user.id) + "&select=id");
    if (!rows?.length) return json({ error: "This payment does not belong to your account." }, 403);
    const result = await verifyAndActivate(env, transactionId, txRef);
    return json({ ok: true, purpose: result.purpose, alreadyProcessed: result.alreadyProcessed });
  } catch (error) {
    return json({ error: error.message || "Could not verify payment." }, 400);
  }
}
