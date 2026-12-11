import { requireSupabase } from "./supabase.js";
import { authApi } from "./marketplace-api.js";

const db = () => requireSupabase();
const slugify = value => String(value || "").toLowerCase().normalize("NFKD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export const growthApi = {
  async currentUser() { return authApi.currentUser(); },

  async getSellerDashboard() {
    const user = await authApi.currentUser();
    if (!user) throw new Error("Sign in to open Seller Centre.");
    const [profile, listings, questions, subscriptions, adverts, payments, follows] = await Promise.all([
      db().from("seller_profiles").select("*").eq("user_id", user.id).maybeSingle(),
      db().from("listings").select("id,title,price_ugx,status,is_promoted,view_count,created_at,video_url,stock_quantity").eq("seller_id", user.id).order("created_at", { ascending: false }),
      db().from("product_questions").select("id,question,created_at,listing_id,listings!inner(title,seller_id),product_answers(answer)").eq("listings.seller_id", user.id).order("created_at", { ascending: false }).limit(30),
      db().from("seller_subscriptions").select("id,status,starts_at,expires_at,created_at,seller_subscription_plans(name,price_ugx)").eq("seller_id", user.id).order("created_at", { ascending: false }).limit(10),
      db().from("advertisement_purchases").select("id,listing_id,package_id,payment_status,starts_at,expires_at,created_at").eq("seller_id", user.id).order("created_at", { ascending: false }).limit(20),
      db().from("platform_payment_records").select("id,purpose,amount_ugx,status,created_at,provider").eq("payer_id", user.id).order("created_at", { ascending: false }).limit(20),
      db().from("seller_follows").select("follower_id", { count: "exact", head: true }).eq("seller_id", user.id)
    ]);
    for (const result of [profile, listings, questions, subscriptions, adverts, payments, follows]) if (result.error) throw result.error;
    const rows = listings.data || [];
    const ids = rows.map(x => x.id);
    let views = [];
    if (ids.length) {
      const result = await db().from("listing_views").select("listing_id,viewed_on").in("listing_id", ids);
      if (result.error) throw result.error;
      views = result.data || [];
    }
    const since7 = Date.now() - 7 * 86400000;
    const since30 = Date.now() - 30 * 86400000;
    const views7 = views.filter(x => new Date(x.viewed_on).getTime() >= since7).length;
    const views30 = views.filter(x => new Date(x.viewed_on).getTime() >= since30).length;
    return {
      user, profile: profile.data, listings: rows, questions: questions.data || [],
      subscriptions: subscriptions.data || [], adverts: adverts.data || [], payments: payments.data || [],
      followers: follows.count || 0, views7, views30,
      totalViews: rows.reduce((sum, x) => sum + Number(x.view_count || 0), 0)
    };
  },

  async saveStorefront(input) {
    const user = await authApi.currentUser();
    if (!user) throw new Error("Sign in to update your storefront.");
    const businessName = String(input.business_name || "").trim();
    if (businessName.length < 2) throw new Error("Enter your shop or business name.");
    const payload = {
      user_id: user.id,
      business_name: businessName,
      description: String(input.description || "").trim(),
      location: String(input.location || "").trim(),
      phone: String(input.phone || "").trim() || null,
      whatsapp_number: String(input.whatsapp_number || "").trim() || null,
      website_url: String(input.website_url || "").trim() || null,
      logo_url: String(input.logo_url || "").trim() || null,
      banner_url: String(input.banner_url || "").trim() || null,
      store_slug: slugify(input.store_slug || businessName)
    };
    const { data, error } = await db().from("seller_profiles").upsert(payload, { onConflict: "user_id" }).select().single();
    if (error) throw error;
    return data;
  },

  async sellerIdForSlug(slug) {
    const { data, error } = await db().from("seller_profiles").select("user_id")
      .eq("store_slug", String(slug || "").trim()).maybeSingle();
    if (error) throw error;
    if (!data?.user_id) throw new Error("This storefront link is not available.");
    return data.user_id;
  },

  async getStorefront(userId) {
    const { data: profile, error } = await db().from("seller_profiles").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    if (!profile) throw new Error("This seller storefront is not available.");
    const [listings, reviews, followerCount] = await Promise.all([
      db().from("listings").select("id,title,description,price_ugx,old_price_ugx,city,area,is_promoted,view_count,stock_quantity,video_url,listing_images(storage_path,alt_text,sort_order)").eq("seller_id", userId).eq("status", "active").order("is_promoted", { ascending: false }).order("created_at", { ascending: false }),
      db().from("reviews").select("rating").eq("seller_id", userId),
      db().from("seller_follows").select("follower_id", { count: "exact", head: true }).eq("seller_id", userId)
    ]);
    for (const result of [listings, reviews, followerCount]) if (result.error) throw result.error;
    const ratingRows = reviews.data || [];
    const averageRating = ratingRows.length ? ratingRows.reduce((sum, x) => sum + Number(x.rating), 0) / ratingRows.length : null;
    return { profile, listings: (listings.data || []).map(row => ({ ...row, imageUrl: row.listing_images?.[0]?.storage_path ? db().storage.from("listing-images").getPublicUrl(row.listing_images[0].storage_path).data.publicUrl : "" })), followers: followerCount.count || 0, reviewCount: ratingRows.length, averageRating };
  },

  async followSeller(sellerId) {
    const user = await authApi.currentUser();
    if (!user) throw new Error("Sign in to follow a seller.");
    if (user.id === sellerId) throw new Error("You cannot follow your own store.");
    const { error } = await db().from("seller_follows").upsert({ follower_id: user.id, seller_id: sellerId });
    if (error) throw error;
  },
  async unfollowSeller(sellerId) {
    const user = await authApi.currentUser();
    if (!user) throw new Error("Sign in to manage followed sellers.");
    const { error } = await db().from("seller_follows").delete().eq("follower_id", user.id).eq("seller_id", sellerId);
    if (error) throw error;
  },
  async myFollows() {
    const user = await authApi.currentUser();
    if (!user) return [];
    const { data, error } = await db().from("seller_follows").select("seller_id,created_at").eq("follower_id", user.id).order("created_at", { ascending: false });
    if (error) throw error;
    const ids = (data || []).map(x => x.seller_id);
    if (!ids.length) return [];
    const profiles = await db().from("seller_profiles").select("user_id,business_name,location,verification_status,store_slug,logo_url").in("user_id", ids);
    if (profiles.error) throw profiles.error;
    return profiles.data || [];
  },

  async getTrending(limit = 12, city = "All Uganda") {
    let query = db().from("listings")
      .select("id,seller_id,title,price_ugx,city,area,is_promoted,view_count,video_url,listing_images(storage_path,alt_text,sort_order)")
      .eq("status", "active");
    if (city && city !== "All Uganda") query = query.ilike("city", city);
    const { data, error } = await query.order("view_count", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
    if (error) throw error;
    const rows = data || [];
    const sellerIds = [...new Set(rows.map(x => x.seller_id))];
    const sellers = sellerIds.length
      ? await db().from("seller_profiles").select("user_id,business_name,verification_status").in("user_id", sellerIds)
      : { data: [], error: null };
    if (sellers.error) throw sellers.error;
    const map = new Map((sellers.data || []).map(x => [x.user_id, x]));
    return rows.map(row => ({
      ...row, seller: map.get(row.seller_id) || null,
      imageUrl: row.listing_images?.[0]?.storage_path
        ? db().storage.from("listing-images").getPublicUrl(row.listing_images[0].storage_path).data.publicUrl
        : ""
    }));
  },

  async recordView(listingId) {
    const key = "promora-view-" + listingId;
    try { if (sessionStorage.getItem(key)) return; } catch {}
    const { error } = await db().rpc("record_listing_view", { listing_uuid: listingId });
    if (error) throw error;
    try { sessionStorage.setItem(key, "1"); } catch {}
  },
  async reportListing(listingId, reason, details = "") {
    const user = await authApi.currentUser();
    if (!user) throw new Error("Sign in to report a listing.");
    const { error } = await db().from("listing_reports").insert({
      listing_id: listingId, reporter_id: user.id, reason, details: String(details).trim() || null
    });
    if (error) throw error;
  },

  async notifications() {
    const user = await authApi.currentUser();
    if (!user) return [];
    const { data, error } = await db().from("user_notifications")
      .select("id,notification_type,title,body,entity_type,entity_id,read_at,created_at")
      .eq("user_id", user.id).order("created_at", { ascending: false }).limit(40);
    if (error) throw error;
    return data || [];
  },
  async markNotificationRead(id) {
    const { error } = await db().from("user_notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
  },
  async myPriceAlerts() {
    const user = await authApi.currentUser();
    if (!user) return [];
    const { data, error } = await db().from("price_alerts")
      .select("id,listing_id,target_price_ugx,is_active,last_notified_at,listings!inner(title,price_ugx,status)")
      .eq("user_id", user.id).order("created_at", { ascending: false });
    if (error) throw error;
    return data || [];
  },
  async disablePriceAlert(id) {
    const { error } = await db().from("price_alerts").update({ is_active: false }).eq("id", id);
    if (error) throw error;
  },

  async isAdmin() {
    const user = await authApi.currentUser();
    if (!user) return false;
    const { data, error } = await db().from("user_roles").select("role")
      .eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (error) throw error;
    return !!data;
  },
  async adminReports() {
    const { data, error } = await db().from("listing_reports")
      .select("id,reason,details,status,created_at,listing_id,reporter_id,listings!inner(title,seller_id,status)")
      .order("created_at", { ascending: false }).limit(100);
    if (error) throw error;
    return data || [];
  },
  async updateReport(id, status, notes = "") {
    if (!["reviewed", "resolved", "dismissed"].includes(status)) throw new Error("Invalid report status.");
    const user = await authApi.currentUser();
    const { error } = await db().from("listing_reports").update({
      status, resolution_notes: String(notes).trim() || null,
      reviewed_by: user.id, reviewed_at: new Date().toISOString()
    }).eq("id", id);
    if (error) throw error;
  },
  async updateInventory(id, quantity) {
    const value = Number(quantity);
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("Enter a whole-number stock quantity of zero or more.");
    const { error } = await db().rpc("seller_update_listing_inventory", { listing_uuid: id, quantity_value: value });
    if (error) throw error;
  },
  async moderateListing(id, status) {
    if (!["active", "rejected", "suspended"].includes(status)) throw new Error("Invalid listing status.");
    const { error } = await db().from("listings").update({ status }).eq("id", id);
    if (error) throw error;
  }
};
