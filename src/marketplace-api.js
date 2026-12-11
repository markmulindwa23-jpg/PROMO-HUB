import { requireSupabase } from "./supabase.js";

export const authApi = {
  async register({ email, password, fullName, phone }) {
    const db = requireSupabase();
    const { data, error } = await db.auth.signUp({
      email, password,
      options: { data: { full_name: fullName, phone: phone || "" } }
    });
    if (error) throw error;
    return data;
  },
  async signIn({ email, password }) {
    const { data, error } = await requireSupabase().auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },
  async signOut() {
    const { error } = await requireSupabase().auth.signOut();
    if (error) throw error;
  },
  async currentUser() {
    const { data, error } = await requireSupabase().auth.getUser();
    if (error) throw error;
    return data.user;
  }
};

export const listingsApi = {
  async browse({ category, query, city, minPrice, maxPrice, sort = "newest" } = {}) {
    let request = requireSupabase().from("listings")
      .select("*, listing_images(storage_path, alt_text, sort_order)")
      .eq("status", "active");
    if (category && category !== "all") request = request.eq("category_id", category);
    if (city && city !== "All Uganda") request = request.ilike("city", city);
    if (query) request = request.or(`title.ilike.%${query}%,description.ilike.%${query}%`);
    if (Number.isFinite(minPrice)) request = request.gte("price_ugx", minPrice);
    if (Number.isFinite(maxPrice)) request = request.lte("price_ugx", maxPrice);
    request = sort === "price-asc" ? request.order("price_ugx") :
      sort === "price-desc" ? request.order("price_ugx", { ascending: false }) :
      request.order("created_at", { ascending: false });
    const { data, error } = await request;
    if (error) throw error;
    return data || [];
  },
  async create({ sellerId, title, description, categoryId, priceUGX, condition, city, area, stockQuantity = 1, videoUrl = null }) {
    const { data, error } = await requireSupabase().from("listings").insert({
      seller_id: sellerId, title, description, category_id: categoryId,
      price_ugx: priceUGX, condition, city, area,
      stock_quantity: stockQuantity, video_url: videoUrl || null, status: "pending"
    }).select().single();
    if (error) throw error;
    return data;
  }
};

export const buyerApi = {
  async myFavorites(userId) {
    const { data, error } = await requireSupabase().from("favorites")
      .select("listing_id").eq("user_id", userId);
    if (error) throw error;
    return (data || []).map(x => x.listing_id);
  },
  async addFavorite(userId, listingId) {
    const { error } = await requireSupabase().from("favorites")
      .upsert({ user_id: userId, listing_id: listingId });
    if (error) throw error;
  },
  async removeFavorite(userId, listingId) {
    const { error } = await requireSupabase().from("favorites").delete()
      .eq("user_id", userId).eq("listing_id", listingId);
    if (error) throw error;
  },
  async setPriceAlert(userId, listingId, targetPriceUGX) {
    const { data, error } = await requireSupabase().from("price_alerts").upsert({
      user_id: userId, listing_id: listingId, target_price_ugx: targetPriceUGX, is_active: true
    }).select().single();
    if (error) throw error;
    return data;
  },
  async addReview({ listingId, reviewerId, sellerId, rating, reviewText }) {
    const { data, error } = await requireSupabase().from("reviews").insert({
      listing_id: listingId, reviewer_id: reviewerId, seller_id: sellerId,
      rating: Number(rating), review_text: reviewText || null
    }).select().single();
    if (error) throw error;
    return data;
  },
  async askQuestion(listingId, askerId, question) {
    const { data, error } = await requireSupabase().from("product_questions")
      .insert({ listing_id: listingId, asker_id: askerId, question }).select().single();
    if (error) throw error;
    return data;
  }
};

// Payment confirmation and admin role assignment are intentionally excluded from
// browser code. They require trusted server-side functions and verified webhooks.
