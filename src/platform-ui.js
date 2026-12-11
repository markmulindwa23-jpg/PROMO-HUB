import { platformApi } from "./platform-api.js";
import { authApi } from "./marketplace-api.js";

const money = n => "UGX " + Number(n || 0).toLocaleString("en-UG");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
let root;

function toast(message) {
  if (typeof window.showToast === "function") window.showToast(message);
  else window.alert(message);
}
function shell() {
  if (root) return;
  const style = document.createElement("style");
  style.textContent = `
  #promora-hub-btn{border:1px solid #f97316;background:#fff7ed;color:#142b52;border-radius:9px;padding:9px 12px;font-size:12px;font-weight:800;cursor:pointer}
  #promora-hub{position:fixed;inset:0;background:#0b1730aa;z-index:150;display:none;align-items:flex-start;justify-content:center;padding:4vh 12px;overflow:auto}
  #promora-hub.open{display:flex}#promora-hub .ph-wrap{width:min(980px,100%);background:#f4f6fa;border-radius:16px;overflow:hidden;box-shadow:0 24px 70px #0004}
  #promora-hub .ph-head{background:#142b52;color:white;padding:18px 22px;display:flex;align-items:center;justify-content:space-between}
  #promora-hub .ph-body{padding:20px;max-height:78vh;overflow:auto;color:#17233b}
  #promora-hub .ph-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px}
  #promora-hub button.ph-tab,#promora-hub button.ph-btn{border:0;border-radius:8px;padding:9px 13px;font-size:12px;font-weight:800;cursor:pointer}
  #promora-hub .ph-tab{background:#e5eaf2;color:#142b52}#promora-hub .ph-tab.active{background:#142b52;color:white}
  #promora-hub .ph-btn{background:#f97316;color:#17233b}#promora-hub .ph-btn.secondary{background:#e5eaf2;color:#142b52}
  #promora-hub .ph-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
  #promora-hub .ph-card{background:white;border:1px solid #e1e7f0;border-radius:12px;padding:15px;margin-bottom:12px}
  #promora-hub .ph-muted{font-size:12px;color:#64748b;line-height:1.55}
  #promora-hub input,#promora-hub select,#promora-hub textarea{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:9px;font-size:13px;background:white}
  #promora-hub label{display:block;font-size:11px;font-weight:800;margin:8px 0 5px}
  #promora-hub table{width:100%;border-collapse:collapse;font-size:12px;background:white}
  #promora-hub td,#promora-hub th{padding:9px;border-bottom:1px solid #e5eaf2;text-align:left;vertical-align:top}
  #promora-hub th{background:#edf1f7}
  @media(max-width:620px){#promora-hub{padding:0}#promora-hub .ph-wrap{border-radius:0;min-height:100vh}#promora-hub .ph-body{max-height:none}}
  `;
  document.head.appendChild(style);
  root = document.createElement("div");
  root.id = "promora-hub";
  root.innerHTML = `<div class="ph-wrap"><div class="ph-head"><div><b style="font-size:16px">PROMORA Business Centre</b><div style="font-size:11px;opacity:.8">Subscriptions · Advertising · Account management</div></div><button id="ph-close" style="background:transparent;color:white;font-size:24px;border:0;cursor:pointer" aria-label="Close">×</button></div><div class="ph-body" id="ph-content">Loading…</div></div>`;
  document.body.appendChild(root);
  root.addEventListener("click", e => { if (e.target === root || e.target.id === "ph-close") root.classList.remove("open"); });
  root.addEventListener("click", handleClick);
}
function addLauncher() {
  if (document.getElementById("promora-hub-btn")) return;
  const btn = document.createElement("button");
  btn.id = "promora-hub-btn"; btn.type = "button"; btn.textContent = "Business Centre";
  btn.addEventListener("click", openHub);
  const header = document.querySelector("header");
  const target = header?.querySelector(".max-w-\\[1380px\\]") || header;
  if (target) target.appendChild(btn); else document.body.appendChild(btn);
}
async function openHub() {
  shell(); root.classList.add("open");
  const content = document.getElementById("ph-content");
  content.textContent = "Loading your PROMORA account…";
  try {
    const user = await authApi.currentUser();
    if (!user) { content.innerHTML = '<div class="ph-card"><h3>Sign in required</h3><p class="ph-muted">Sign in to manage adverts, subscriptions and advertising packages.</p><button class="ph-btn" data-action="signin">Sign in / Register</button></div>'; return; }
    const admin = await platformApi.isAdmin();
    const [plans, subscriptions, payments, myListings, questions] = await Promise.all([platformApi.plans(),platformApi.mySubscriptions(),platformApi.myPayments(),platformApi.myListings(),platformApi.sellerQuestions()]);
    content.innerHTML = `
      <div class="ph-tabs"><button class="ph-tab active" data-tab="seller">Seller account</button><button class="ph-tab" data-tab="ads">Advertise a listing</button><button class="ph-tab" data-tab="payments">My payments</button>${admin?'<button class="ph-tab" data-tab="admin">Admin controls</button>':''}</div>
      <section data-panel="seller"><div class="ph-card"><h3 style="margin:0 0 6px">Seller subscriptions</h3><p class="ph-muted">Choose a platform plan. Checkout opens securely on Flutterwave. Your plan activates only after PROMORA verifies the successful UGX payment. Product purchases are never processed here.</p></div>
      <div class="ph-grid">${plans.length?plans.map(p=>`<div class="ph-card"><b>${esc(p.name)}</b><h2 style="color:#142b52;margin:8px 0">${money(p.price_ugx)}</h2><p class="ph-muted">${esc(p.description||"Seller subscription")} · ${p.duration_days} days ${p.listing_limit? " · "+p.listing_limit+" listings":" "}</p><button class="ph-btn" data-action="subscribe" data-id="${esc(p.id)}">Continue to payment</button></div>`).join(""):'<div class="ph-card"><b>Subscription plans are being configured.</b><p class="ph-muted">PROMORA will display plan prices here once the administrator adds them.</p></div>'}</div>
      <div class="ph-card"><b>My adverts</b>${myListings.length?'<table><tr><th>Advert</th><th>Price</th><th>Status</th><th>Promotion</th></tr>'+myListings.map(x=>`<tr><td>${esc(x.title)}<div class="ph-muted">${esc(x.city)}</div></td><td>${money(x.price_ugx)}</td><td>${esc(x.status)}</td><td>${x.is_promoted?'Promoted':'Standard'}</td></tr>`).join('')+'</table>':'<p class="ph-muted">You have not submitted any adverts yet.</p>'}</div><div class="ph-card"><b>Customer questions</b>${questions.length ? questions.map(q => '<div style="border-top:1px solid #e5eaf2;padding:10px 0"><b>'+esc(q.listings?.title||"Your advert")+'</b><p class="ph-muted">'+esc(q.question)+'</p>'+(q.product_answers?.length?'<p><b>Your answer:</b> '+esc(q.product_answers[0].answer)+'</p>':'<button class="ph-btn" data-action="answer-question" data-id="'+q.id+'">Reply to question</button>')+'</div>').join('') : '<p class="ph-muted">No customer questions yet.</p>'}</div><div class="ph-card"><b>My subscriptions</b>${subscriptions.length?'<table><tr><th>Plan</th><th>Status</th><th>Expiry</th></tr>'+subscriptions.map(x=>`<tr><td>${esc(x.seller_subscription_plans?.name||x.plan_id)}</td><td>${esc(x.status)}</td><td>${x.expires_at?new Date(x.expires_at).toLocaleDateString():"—"}</td></tr>`).join("")+'</table>':'<p class="ph-muted">No subscription requests yet.</p>'}</div></section>
      <section data-panel="ads" hidden><div class="ph-card"><h3 style="margin:0 0 6px">Promote your advert</h3><p class="ph-muted">Only your approved, active listings can be promoted. Promotion payments go to PROMORA, not to sellers for products.</p><label>Choose your listing</label><select id="ph-listing"><option value="">Loading your listings…</option></select><label>Advertising package</label><select id="ph-package"><option value="starter-24h">Starter Promotion — UGX 5,000 / 24 hours</option><option value="weekly-7d">Weekly Promotion — UGX 20,000 / 7 days</option><option value="monthly-30d">Monthly Promotion — UGX 50,000 / 30 days</option></select><button class="ph-btn" data-action="advertise" style="margin-top:12px">Pay with Flutterwave</button></div></section>
      <section data-panel="payments" hidden><div class="ph-card"><b>Platform payment history</b><p class="ph-muted">These records cover subscriptions and advertising packages only.</p>${payments.length?'<table><tr><th>Purpose</th><th>Amount</th><th>Status</th><th>Date</th></tr>'+payments.map(x=>`<tr><td>${esc(x.purpose)}</td><td>${money(x.amount_ugx)}</td><td>${esc(x.status)}</td><td>${new Date(x.created_at).toLocaleDateString()}</td></tr>`).join("")+'</table>':'<p class="ph-muted">No platform payment records yet.</p>'}</div></section>
      ${admin?'<section data-panel="admin" hidden><div class="ph-card"><b>Administrator controls</b><p class="ph-muted">Manage listing moderation, seller verification, subscription plans and payment verification.</p><button class="ph-btn" data-action="admin-load">Load admin controls</button></div><div id="ph-admin-results"></div><div class="ph-card"><h3>Add / update subscription plan</h3><div class="ph-grid"><div><label>Plan ID</label><input id="ph-plan-id" placeholder="starter"></div><div><label>Plan name</label><input id="ph-plan-name" placeholder="Starter"></div><div><label>Price (UGX)</label><input id="ph-plan-price" type="number" min="1"></div><div><label>Duration (days)</label><input id="ph-plan-days" type="number" min="1"></div><div><label>Listing limit (optional)</label><input id="ph-plan-limit" type="number" min="1"></div><div><label>Description</label><input id="ph-plan-desc"></div></div><button class="ph-btn" data-action="save-plan" style="margin-top:12px">Save plan</button></div></section>':''}
      <p class="ph-muted" style="margin-top:14px">Payments shown here are for PROMORA subscriptions and advertising only. Buyers contact sellers directly to arrange product purchases.</p>`;
    loadListings();
  } catch (e) { content.innerHTML = '<div class="ph-card"><b>Could not load Business Centre</b><p class="ph-muted">'+esc(e.message)+'</p></div>'; }
}
async function loadListings(){
  try {
    const { requireSupabase } = await import("./supabase.js");
    const { data:userData } = await requireSupabase().auth.getUser();
    const { data,error } = await requireSupabase().from("listings").select("id,title").eq("seller_id",userData.user.id).eq("status","active").order("created_at",{ascending:false});
    if(error) throw error;
    const select=document.getElementById("ph-listing");
    if(select) select.innerHTML=data?.length?data.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.title)+'</option>').join(""):'<option value="">No approved listings yet</option>';
  } catch(e){const s=document.getElementById("ph-listing");if(s)s.innerHTML='<option value="">'+esc(e.message)+'</option>';}
}
async function loadAdmin(){
  const target=document.getElementById("ph-admin-results"); if(!target)return;
  target.textContent="Loading admin records…";
  try{
    const data=await platformApi.adminData();
    target.innerHTML=`
    <div class="ph-card"><b>Pending / recent listings</b><table><tr><th>Listing</th><th>Status</th><th>Actions</th></tr>${data.listings.map(x=>`<tr><td>${esc(x.title)}<div class="ph-muted">${money(x.price_ugx)} · ${esc(x.city)}</div></td><td>${esc(x.status)}</td><td><button class="ph-btn" data-action="moderate" data-id="${x.id}" data-status="active">Approve</button> <button class="ph-btn secondary" data-action="moderate" data-id="${x.id}" data-status="rejected">Reject</button></td></tr>`).join("")}</table></div>
    <div class="ph-card"><b>Seller verification</b><table><tr><th>Seller</th><th>Status</th><th>Action</th></tr>${data.sellers.map(x=>`<tr><td>${esc(x.business_name)}<div class="ph-muted">${esc(x.location)}</div></td><td>${esc(x.verification_status)}</td><td><button class="ph-btn" data-action="verify-seller" data-id="${x.user_id}" data-status="verified">Verify</button> <button class="ph-btn secondary" data-action="verify-seller" data-id="${x.user_id}" data-status="rejected">Reject</button></td></tr>`).join("")}</table></div>
    <div class="ph-card"><b>Pending platform payments</b><table><tr><th>Purpose</th><th>Amount</th><th>Action</th></tr>${data.payments.filter(x=>x.status==="pending").map(x=>`<tr><td>${esc(x.purpose)}<div class="ph-muted">${x.id}</div></td><td>${money(x.amount_ugx)}</td><td>${x.provider==="flutterwave"?"Awaiting secure verification":'<button class="ph-btn" data-action="verify-payment" data-id="'+x.id+'">Mark verified</button>'}</td></tr>`).join("")||'<tr><td colspan="3">No pending platform payments.</td></tr>'}</table></div>`;
  }catch(e){target.innerHTML='<div class="ph-card">'+esc(e.message)+'</div>';}
}
async function handleClick(e){
 const tab=e.target.closest("[data-tab]");
 if(tab){root.querySelectorAll(".ph-tab").forEach(x=>x.classList.toggle("active",x===tab));root.querySelectorAll("[data-panel]").forEach(x=>x.hidden=x.dataset.panel!==tab.dataset.tab);return;}
 const btn=e.target.closest("[data-action]");if(!btn)return;
 const action=btn.dataset.action;btn.disabled=true;
 try{
  if(action==="signin"){root.classList.remove("open");window.openAuthModal?.();return;}
  if(action==="subscribe"){const r=await platformApi.requestSubscription(btn.dataset.id);window.location.assign(r.checkoutUrl);return;}
  if(action==="advertise"){const id=document.getElementById("ph-listing").value, pack=document.getElementById("ph-package").value;if(!id)throw new Error("Choose an approved listing first.");const r=await platformApi.requestAdvertising(id,pack);window.location.assign(r.checkoutUrl);return;}
  if(action==="answer-question"){const answer=window.prompt("Write your answer to this customer:");if(answer&&answer.trim().length>=2){await platformApi.answerQuestion(btn.dataset.id,answer.trim());toast("Your answer was sent.");await openHub();}return;}
  if(action==="admin-load"){await loadAdmin();return;}
  if(action==="moderate"){await platformApi.moderateListing(btn.dataset.id,btn.dataset.status);toast("Listing status updated.");await loadAdmin();}
  if(action==="verify-seller"){await platformApi.verifySeller(btn.dataset.id,btn.dataset.status);toast("Seller verification updated.");await loadAdmin();}
  if(action==="verify-payment"){const ref=window.prompt("Enter the external payment reference (optional):")||"";await platformApi.verifyPayment(btn.dataset.id,ref);toast("Platform payment verified and service activated.");await loadAdmin();}
  if(action==="save-plan"){if(!document.getElementById("ph-plan-id").value.trim()||!document.getElementById("ph-plan-name").value.trim()||Number(document.getElementById("ph-plan-price").value)<=0||Number(document.getElementById("ph-plan-days").value)<=0)throw new Error("Enter a plan ID, name, positive UGX price and duration.");await platformApi.savePlan({id:document.getElementById("ph-plan-id").value.trim(),name:document.getElementById("ph-plan-name").value.trim(),price_ugx:document.getElementById("ph-plan-price").value,duration_days:document.getElementById("ph-plan-days").value,listing_limit:document.getElementById("ph-plan-limit").value,description:document.getElementById("ph-plan-desc").value});toast("Subscription plan saved.");}
 }catch(err){toast(err.message||"Action could not be completed.");}
 finally{btn.disabled=false;}
}

async function handleFlutterwaveReturn(){
 const params=new URLSearchParams(window.location.search);
 if(params.get("payment")!=="flutterwave")return;
 const status=params.get("status")||"";
 const txRef=params.get("tx_ref")||"";
 const transactionId=params.get("transaction_id")||"";
 params.delete("payment");params.delete("status");params.delete("tx_ref");params.delete("transaction_id");
 const clean=window.location.pathname+(params.toString()?"?"+params.toString():"")+window.location.hash;
 window.history.replaceState({},document.title,clean);
 if(status!=="successful"||!txRef||!transactionId){toast("Flutterwave checkout was not completed. No PROMORA service has been activated.");return;}
 try{
  const result=await platformApi.verifyFlutterwave(txRef,transactionId);
  toast(result.alreadyProcessed?"Payment already confirmed.":"Payment confirmed. Your PROMORA service is now active.");
  await openHub();
 }catch(error){toast(error.message||"Payment confirmation is pending. Please refresh Business Centre shortly.");}
}
window.openPromoraBusinessCentre = openHub;
document.addEventListener("DOMContentLoaded",addLauncher);
if(document.readyState!=="loading")addLauncher();
