(function(){
'use strict';
var KEY='promohub_feature_tools_v1', active='compare';
function read(){try{return JSON.parse(localStorage.getItem(KEY))||{watched:[],compare:[],drafts:[]}}catch(e){return {watched:[],compare:[],drafts:[]}}}
var state=read();
function save(){localStorage.setItem(KEY,JSON.stringify(state))}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function cash(n){return 'UGX '+Number(n||0).toLocaleString('en-UG')}
function items(){return typeof window.PROMOHUB_FEATURES_CONTEXT==='function'?window.PROMOHUB_FEATURES_CONTEXT().filter(function(p){return p.status!=='Suspended'}):[]}
var cities=['Kampala','Entebbe','Jinja','Mbarara','Gulu','Wandegeya','Nakasero'], rates={Kampala:3500,Entebbe:12000,Jinja:18000,Mbarara:28000,Gulu:35000,Wandegeya:4500,Nakasero:5000};
var css='#ph-tools{max-width:1380px;margin:14px auto 0;padding:0 16px;width:100%}#ph-tools .nav{display:flex;gap:8px;overflow:auto;padding:8px;background:white;border:1px solid #e2e8f0;border-radius:10px}#ph-tools button{cursor:pointer}#ph-tools .tab{white-space:nowrap;border:1px solid #dbe2ec;background:white;color:#24324a;border-radius:7px;padding:10px 14px;font-size:12px;font-weight:800}#ph-tools .tab.active{background:#143278;color:white}#ph-panel{display:none;position:fixed;inset:0;background:#0f172a99;z-index:110;align-items:flex-start;justify-content:center;padding:5vh 14px;overflow:auto}#ph-panel.open{display:flex}#ph-panel .modal{width:min(960px,100%);max-height:90vh;overflow:auto;background:#f8fafc;border-radius:14px}#ph-panel .head{position:sticky;top:0;background:#10265C;color:white;padding:16px 20px;display:flex;justify-content:space-between;z-index:2}#ph-panel .content{padding:18px}#ph-panel .card{background:white;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-bottom:12px}#ph-panel .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px}#ph-panel label{display:block;font-size:11px;font-weight:800;color:#475569;margin:9px 0 5px}#ph-panel input,#ph-panel select,#ph-panel textarea{width:100%;padding:10px;border:1px solid #cbd5e1;border-radius:7px;background:white;font-size:12px}#ph-panel .btn{background:#F59E0B;color:#111827;border:0;border-radius:7px;padding:10px 14px;font-size:12px;font-weight:900}#ph-panel .muted{font-size:11px;color:#64748b;line-height:1.6}#ph-panel table{width:100%;border-collapse:collapse;font-size:12px;background:white}#ph-panel th,#ph-panel td{padding:9px;border-bottom:1px solid #e2e8f0;text-align:left}#ph-panel th{background:#f1f5f9}@media(max-width:600px){#ph-panel{padding:0}#ph-panel .modal{max-height:100vh;border-radius:0}';
function setup(){
 if(document.getElementById('ph-tools'))return;
 var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 var nav=document.createElement('section');nav.id='ph-tools';nav.innerHTML='<div class="nav"><button class="tab" data-business-centre="true">Business Centre</button><button class="tab" data-tab="compare">Compare Products</button><button class="tab" data-tab="watch">Price Watch</button><button class="tab" data-tab="delivery">Delivery Estimator</button></div>';
 var h=document.querySelector('header');if(h)h.insertAdjacentElement('afterend',nav);else document.body.prepend(nav);
 var panel=document.createElement('div');panel.id='ph-panel';panel.innerHTML='<div class="modal"><div class="head"><div><b id="ph-title">Marketplace tools</b><div style="font-size:10px;opacity:.7">PROMORA · Comparison and planning tools</div></div><button id="ph-close" style="border:0;background:none;color:white;font-size:25px">×</button></div><div class="content" id="ph-content"></div></div>';document.body.appendChild(panel);
 nav.onclick=function(e){var c=e.target.closest('[data-business-centre]');if(c){window.openPromoraBusinessCentre?.();return}var b=e.target.closest('[data-tab]');if(b)open(b.dataset.tab)};
 panel.onclick=function(e){if(e.target===panel||e.target.id==='ph-close'){panel.classList.remove('open');return}var a=e.target.closest('[data-action]');if(a)action(a.dataset.action,a.dataset.id)};
 panel.onchange=function(e){if(e.target.hasAttribute('data-compare')){var id=e.target.value;state.compare=e.target.checked?Array.from(new Set(state.compare.concat([id]))).slice(0,3):state.compare.filter(function(x){return x!==id});save();render()}};
 panel.onsubmit=function(e){e.preventDefault();submit(e.target)};
 document.addEventListener('keydown',function(e){if(e.key==='Escape')panel.classList.remove('open')});
}
function open(tab){active=tab;state=read();document.getElementById('ph-panel').classList.add('open');document.querySelectorAll('#ph-tools .tab').forEach(function(b){b.classList.toggle('active',b.dataset.tab===tab)});render();if(tab==='watch')loadWatched()}
function frame(title,html){document.getElementById('ph-title').textContent=title;document.getElementById('ph-content').innerHTML=html}
function options(){return items().map(function(p){return '<option value="'+esc(p.id)+'">'+esc(p.title)+' — '+cash(p.priceUGX)+'</option>'}).join('')}
async function loadWatched(){
 try{
  if(!window.PROMORA_GET_PRICE_ALERTS)return;
  var alerts=await window.PROMORA_GET_PRICE_ALERTS();
  state.watched=(alerts||[]).map(function(a){return {id:a.listing_id,alertId:a.id,title:a.listings&&a.listings.title||'Listing',price:Number(a.target_price_ugx),active:a.is_active}});
  save();if(active==='watch')render();
 }catch(err){console.warn('PROMORA price alerts could not be loaded:',err)}
}
function render(){
 var ps=items(),html='';
 if(active==='seller'){
 html='<div class="grid"><div class="card"><div class="muted">Your listing drafts</div><h2>'+state.drafts.length+'</h2></div><div class="card"><div class="muted">Promotion packages</div><b>UGX 5,000 / 24 hours</b><br><b>UGX 20,000 / 7 days</b><br><b>UGX 50,000 / 30 days</b></div><div class="card"><b>Local preview only</b><p class="muted">Seller accounts, payments and public publishing are not connected yet.</p></div></div><div class="card"><h3>Create a listing draft</h3><form id="ph-seller"><div class="grid"><div><label>Product name</label><input name="title" required maxlength="90"></div><div><label>Price (UGX)</label><input name="price" type="number" min="500" required></div><div><label>Category</label><select name="category"><option>Electronics</option><option>Fashion</option><option>Home & Living</option><option>Vehicles</option><option>Property</option><option>Services</option><option>Other</option></select></div><div><label>Location</label><select name="location">'+cities.map(function(c){return '<option>'+c+'</option>'}).join('')+'</select></div></div><label>Description</label><textarea name="description" rows="3" maxlength="500"></textarea><p><button class="btn">Save listing draft</button></p></form></div><div class="card"><h3>Your drafts</h3>';
 html+=state.drafts.length?'<table><tr><th>Listing</th><th>Price</th><th>Location</th><th></th></tr>'+state.drafts.map(function(d){return '<tr><td>'+esc(d.title)+'</td><td>'+cash(d.price)+'</td><td>'+esc(d.location)+'</td><td><button class="btn" data-action="delete" data-id="'+d.id+'">Delete</button></td></tr>'}).join('')+'</table>':'<p class="muted">No drafts saved yet.</p>';html+='</div>';frame('Seller Dashboard',html);
 }else if(active==='compare'){
 html='<div class="card"><h3>Choose up to three products</h3><p class="muted">Compare prices, sellers, locations and ratings from the current catalogue.</p><div class="grid">'+ps.map(function(p){return '<label class="card"><input data-compare type="checkbox" value="'+esc(p.id)+'" '+(state.compare.includes(p.id)?'checked':'')+' style="width:auto"> '+esc(p.title)+'<br><span class="muted">'+cash(p.priceUGX)+'</span></label>'}).join('')+'</div></div><div class="card"><h3>Comparison</h3>';
 var chosen=state.compare.map(function(id){return ps.find(function(p){return p.id===id})}).filter(Boolean);
 if(chosen.length){html+='<table><tr><th>Detail</th>'+chosen.map(function(p){return '<th>'+esc(p.title)+'</th>'}).join('')+'</tr>';[['Price',function(p){return cash(p.priceUGX)}],['Seller',function(p){return esc(p.sellerName)}],['Location',function(p){return esc(p.location)}],['Category',function(p){return esc(p.category)}],['Seller verification',function(p){return p.sellerVerified?'Verified':'Not verified'}],['Rating',function(p){return p.rating?p.rating+'/5':'Not rated'}]].forEach(function(row){html+='<tr><th>'+row[0]+'</th>'+chosen.map(function(p){return '<td>'+row[1](p)+'</td>'}).join('')+'</tr>'});html+='</table>'}else html+='<p class="muted">Select products to compare.</p>';html+='</div>';frame('Compare Products',html);
 }else if(active==='watch'){
 html='<div class="card"><h3>Track a product price</h3><p class="muted">Set a target price and save the alert to your signed-in PROMORA account. Automated notifications will be enabled after the notification service is configured.</p><form id="ph-watch"><label>Product</label><select name="id" required>'+options()+'</select><label>Notify me at or below (UGX)</label><input name="targetPrice" type="number" min="0" step="500" required placeholder="Target price"><p><button class="btn">Save Price Alert</button></p></form></div><div class="card"><h3>Watched products</h3>';
 html+=state.watched.length?'<table><tr><th>Product</th><th>Saved price</th><th>Current</th><th>Change</th><th></th></tr>'+state.watched.map(function(w){var p=ps.find(function(x){return x.id===w.id});return '<tr><td>'+esc(p?p.title:w.title)+'</td><td>'+cash(w.price)+'</td><td>'+(p?cash(p.priceUGX):'Unavailable')+'</td><td>'+(p&&p.priceUGX<w.price?'<b style="color:green">Down '+cash(w.price-p.priceUGX)+'</b>':p&&p.priceUGX>w.price?'<b style="color:#b45309">Up '+cash(p.priceUGX-w.price)+'</b>':'No change')+'</td><td><button class="btn" data-action="unwatch" data-id="'+w.id+'">Remove</button></td></tr>'}).join('')+'</table>':'<p class="muted">No products tracked yet.</p>';html+='</div>';frame('Price Watch',html);
 }else{
 html='<div class="grid"><div class="card"><h3>Estimate delivery in Uganda</h3><p class="muted">Indicative planning estimate only. Actual charges depend on seller, courier, parcel size and route.</p><form id="ph-delivery"><label>Pickup location</label><select name="from">'+cities.map(function(c){return '<option>'+c+'</option>'}).join('')+'</select><label>Destination</label><select name="to">'+cities.map(function(c){return '<option '+(c==='Entebbe'?'selected':'')+'>'+c+'</option>'}).join('')+'</select><label>Parcel size</label><select name="size"><option value="1">Small parcel</option><option value="1.5">Medium parcel</option><option value="2.2">Large / bulky</option></select><label>Speed</label><select name="speed"><option value="1">Standard</option><option value="1.35">Express (where available)</option></select><p><button class="btn">Estimate delivery</button></p></form></div><div class="card" id="ph-result"><p class="muted">Your estimate will appear here.</p></div></div>';frame('Delivery Estimator',html);
 }
}
async function submit(form){
 var d=new FormData(form);
 if(form.id==='ph-seller'){state.drafts.unshift({id:'draft-'+Date.now(),title:d.get('title'),price:Number(d.get('price')),category:d.get('category'),location:d.get('location'),description:d.get('description')});save();render()}
 if(form.id==='ph-watch'){var id=d.get('id'),p=items().find(function(x){return x.id===id}),target=Number(d.get('targetPrice'));if(!p||!Number.isSafeInteger(target)||target<0){alert('Choose a product and enter a valid target price.');return}try{if(!window.PROMORA_SAVE_PRICE_ALERT)throw new Error('Price alerts are unavailable. Refresh and try again.');var saved=await window.PROMORA_SAVE_PRICE_ALERT(id,target);state.watched=state.watched.filter(function(w){return w.id!==id});state.watched.push({id:id,alertId:saved.id,title:p.title,price:target,active:true});save();render();alert('Price alert saved to your PROMORA account. Notifications depend on the alert service being configured.')}catch(err){alert(err.message||'Could not save price alert.')}}
 if(form.id==='ph-delivery'){var a=d.get('from'),b=d.get('to'),base=a===b?5000:Math.max(rates[a]||12000,rates[b]||12000),amount=Math.round(base*Number(d.get('size'))*Number(d.get('speed'))/500)*500;document.getElementById('ph-result').innerHTML='<div class="muted">Estimated delivery charge</div><h2 style="font-size:28px;color:#143278">'+cash(amount)+'</h2><b>'+esc(a)+' → '+esc(b)+'</b><p class="muted">Planning estimate only. Confirm final price and delivery time with the seller or courier before paying.</p>'}
}
async function action(a,id){
 if(a==='delete')state.drafts=state.drafts.filter(function(x){return x.id!==id});
 if(a==='unwatch'){
  var watch=state.watched.find(function(x){return x.id===id});
  try{if(window.PROMORA_DISABLE_PRICE_ALERT)await window.PROMORA_DISABLE_PRICE_ALERT(id);else throw new Error('Price alert service unavailable.')}
  catch(err){alert(err.message||'Could not remove this price alert.');return}
  state.watched=state.watched.filter(function(x){return x.id!==id});
 }
 save();render()
}
document.addEventListener('DOMContentLoaded',setup);if(document.readyState!=='loading')setup();
})();