(()=>{
const page=location.pathname.split("/").pop().replace(".html","")||"index",up=location.pathname.includes("/pages/")?"../":"";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
const api=async(p,body)=>{const r=await fetch("/api/"+p,body?{method:"POST",body}:{}),d=await r.json().catch(()=>({error:"The server is not set up yet"}));if(!r.ok)throw Error(d.error||"Something went wrong");return d};
const CATS=["Products","Property","Vehicles","Electronics","Services","Jobs","Fashion","Food","Other"],DIST=["Kampala","Wakiso","Mukono","Jinja","Mbarara","Gulu","Mbale","Arua","Fort Portal","Masaka","Other"];
const opts=(a,v,first)=>(first?`<option value="">${first}</option>`:"")+a.map(x=>`<option${x===v?" selected":""}>${x}</option>`).join("");
const main=()=>document.querySelector("main")||document.body;
const show=h=>{main().innerHTML=`<div class="container market">${h}<p class="market-msg" role="alert"></p></div>`};
const say=t=>{const m=document.querySelector(".market-msg");if(m)m.textContent=t};
const field=(n,l,t="text",x="required")=>`<label>${l}<input name="${n}" type="${t}" ${x}></label>`;
const submit=(form,path,done)=>form.onsubmit=async e=>{e.preventDefault();const b=form.querySelector("button");b.disabled=true;try{await api(path,new FormData(form));done()}catch(x){say(x.message)}b.disabled=false};
function card(a,buttons=""){const phone=a.phone.replace(/^0/,"256").replace("+","");
  const media=a.media?(a.media.endsWith(".mp4")?`<video controls preload="metadata" src="/api/media/${a.media}"></video>`:`<img loading="lazy" alt="${esc(a.title)}" src="/api/media/${a.media}">`):"";
  return `<article class="market-card">${media}<h3>${esc(a.title)}</h3><strong>UGX ${a.price.toLocaleString()}</strong><small>${esc(a.category)} · ${esc(a.district)}${a.featured?" · Featured":""}</small><p>${esc(a.description)}</p><small><a href="${up}pages/listings.html?seller=${a.uid}">${esc(a.seller)}</a>${a.verified?" · Verified":""}</small><div>${buttons||`<a class="btn btn-primary btn-small" href="https://wa.me/${esc(phone)}">WhatsApp</a><a href="tel:${esc(a.phone)}">Call</a><button data-share="${a.id}">Share</button><button data-report="${a.id}">Report</button>`}</div></article>`}
const acts=(id,list)=>list.map(x=>`<button data-act="${x}" data-id="${id}">${x[0].toUpperCase()+x.slice(1)}</button>`).join("");
async function listings(){const p=new URLSearchParams(location.search);
  show(`<h1>Explore adverts</h1><form class="market-filter"><input name="q" placeholder="Search" value="${esc(p.get("q"))}"><select name="category">${opts(CATS,p.get("category"),"All categories")}</select><select name="district">${opts(DIST,p.get("district"),"All Uganda")}</select><input name="max" type="number" min="0" placeholder="Highest price" value="${esc(p.get("max"))}"><button class="btn btn-primary">Search</button></form><div class="market-grid"></div>`);
  const list=await api("ads?"+p);document.querySelector(".market-grid").innerHTML=list.map(a=>card(a)).join("")||"<p>No adverts match yet.</p>"}
async function dashboard(){const {me}=await api("me");if(!me)return location.href="login.html";
  const mine=await api("mine"),review=me.role==="admin"?await api("review"):null;
  show(`<h1>${esc(me.name)}</h1><button data-logout>Sign out</button><h2>Post an advert</h2><form class="market-form" id="post">${field("title","Title")}<label>Description<textarea name="description" required rows="4"></textarea></label><label>Category<select name="category">${opts(CATS)}</select></label><label>District<select name="district">${opts(DIST)}</select></label>${field("price","Price (UGX)","number","required min=0")}${field("media","Photo or video","file",'accept="image/jpeg,image/png,image/webp,video/mp4"')}<button class="btn btn-primary">Send for approval</button></form>
  <h2>My adverts</h2><div class="market-grid">${mine.map(a=>card(a,`<small>${a.status}</small>`+acts(a.id,[...(a.status==="live"?["pause"]:a.status==="paused"?["resume"]:[]),"delete"]))).join("")||"<p>You have not posted yet.</p>"}</div>
  ${review?`<h2>Admin review</h2><div class="market-grid">${review.map(a=>card(a,acts(a.id,["approve","reject","feature","verify","delete"]))).join("")||"<p>Nothing waiting.</p>"}</div>`:""}`);
  submit(document.getElementById("post"),"ads",dashboard)}
function auth(reg){show(`<h1>${reg?"Create your account":"Sign in"}</h1><form class="market-form">${reg?field("name","Name")+field("phone","Phone, for example 07XXXXXXXX","tel"):""}${field("email","Email","email")}${field("password","Password","password","required minlength=8")}<button class="btn btn-primary">${reg?"Create account":"Sign in"}</button></form><p><a href="${reg?"login":"register"}.html">${reg?"I already have an account":"Create an account"}</a></p>`);
  submit(main().querySelector("form"),reg?"register":"login",()=>location.href="dashboard.html")}
document.addEventListener("click",async e=>{const b=e.target.closest("[data-act],[data-logout],[data-share],[data-report]");if(!b)return;const d=new FormData();
  try{if(b.dataset.share){const u=new URL(up+"pages/listings.html?id="+b.dataset.share,location.href).href;if(navigator.share)await navigator.share({url:u});else{await navigator.clipboard.writeText(u);b.textContent="Link copied"}}
  else if(b.dataset.report){const r=prompt("What is wrong with this advert?");if(r){d.set("id",b.dataset.report);d.set("reason",r);await api("report",d);b.textContent="Reported"}}
  else if(b.dataset.act){if(b.dataset.act==="delete"&&!confirm("Delete this advert?"))return;d.set("id",b.dataset.id);d.set("action",b.dataset.act);await api("action",d);dashboard()}
  else{await api("logout",d);location.href="login.html"}}catch(x){say(x.message)}});
const run={listings,dashboard,login:()=>auth(false),register:()=>auth(true)}[page];
if(run)Promise.resolve(run()).catch(x=>say(x.message));
})();
