const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const envValue = (env, key) => String(env[key] || "").trim();

export async function requireUser(request, env) {
  const authorization = request.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) throw new Error("Sign in to continue.");
  const response = await fetch(envValue(env, "SUPABASE_URL") + "/auth/v1/user", {
    headers: { apikey: envValue(env, "SUPABASE_PUBLISHABLE_KEY"), authorization }
  });
  if (!response.ok) throw new Error("Your session has expired. Sign in again.");
  return response.json();
}

export async function dbRequest(env, path, options = {}) {
  const key = envValue(env, "SUPABASE_SERVICE_ROLE_KEY");
  if (!key) throw new Error("Payment service is not configured: missing Supabase server key.");
  const response = await fetch(envValue(env, "SUPABASE_URL") + "/rest/v1/" + path, {
    method: options.method || "GET",
    headers: {
      apikey: key,
      authorization: "Bearer " + key,
      "content-type": "application/json",
      prefer: options.prefer || "return=representation"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) throw new Error(data?.message || data?.hint || data?.details || "Database request failed.");
  return data;
}

export async function verifyAndActivate(env, transactionId, expectedRef = "") {
  if (!transactionId || !/^\\d+$/.test(String(transactionId))) throw new Error("Missing or invalid Flutterwave transaction ID.");
  const secret = envValue(env, "FLW_SECRET_KEY");
  if (!secret) throw new Error("Payment service is not configured: missing Flutterwave secret key.");
  const response = await fetch("https://api.flutterwave.com/v3/transactions/" + encodeURIComponent(transactionId) + "/verify", {
    headers: { authorization: "Bearer " + secret, accept: "application/json" }
  });
  const result = await response.json();
  if (!response.ok || result.status !== "success" || !result.data) throw new Error("Flutterwave could not verify this transaction.");
  const tx = result.data;
  if (tx.status !== "successful" || tx.currency !== "UGX") throw new Error("Payment is not successful in UGX.");
  const reference = String(tx.tx_ref || "");
  if (expectedRef && reference !== expectedRef) throw new Error("Payment reference does not match this request.");
  const rows = await dbRequest(env, "platform_payment_records?provider=eq.flutterwave&provider_reference=eq." + encodeURIComponent(reference) + "&select=id,purpose,amount_ugx,currency,status");
  const payment = rows?.[0];
  if (!payment) throw new Error("No PROMORA platform payment matches this reference.");
  if (Number(tx.amount) !== Number(payment.amount_ugx) || Number(tx.charged_amount) < Number(payment.amount_ugx)) {
    throw new Error("The amount paid does not match the PROMORA amount.");
  }
  if (payment.currency !== "UGX") throw new Error("Payment currency does not match.");
  if (payment.status === "successful") return { alreadyProcessed: true, purpose: payment.purpose };
  const rpc = await fetch(envValue(env, "SUPABASE_URL") + "/rest/v1/rpc/admin_verify_platform_payment", {
    method: "POST",
    headers: {
      apikey: envValue(env, "SUPABASE_SERVICE_ROLE_KEY"),
      authorization: "Bearer " + envValue(env, "SUPABASE_SERVICE_ROLE_KEY"),
      "content-type": "application/json"
    },
    body: JSON.stringify({ payment_uuid: payment.id, reference_text: String(tx.flw_ref || reference) })
  });
  if (!rpc.ok) {
    const detail = await rpc.text();
    if (!detail.includes("already been verified")) throw new Error("Payment was verified by Flutterwave but PROMORA activation failed. Contact support with reference " + reference + ".");
  }
  return { alreadyProcessed: false, purpose: payment.purpose };
}

export { json, envValue };
