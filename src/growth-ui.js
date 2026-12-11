import { growthApi } from "./growth-api.js";
import { authApi } from "./marketplace-api.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));
const money = value => "UGX " + Number(value || 0).toLocaleString("en-UG");
let modal, activeTab = "seller", adminMode = false, discoverCity = "All Uganda";

function styles() {
  if (document.getElementById("promora-growth-style")) return;
  const style = document.createElement("style");
  style.id = "promora-growth-style";
  style.textContent = `
  #promora-growth-btn{border:1px solid #142b52;background:#142b52;color:#fff;border-radius:8px;padding:9px 12px;font-size:12px;font-weight:800;cursor:pointer}
  #promora-growth{position:fixed;inset:0;z-index:170;background:#08152dcc;display:none;align-items:flex-start;justify-content:center;padding:3vh 12px;overflow:auto}
  #promora-growth.open{display:flex}#promora-growth .pg-wrap{width:min(1080px,100%);background:#f4f6fa;border-radius:16px;overflow:hidden;box-shadow:0 24px 80px #0005}
  #promora-growth .pg-head{background:#142b52;color:white;padding:17px 22px;display:flex;align-items:center;justify-content:space-between}
  #promora-growth .pg-body{padding:18px;max-height:82vh;overflow:auto;color:#14213b}
  #promora-growth .pg-tabs{display:flex;gap:7px;flex-wrap:wrap;margin-bottom:15px}
  #promora-growth .pg-tab,#promora-growth .pg-btn{border:0;border-radius:8px;padding:9px 12px;font-size:12px;font-weight:800;cursor:pointer}
  #promora-growth .pg-tab{background:#e3e9f2;color:#142b52}#promora-growth .pg-tab.active{background:#142b52;color:white}
  #promora-growth .pg-btn{background:#f97316;color:#17233b}#promora-growth .pg-btn.secondary{background:#e5eaf2;color:#142b52}#promora-growth .pg-btn.danger{background:#fee2e2;color:#991b1b}
  #promora-growth .pg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px}
  #promora-growth .pg-card{background:white;border:1px solid #e1e7f0;border-radius:11px;padding:14px;margin-bottom:11px}
  #promora-growth .pg-muted{font-size:11px;color:#64748b;line-height:1.55}
  #promora-growth .pg-metric{font-size:24px;font-weight:900;color:#142b52;margin-top:5px}
  #promora-growth input,#promora-growth select,#promora-growth textarea{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:9px;font-size:12px;background:white;color:#17233b}
  #promora-growth label{display:block;font-size:11px;font-weight:800;margin:8px 0 5px;color:#334155}
  #promora-growth table{width:100%;border-collapse:collapse;font-size:11px;background:white}
  #promora-growth td,#promora-growth th{padding:9px;border-bottom:1px solid #e5eaf2;text-align:left;vertical-align:top}
  #promora-growth th{background:#edf1f7}
  #promora-growth .pg-product{display:flex;gap:10px;align-items:center;padding:9px 0;border-bottom:1px solid #edf1f7}
  #promora-growth .pg-product img{width:64px;height:58px;object-fit:cover;border-radius:7px;background:#e2e8f0}
  @media(max-width:620px){#promora-growth{padding:0}#promora-growth .pg-wrap{border-radius:0;min-height:100vh}#promora-growth .pg-body{max-height:none}}
  `;
  document.head.appendChild(style);
}

function ensureModal() {
  if (modal) return;
  styles();
  modal = document.createElement("div");
  modal.id = "promora-growth";
  modal.innerHTML = `<div class="pg-wrap"><div class="pg-head"><div><b style="font-size:16px">PROMORA Growth Centre</b><div style="font-size:11px;opacity:.8">Discover · Grow your shop · Build customer relationships</div></div><button data-close style="background:none;border:0;color:white;font-size:25px;cursor:pointer" aria-label="Close">×</button></div><div class="pg-body" id="pg-content">Loading…</div></div>`;
  document.body.appendChild(modal);
  modal.addEventListener("click", event => {
    if (event.target === modal || event.target.closest("[data-close]")) modal.classList.remove("open");
    const tab = event.target.closest("[data-pg-tab]");
    if (tab) { activeTab = tab.dataset.pgTab; renderTab(); }
    const action = event.target.closest("[data-pg-action]");
    if (action) handleAction(action);
  });
  modal.addEventListener("submit", handleSubmit);
  modal.addEventListener("change", event => { if (event.target.id === "pg-discover-city") { discoverCity = event.target.value; renderTab(); } });
}

