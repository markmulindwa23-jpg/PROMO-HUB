import { requireSupabase } from "./supabase.js";

export const platformApi = {
  async plans() {
    const { data, error } = await requireSupabase().from("seller_subscription_plans")
      .select("*").eq("is_active", true).order("sort_order");
    if (error) throw error;
    return data || [];
  },
  async myListings() {
    const db = requireSupabase();
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) return [];
    const { data, error } = await db.from("listings").select("id,title,price_ugx,city,status,is_promoted,created_at").eq("seller_id", userData.user.id).order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async sellerQuestions() {
    const db = requireSupabase();
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) return [];
    const { data, error } = await db.from("product_questions")
      .select("id,question,created_at,listing_id,listings!inner(title,seller_id),product_answers(answer)")
      .eq("listings.seller_id", userData.user.id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async answerQuestion(questionId, answer) {
    const db = requireSupabase();
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error("Sign in to answer questions.");
    const { error } = await db.from("product_answers").insert({
      question_id: questionId, responder_id: userData.user.id, answer
    });
    if (error) throw error;
  },
  async mySubscriptions() {
    const { data, error } = await requireSupabase().from("seller_subscriptions")
      .select("*, seller_subscription_plans(name,price_ugx,duration_days)")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async myPayments() {
    const { data, error } = await requireSupabase().from("platform_payment_records")
      .select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async startPlatformCheckout(payload) {
    const db = requireSupabase();
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    const token = data.session?.access_token;
    if (!token) throw new Error("Sign in to continue.");
    const response = await fetch("/api/payments/create", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Could not start Flutterwave checkout.");
    return result;
  },
  async requestSubscription(planId) {
    return this.startPlatformCheckout({ purpose: "subscription", planId });
  },
  async requestAdvertising(listingId, packageId) {
    return this.startPlatformCheckout({ purpose: "advertising", listingId, packageId });
  },
  async verifyFlutterwave(txRef, transactionId) {
    const db = requireSupabase();
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    const token = data.session?.access_token;
    if (!token) throw new Error("Sign in again to confirm your payment.");
    const response = await fetch("/api/payments/verify", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + token },
      body: JSON.stringify({ txRef, transactionId })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || "Payment confirmation is pending.");
    return result;
  },
  async adminData() {
    const db = requireSupabase();
    const [listings, sellers, payments, plans] = await Promise.all([
      db.from("listings").select("id,title,price_ugx,city,status,seller_id,created_at").order("created_at",{ascending:false}).limit(100),
      db.from("seller_profiles").select("user_id,business_name,location,verification_status,created_at").order("created_at",{ascending:false}).limit(100),
      db.from("platform_payment_records").select("*").order("created_at",{ascending:false}).limit(100),
      db.from("seller_subscription_plans").select("*").order("sort_order")
    ]);
    for (const item of [listings,sellers,payments,plans]) if (item.error) throw item.error;
    return { listings:listings.data||[], sellers:sellers.data||[], payments:payments.data||[], plans:plans.data||[] };
  },
  async isAdmin() {
    const db = requireSupabase();
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) return false;
    const { data, error } = await db.from("user_roles").select("role")
      .eq("user_id", userData.user.id).eq("role","admin").maybeSingle();
    if (error) throw error;
    return !!data;
  },
  async moderateListing(id, status) {
    if (!["active","rejected","suspended"].includes(status)) throw new Error("Invalid listing status.");
    const { error } = await requireSupabase().from("listings").update({ status }).eq("id",id);
    if (error) throw error;
  },
  async verifySeller(userId, status) {
    if (!["verified","rejected","pending"].includes(status)) throw new Error("Invalid verification status.");
    const { error } = await requireSupabase().from("seller_profiles").update({ verification_status:status }).eq("user_id",userId);
    if (error) throw error;
  },
  async verifyPayment(paymentId, reference) {
    const { error } = await requireSupabase().rpc("admin_verify_platform_payment", {
      payment_uuid: paymentId, reference_text: reference || null
    });
    if (error) throw error;
  },
  async savePlan(plan) {
    const { error } = await requireSupabase().from("seller_subscription_plans").upsert({
      id: plan.id, name: plan.name, description: plan.description || null,
      price_ugx: Number(plan.price_ugx), duration_days: Number(plan.duration_days),
      listing_limit: plan.listing_limit ? Number(plan.listing_limit) : null,
      is_active: plan.is_active !== false, sort_order: Number(plan.sort_order || 0)
    });
    if (error) throw error;
  }
};
