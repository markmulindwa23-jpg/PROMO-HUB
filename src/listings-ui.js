import { authApi, listingsApi, buyerApi } from "./marketplace-api.js";
import { requireSupabase } from "./supabase.js";

const CATEGORY_MAP = {
  electronics:"electronics", fashion:"fashion", home:"home-garden",
  supermarket:"food-supermarket", kids:"kids-family", beauty:"beauty-health",
  sports:"sports-tourism", automotive:"automotive", realestate:"real-estate",
  agriculture:"agriculture", services:"services-jobs", promos:"promos-deals"
};

function message(text, type="success") {
  if (typeof window.showToast === "function") window.showToast(text, type);
  else window.alert(text);
}

async function submitListing(form) {
  const user = await authApi.currentUser();
  if (!user) {
    window.openAuthModal?.();
    message("Please sign in or create an account before posting an advert.", "error");
    return;
  }
  const value = (id) => document.getElementById(id)?.value?.trim() || "";
  const title = value("new-ad-title");
  const category = value("new-ad-cat");
  const price = Number(value("new-ad-price"));
  const location = value("new-ad-loc");
  const sellerName = value("new-ad-seller") || user.user_metadata?.full_name || "PROMORA Seller";
  const sellerPhone = value("new-ad-phone") || user.user_metadata?.phone || "";
  const imageFile = document.getElementById("new-ad-image")?.files?.[0] || null;
  if (imageFile && (!["image/jpeg","image/png","image/webp"].includes(imageFile.type) || imageFile.size > 5 * 1024 * 1024)) throw new Error("Use a JPG, PNG or WebP image up to 5MB.");
  const description = value("new-ad-desc");
  const videoUrl = value("new-ad-video-url");
  if (videoUrl && !/^https?:\/\//i.test(videoUrl)) throw new Error("Enter a valid public video URL.");
  if (!title || !category || !Number.isSafeInteger(price) || price < 0 || !location || !description) {
    throw new Error("Please complete all advert details and enter a valid price.");
  }

  const db = requireSupabase();
  const { error: profileError } = await db.from("seller_profiles").upsert({
    user_id: user.id,
    business_name: sellerName,
    phone: sellerPhone || null,
    location
  }, { onConflict: "user_id" });
  if (profileError) throw profileError;

  const parts = location.split(",").map(x => x.trim()).filter(Boolean);
  const city = parts[0] || "Kampala";
  const area = parts.slice(1).join(", ") || null;
  const created = await listingsApi.create({
    sellerId: user.id, title, description,
    categoryId: CATEGORY_MAP[category] || category,
    priceUGX: price, condition: "used", city, area, stockQuantity: 1, videoUrl: videoUrl || null
  });
  if (imageFile) {
    const extension = imageFile.type === "image/png" ? "png" : imageFile.type === "image/webp" ? "webp" : "jpg";
    const storagePath = user.id + "/" + created.id + "/" + crypto.randomUUID() + "." + extension;
    const { error: uploadError } = await db.storage.from("listing-images").upload(storagePath, imageFile, { contentType: imageFile.type, upsert: false });
    if (uploadError) throw uploadError;
    const { error: imageError } = await db.from("listing_images").insert({ listing_id: created.id, storage_path: storagePath, alt_text: title, sort_order: 0 });
    if (imageError) throw imageError;
  }
  window.closeModal?.();
  message("Your advert has been saved to PROMORA and submitted for review. It will appear publicly after approval.");
  window.dispatchEvent(new CustomEvent("promora:listing-created", { detail: created }));
}

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form || form.id !== "new-ad-form" && !form.querySelector("#new-ad-title")) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const button = form.querySelector('button[type="submit"]');
  if (button) { button.disabled = true; button.textContent = "Submitting..."; }
  try {
    await submitListing(form);
  } catch (error) {
    message(error.message || "We could not save this advert. Please try again.", "error");
  } finally {
    if (button) { button.disabled = false; button.textContent = "Publish Advert"; }
  }
}, true);

async function restoreFavorites() {
  try { const user = await authApi.currentUser(); if (!user) return; const ids = await buyerApi.myFavorites(user.id); window.PROMORA_SET_FAVORITES?.(ids); } catch (error) { console.warn("PROMORA favourites could not be restored:", error); }
}
window.addEventListener("promohub:auth-change", restoreFavorites);