function addLauncher() {
  if (document.getElementById("promora-growth-btn")) return;
  const button = document.createElement("button");
  button.id = "promora-growth-btn";
  button.type = "button";
  button.textContent = "My PROMORA";
  button.addEventListener("click", () => openCentre("seller"));
  const existing = document.getElementById("promora-hub-btn");
  if (existing?.parentNode) existing.insertAdjacentElement("afterend", button);
  else {
    const header = document.querySelector("header .max-w-\\[1380px\\]") || document.querySelector("header");
    if (header) header.appendChild(button);
  }
}

function tabs() {
  return `<div class="pg-tabs">
    <button class="pg-tab ${activeTab==="seller"?"active":""}" data-pg-tab="seller">Seller Centre</button>
    <button class="pg-tab ${activeTab==="store"?"active":""}" data-pg-tab="store">My Storefront</button>
    <button class="pg-tab ${activeTab==="discover"?"active":""}" data-pg-tab="discover">Trending</button>
    <button class="pg-tab ${activeTab==="buyers"?"active":""}" data-pg-tab="buyers">Following & Alerts</button>
    <button class="pg-tab ${activeTab==="notifications"?"active":""}" data-pg-tab="notifications">Notifications</button>
    ${adminMode?'<button class="pg-tab '+(activeTab==="admin"?"active":"")+'" data-pg-tab="admin">Reports & Safety</button>':""}
  </div>`;
}

async function openCentre(tab = "seller") {
  ensureModal();
  modal.classList.add("open");
  activeTab = tab;
  const content = document.getElementById("pg-content");
  content.textContent = "Loading your PROMORA account…";
  try {
    const user = await authApi.currentUser();
    if (!user) {
      content.innerHTML = '<div class="pg-card"><b>Sign in to continue</b><p class="pg-muted">Access your seller dashboard, follow shops, save alerts and manage notifications.</p><button class="pg-btn" data-pg-action="signin">Sign in / Register</button></div>';
      return;
    }
    adminMode = await growthApi.isAdmin();
    await renderTab();
  } catch (error) {
    content.innerHTML = '<div class="pg-card"><b>Could not load PROMORA Growth Centre</b><p class="pg-muted">'+esc(error.message)+'</p></div>';
  }
}

async function renderTab() {
  const content = document.getElementById("pg-content");
  if (!content) return;
  content.innerHTML = tabs() + '<div class="pg-card pg-muted">Loading…</div>';
  try {
    let html = "";
    if (activeTab === "seller") html = await sellerPanel();
    else if (activeTab === "store") html = await storePanel();
    else if (activeTab === "discover") html = await discoverPanel();
    else if (activeTab === "buyers") html = await buyersPanel();
    else if (activeTab === "notifications") html = await notificationsPanel();
    else if (activeTab === "admin" && adminMode) html = await adminPanel();
    content.innerHTML = tabs() + html;
  } catch (error) {
    content.innerHTML = tabs() + '<div class="pg-card"><b>Could not load this section</b><p class="pg-muted">'+esc(error.message)+'</p></div>';
  }
}

