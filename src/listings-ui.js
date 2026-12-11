import { authApi, listingsApi } from "./marketplace-api.js";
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
    priceUGX: price, condition: "used", city, area, stockQuantity: 1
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
