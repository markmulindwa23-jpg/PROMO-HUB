import { requireSupabase } from "./supabase.js";

export const platformApi = {
  async plans() {
    const { data, error } = await requireSupabase().from("seller_subscription_plans")
      .select("*").eq("is_active", true).order("sort_order");
    if (error) throw error;
    return data || [];
  },
  async myListings() {\n    const db = requireSupabase();\n    const { data: userData, error: userError } = await db.auth.getUser();\n    if (userError) throw userError;\n    if (!userData.user) return [];\n    const { data, error } = await db.from("listings").select("id,title,price_ugx,city,status,is_promoted,created_at").eq("seller_id", userData.user.id).order("created_at", { ascending: false });\n    if (error) throw error;\n    return data || [];\n  },\n  async sellerQuestions() {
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
  async requestSubscription(planId) {
    const db = requireSupabase();
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error("Sign in to continue.");
    const { data: plan, error: planError } = await db.from("seller_subscription_plans")
      .select("id,price_ugx").eq("id", planId).eq("is_active", true).single();
    if (planError) throw planError;
    const { data: sub, error } = await db.from("seller_subscriptions")
      .insert({ seller_id: userData.user.id, plan_id: plan.id, status: "pending" }).select().single();
    if (error) throw error;
    const { data: payment, error: paymentError } = await db.from("platform_payment_records")
      .insert({ payer_id: userData.user.id, purpose: "subscription", subscription_id: sub.id, amount_ugx: plan.price_ugx, provider: "manual", status: "pending" })
      .select().single();
    if (paymentError) throw paymentError;
    return { subscription: sub, payment };
  },
  async requestAdvertising(listingId, packageId) {
    const db = requireSupabase();
    const { data: userData, error: userError } = await db.auth.getUser();
    if (userError) throw userError;
    if (!userData.user) throw new Error("Sign in to continue.");
    const { data: pack, error: packError } = await db.from("advertising_packages")
      .select("id,price_ugx").eq("id", packageId).eq("is_active", true).single();
    if (packError) throw packError;
    const { data: purchase, error } = await db.from("advertisement_purchases")
      .insert({ buyer_id: userData.user.id, seller_id: userData.user.id, listing_id: listingId, package_id: packageId, payment_status: "pending" })
      .select().single();
    if (error) throw error;
    const { data: payment, error: paymentError } = await db.from("platform_payment_records")
      .insert({ payer_id: userData.user.id, purpose: "advertising", advertisement_purchase_id: purchase.id, amount_ugx: pack.price_ugx, provider: "manual", status: "pending" })
      .select().single();
    if (paymentError) throw paymentError;
    return { purchase, payment };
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