async function sellerPanel() {
  const d = await growthApi.getSellerDashboard();
  const profile = d.profile || {};
  const listingRows = d.listings.map(x => `<tr><td><b>${esc(x.title)}</b><div class="pg-muted">${esc(x.status)}</div></td><td>${money(x.price_ugx)}</td><td>${Number(x.stock_quantity||0).toLocaleString("en-UG")}</td><td>${Number(x.view_count||0).toLocaleString("en-UG")}</td><td>${x.is_promoted?"Promoted":"Standard"}</td><td><button class="pg-btn secondary" data-pg-action="inventory" data-id="${esc(x.id)}" data-stock="${Number(x.stock_quantity||0)}">Update stock</button></td></tr>`).join("");
  const questions = d.questions.length ? d.questions.map(q => `<div style="padding:9px 0;border-bottom:1px solid #edf1f7"><b>${esc(q.listings?.title||"Your listing")}</b><p class="pg-muted">${esc(q.question)}</p>${q.product_answers?.length?'<span class="pg-muted">Answered</span>':'<span class="pg-muted">Awaiting your reply</span>'}</div>`).join("") : '<p class="pg-muted">No customer questions yet.</p>';
  return `<div class="pg-grid">
    <div class="pg-card"><div class="pg-muted">Total listing views</div><div class="pg-metric">${d.totalViews.toLocaleString("en-UG")}</div></div>
    <div class="pg-card"><div class="pg-muted">Views in last 7 days</div><div class="pg-metric">${d.views7.toLocaleString("en-UG")}</div></div>
    <div class="pg-card"><div class="pg-muted">Views in last 30 days</div><div class="pg-metric">${d.views30.toLocaleString("en-UG")}</div></div>
    <div class="pg-card"><div class="pg-muted">Store followers</div><div class="pg-metric">${d.followers.toLocaleString("en-UG")}</div></div>
  </div>
  <div class="pg-card"><b>Your listings</b><p class="pg-muted">Views are approximate engagement analytics, not product orders or sales.</p>${listingRows?'<table><tr><th>Listing</th><th>Price</th><th>Views</th><th>Promotion</th></tr>'+listingRows+'</table>':'<p class="pg-muted">You have not posted any listings yet.</p>'}</div>
  <div class="pg-card"><b>Customer questions</b>${questions}</div>
  <div class="pg-card"><b>Subscriptions & advertising</b><p class="pg-muted">Your platform charges are only for seller subscriptions and listing promotions. Buyers arrange product purchases directly with sellers.</p><div class="pg-grid"><div><b>${d.subscriptions.length}</b><div class="pg-muted">Subscription records</div></div><div><b>${d.adverts.length}</b><div class="pg-muted">Advertising records</div></div><div><b>${d.payments.length}</b><div class="pg-muted">Platform payment records</div></div></div></div>`;
}

async function storePanel() {
  const user = await authApi.currentUser();
  const d = await growthApi.getSellerDashboard();
  const p = d.profile || {};
  return `<div class="pg-card"><b>Build your public storefront</b><p class="pg-muted">Create a shop identity buyers can recognise. Your active listings appear on your storefront. Only use image links you have permission to publish.</p>
  <form id="pg-store-form"><div class="pg-grid">
    <div><label>Business / shop name</label><input name="business_name" required value="${esc(p.business_name||"")}"></div>
    <div><label>Store URL name</label><input name="store_slug" value="${esc(p.store_slug||"")}" placeholder="your-shop-name"></div>
    <div><label>Location</label><input name="location" value="${esc(p.location||"")}" placeholder="Kampala, Uganda"></div>
    <div><label>Public phone</label><input name="phone" value="${esc(p.phone||"")}" placeholder="+256..."></div>
    <div><label>WhatsApp number</label><input name="whatsapp_number" value="${esc(p.whatsapp_number||"")}" placeholder="+256..."></div>
    <div><label>Website / social profile</label><input name="website_url" value="${esc(p.website_url||"")}" placeholder="https://..."></div>
    <div><label>Logo image URL</label><input name="logo_url" value="${esc(p.logo_url||"")}" placeholder="https://..."></div>
    <div><label>Banner image URL</label><input name="banner_url" value="${esc(p.banner_url||"")}" placeholder="https://..."></div>
  </div><label>About your business</label><textarea name="description" rows="3" maxlength="1200">${esc(p.description||"")}</textarea>
  <button class="pg-btn" type="submit" style="margin-top:12px">Save storefront</button>
  <button class="pg-btn secondary" type="button" data-pg-action="preview-store" data-id="${esc(user.id)}">Preview storefront</button>
  ${p.store_slug?'<button class="pg-btn secondary" type="button" data-pg-action="copy-store-link" data-id="'+esc(p.store_slug)+'">Copy public store link</button>':""}
  </form></div>`;
}