async function refreshPublicListings() {
  try {
    const db = requireSupabase();
    const rows = await listingsApi.browse({ sort: "newest" });
    const sellerIds = [...new Set(rows.map(x => x.seller_id))];
    const sellerResult = sellerIds.length
      ? await db.from("seller_profiles").select("user_id,business_name,phone,verification_status").in("user_id", sellerIds)
      : { data: [], error: null };
    if (sellerResult.error) throw sellerResult.error;
    const sellerMap = new Map((sellerResult.data || []).map(x => [x.user_id, x]));
    const mapped = rows.map(row => {
      const seller = sellerMap.get(row.seller_id) || {};
      const imagePath = (row.listing_images || []).slice().sort((a,b)=>(a.sort_order||0)-(b.sort_order||0))[0]?.storage_path;
      const image = imagePath ? db.storage.from("listing-images").getPublicUrl(imagePath).data.publicUrl : "https://placehold.co/500x400/142B52/FFFFFF?text=PROMORA";
      return {
        id: row.id, sellerId: row.seller_id, title: row.title, category: row.category_id || "all",
        badgeText: row.is_promoted ? "PROMOTED" : "LISTED",
        badgeStyle: row.is_promoted ? "bg-orange-500 text-white" : "bg-slate-700 text-white",
        sellerBadge: seller.verification_status === "verified" ? "Verified Seller" : "",
        sellerName: seller.business_name || "PROMORA Seller",
        sellerPhone: seller.phone || "",
        sellerVerified: seller.verification_status === "verified",
        deliveryNote: row.delivery_note || "", rating: 0,
        location: [row.area,row.city].filter(Boolean).join(", "),
        priceUGX: Number(row.price_ugx), oldPriceUGX: row.old_price_ugx ? Number(row.old_price_ugx) : null,
        extraTag: "", isPromoted: !!row.is_promoted, status: "Active",
        image, fallback: "https://placehold.co/500x400/142B52/FFFFFF?text=PROMORA",
        description: row.description || "", videoUrl: row.video_url || ""
      };
    });
    window.PROMORA_SET_LIVE_LISTINGS?.(mapped);
  } catch (error) {
    console.warn("PROMORA live listings could not be loaded:", error);
    window.PROMORA_SET_LIVE_LISTINGS?.([]);
    message("Live adverts are temporarily unavailable. Please try again later.", "error");
  }
}
refreshPublicListings();
restoreFavorites();

window.PROMORA_SAVE_PRICE_ALERT = async (listingId, targetPrice) => {
  const user = await authApi.currentUser();
  if (!user) { window.openAuthModal?.(); throw new Error("Sign in to save a price alert."); }
  return buyerApi.setPriceAlert(user.id, listingId, targetPrice);
};
window.PROMORA_GET_PRICE_ALERTS = async () => buyerApi.myPriceAlerts();
window.PROMORA_DISABLE_PRICE_ALERT = async (listingId) => {
  const alerts = await buyerApi.myPriceAlerts();
  const alert = alerts.find(item => item.listing_id === listingId && item.is_active);
  if (alert) await buyerApi.disablePriceAlert(alert.id);
};
window.PROMORA_TOGGLE_FAVORITE = async (listingId, isAdding) => {
  const user = await authApi.currentUser();
  if (!user) return false;
  if (isAdding) await buyerApi.addFavorite(user.id, listingId);
  else await buyerApi.removeFavorite(user.id, listingId);
  return true;
};
window.PROMORA_ASK_QUESTION = async (listingId, question) => {
  const user = await authApi.currentUser();
  if (!user) { window.openAuthModal?.(); throw new Error("Sign in to ask the seller a question."); }
  return buyerApi.askQuestion(listingId, user.id, question);
};

window.PROMORA_ADD_REVIEW = async (listingId, sellerId, rating, reviewText) => {
  const user = await authApi.currentUser();
  if (!user) { window.openAuthModal?.(); throw new Error("Sign in to leave a review."); }
  return buyerApi.addReview({ listingId, sellerId, reviewerId: user.id, rating, reviewText });
};