async function discoverPanel() {
  const rows = await growthApi.getTrending(12, discoverCity);
  return `<div class="pg-card"><b>Trending across PROMORA</b><p class="pg-muted">Find popular listings by location. This is discovery only; buyers contact sellers directly.</p><label>Explore location</label><select id="pg-discover-city"><option ${discoverCity==="All Uganda"?"selected":""}>All Uganda</option><option ${discoverCity==="Kampala"?"selected":""}>Kampala</option><option ${discoverCity==="Entebbe"?"selected":""}>Entebbe</option><option ${discoverCity==="Jinja"?"selected":""}>Jinja</option><option ${discoverCity==="Mbarara"?"selected":""}>Mbarara</option><option ${discoverCity==="Gulu"?"selected":""}>Gulu</option></select></div>
  <div class="pg-grid">${rows.map(x=>`<div class="pg-card">${x.imageUrl?'<img src="'+esc(x.imageUrl)+'" alt="" style="width:100%;height:120px;object-fit:cover;border-radius:7px;margin-bottom:8px">':''}<b>${esc(x.title)}</b><div style="font-weight:900;color:#142b52;margin:5px 0">${money(x.price_ugx)}</div><div class="pg-muted">${esc(x.city)} · ${Number(x.view_count||0)} views</div><div class="pg-muted">${esc(x.seller?.business_name||"PROMORA seller")}</div><button class="pg-btn secondary" data-pg-action="open-listing" data-id="${esc(x.id)}" style="margin-top:8px">View listing</button></div>`).join("")||'<div class="pg-card pg-muted">No live listings are available yet.</div>'}</div>`;
}

async function buyersPanel() {
  const [follows, alerts] = await Promise.all([growthApi.myFollows(), growthApi.myPriceAlerts()]);
  return `<div class="pg-card"><b>Shops you follow</b>${follows.length?follows.map(x=>`<div class="pg-product"><div style="flex:1"><b>${esc(x.business_name)}</b><div class="pg-muted">${esc(x.location||"Uganda")} ${x.verification_status==="verified"?"· Verified seller":""}</div></div><button class="pg-btn secondary" data-pg-action="unfollow" data-id="${esc(x.user_id)}">Unfollow</button></div>`).join(""):'<p class="pg-muted">You are not following any shops yet. Open a listing and visit its seller storefront to follow.</p>'}</div>
  <div class="pg-card"><b>Your price alerts</b>${alerts.length?'<table><tr><th>Listing</th><th>Target</th><th>Current</th><th>Status</th><th></th></tr>'+alerts.map(a=>`<tr><td>${esc(a.listings?.title||"Listing")}</td><td>${money(a.target_price_ugx)}</td><td>${money(a.listings?.price_ugx)}</td><td>${a.is_active?"Active":"Paused"}</td><td>${a.is_active?'<button class="pg-btn secondary" data-pg-action="disable-alert" data-id="'+a.id+'">Pause</button>':""}</td></tr>`).join("")+'</table>':'<p class="pg-muted">No price alerts yet. Set one from a product listing page.</p>'}</div>`;
}

async function notificationsPanel() {
  const rows = await growthApi.notifications();
  return `<div class="pg-card"><b>Your notifications</b><p class="pg-muted">Updates include seller replies, new followers and watched-price drops.</p>${rows.length?rows.map(n=>`<div class="pg-product" style="${n.read_at?"opacity:.65":""}"><div style="flex:1"><b>${esc(n.title)}</b><div class="pg-muted">${esc(n.body)}</div><div class="pg-muted">${new Date(n.created_at).toLocaleString()}</div></div>${n.read_at?"":'<button class="pg-btn secondary" data-pg-action="read-notification" data-id="'+n.id+'">Mark read</button>'}</div>`).join(""):'<p class="pg-muted">You have no notifications yet.</p>'}</div>`;
}

async function adminPanel() {
  const rows = await growthApi.adminReports();
  return `<div class="pg-card"><b>Listing safety reports</b><p class="pg-muted">Review buyer reports and take action on listings. Seller contact and product transactions remain outside PROMORA.</p>${rows.length?'<table><tr><th>Listing / reason</th><th>Details</th><th>Status</th><th>Actions</th></tr>'+rows.map(r=>`<tr><td><b>${esc(r.listings?.title||"Listing")}</b><div class="pg-muted">${esc(r.reason)}</div></td><td>${esc(r.details||"—")}</td><td>${esc(r.status)}</td><td><button class="pg-btn secondary" data-pg-action="report-reviewed" data-id="${r.id}">Review</button> <button class="pg-btn" data-pg-action="report-resolved" data-id="${r.id}">Resolve</button> <button class="pg-btn danger" data-pg-action="report-dismissed" data-id="${r.id}">Dismiss</button> ${r.listings?.status==="active"?'<button class="pg-btn danger" data-pg-action="suspend-listing" data-id="'+r.listing_id+'">Suspend listing</button>':""}</td></tr>`).join("")+'</table>':'<p class="pg-muted">No listing reports have been submitted.</p>'}</div>`;
}

async function openStorefront(userId) {
  ensureModal(); modal.classList.add("open");
  const content = document.getElementById("pg-content");
  content.textContent = "Loading storefront…";
  try {
    const [store, user] = await Promise.all([growthApi.getStorefront(userId), authApi.currentUser()]);
    const followed = user ? (await growthApi.myFollows()).some(x=>x.user_id===userId) : false;
    const p = store.profile;
    content.innerHTML = `<div class="pg-card" style="padding:0;overflow:hidden">
      ${p.banner_url?'<img src="'+esc(p.banner_url)+'" alt="" style="width:100%;height:150px;object-fit:cover">':'<div style="height:90px;background:linear-gradient(110deg,#0d1b34,#142b52,#f97316)"></div>'}
      <div style="padding:16px;display:flex;gap:12px;align-items:center">${p.logo_url?'<img src="'+esc(p.logo_url)+'" alt="" style="width:64px;height:64px;object-fit:cover;border-radius:12px">':'<div style="width:64px;height:64px;border-radius:12px;background:#e5eaf2;display:grid;place-items:center;font-weight:900;color:#142b52">P</div>'}
      <div style="flex:1"><h2 style="font-size:18px;font-weight:900;color:#142b52">${esc(p.business_name)}</h2><div class="pg-muted">${esc(p.location||"Uganda")} · ${p.verification_status==="verified"?"Verified seller":"Seller"}</div><div class="pg-muted">${store.followers} followers · ${store.reviewCount} reviews ${store.averageRating?"· "+store.averageRating.toFixed(1)+"/5":""}</div></div>
      ${user&&user.id!==userId?'<button class="pg-btn" data-pg-action="'+(followed?"unfollow":"follow")+'" data-id="'+esc(userId)+'">'+(followed?"Following":"Follow shop")+'</button>':""}</div>
      <p style="padding:0 16px 16px" class="pg-muted">${esc(p.description||"Welcome to our PROMORA storefront.")}</p></div>
      <div class="pg-card"><b>Available listings</b></div><div class="pg-grid">${store.listings.map(x=>`<div class="pg-card">${x.imageUrl?'<img src="'+esc(x.imageUrl)+'" alt="" style="width:100%;height:130px;object-fit:cover;border-radius:7px;margin-bottom:8px">':""}<b>${esc(x.title)}</b><div style="font-weight:900;color:#142b52;margin:5px 0">${money(x.price_ugx)}</div><div class="pg-muted">${esc([x.area,x.city].filter(Boolean).join(", "))} · ${Number(x.stock_quantity||0)>0?"Available":"Availability to confirm"}</div>${x.video_url?'<a target="_blank" rel="noopener" href="'+esc(x.video_url)+'" class="pg-muted">Watch product video</a>':""}<p class="pg-muted">${esc(x.description||"")}</p><button class="pg-btn secondary" data-pg-action="contact-store-seller" data-id="${esc(userId)}" data-title="${esc(x.title)}">Contact seller</button></div>`).join("")||'<div class="pg-card pg-muted">No active listings yet.</div>'}</div>`;
  } catch (error) { content.innerHTML = '<div class="pg-card"><b>Storefront unavailable</b><p class="pg-muted">'+esc(error.message)+'</p></div>'; }
}

async function handleAction(button) {
  const action = button.dataset.pgAction, id = button.dataset.id;
  button.disabled = true;
  try {
    if (action === "signin") { modal.classList.remove("open"); window.openAuthModal?.(); return; }
    if (action === "preview-store") { await openStorefront(id); return; }
    if (action === "copy-store-link") {
      const url = window.location.origin + "/?store=" + encodeURIComponent(id);
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(url); alert("Storefront link copied."); }
      else prompt("Copy your public storefront link:", url);
      return;
    }
    if (action === "follow") { await growthApi.followSeller(id); await openStorefront(id); return; }
    if (action === "unfollow") { await growthApi.unfollowSeller(id); await renderTab(); return; }
    if (action === "disable-alert") { await growthApi.disablePriceAlert(id); await renderTab(); return; }
    if (action === "inventory") { const next = prompt("Enter the new stock quantity (0 means out of stock):", button.dataset.stock || "0"); if (next === null) return; await growthApi.updateInventory(id, next); await renderTab(); return; }
    if (action === "read-notification") { await growthApi.markNotificationRead(id); await renderTab(); return; }
    if (action.startsWith("report-")) { const status=action.replace("report-",""); await growthApi.updateReport(id,status); await renderTab(); return; }
    if (action === "suspend-listing") { await growthApi.moderateListing(id,"suspended"); await renderTab(); return; }
    if (action === "open-listing") { modal.classList.remove("open"); window.openProductDetailModal?.(id); return; }
    if (action === "contact-store-seller") {
      const phone = button.dataset.phone || "";
      const store = await growthApi.getStorefront(id);
      const number = String(store.profile.whatsapp_number || store.profile.phone || "").replace(/[^0-9]/g,"");
      const digits = number.startsWith("0") ? "256"+number.slice(1) : number.replace(/^\+/,"");
      if (digits) window.open("https://wa.me/"+digits+"?text="+encodeURIComponent("Hello, I found your advert "+button.dataset.title+" on PROMORA."),"_blank","noopener");
      else alert("This seller has not published a phone or WhatsApp number.");
      return;
    }
  } catch (error) { alert(error.message || "Could not complete this action."); }
  finally { button.disabled = false; }
}

async function handleSubmit(event) {
  if (event.target.id !== "pg-store-form") return;
  event.preventDefault();
  const form = event.target, data = Object.fromEntries(new FormData(form).entries());
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true; button.textContent = "Saving…";
  try { await growthApi.saveStorefront(data); alert("Your storefront has been saved."); await renderTab(); }
  catch (error) { alert(error.message || "Could not save storefront."); }
  finally { button.disabled = false; button.textContent = "Save storefront"; }
}

window.PROMORA_OPEN_STOREFRONT = openStorefront;
window.PROMORA_OPEN_STOREFRONT_BY_SLUG = async slug => {
  try { await openStorefront(await growthApi.sellerIdForSlug(slug)); }
  catch (error) { alert(error.message || "Storefront link is unavailable."); }
};
window.PROMORA_RECORD_VIEW = async listingId => { try { await growthApi.recordView(listingId); } catch (error) { console.warn("Listing view could not be recorded:", error); } };
window.PROMORA_REPORT_LISTING = async listingId => {
  const reason = prompt("Why are you reporting this listing? (Scam, misleading information, prohibited item, other)");
  if (!reason) return;
  const details = prompt("Add details (optional):") || "";
  try { await growthApi.reportListing(listingId, reason, details); alert("Thank you. Your report has been sent for review."); }
  catch (error) { alert(error.message || "Could not submit report."); }
};
window.openPromoraGrowthCentre = openCentre;
document.addEventListener("DOMContentLoaded", addLauncher);
if (document.readyState !== "loading") addLauncher();
const openSharedStore = () => {
  const slug = new URLSearchParams(window.location.search).get("store");
  if (slug) window.PROMORA_OPEN_STOREFRONT_BY_SLUG?.(slug);
};
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", openSharedStore);
else openSharedStore();
