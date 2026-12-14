const J=(d,s=200,h={})=>new Response(JSON.stringify(d),{status:s,headers:{"content-type":"application/json",...h}});
const hex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
const rand=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
async function hash(pw,salt){const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(pw),"PBKDF2",false,["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:new TextEncoder().encode(salt),iterations:100000},k,256))}
const TYPES={"image/jpeg":5,"image/png":5,"image/webp":5,"video/mp4":20};
const AD="SELECT a.id,a.uid,a.title,a.description,a.category,a.district,a.price,a.media,a.status,a.featured,u.name seller,u.phone,u.verified FROM ads a JOIN users u ON u.id=a.uid ";

export async function onRequest({request:req,env}){
  const url=new URL(req.url),path=url.pathname.slice(5),post=req.method==="POST",now=Date.now(),db=env.DB;
  const q=(s,...v)=>db.prepare(s).bind(...v);
  if(post&&req.headers.get("origin")&&req.headers.get("origin")!==url.origin)return J({error:"Not allowed"},403);
  const token=(req.headers.get("cookie")||"").match(/sid=([a-f0-9]+)/)?.[1];
  const me=token?await q("SELECT u.id,u.name,u.role FROM sessions s JOIN users u ON u.id=s.uid WHERE s.token=? AND s.expires>?",token,now).first():null;
  const cookie=(v,age)=>({"set-cookie":`sid=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${age}`});
  const start=async uid=>{const t=rand();await q("INSERT INTO sessions VALUES(?,?,?)",t,uid,now+2592e6).run();return J({ok:true},200,cookie(t,2592000))};
  const admin=me?.role==="admin";

  if(path.startsWith("media/")){
    const o=await env.MEDIA.getWithMetadata(path.slice(6),{type:"arrayBuffer"});if(!o.value)return J({error:"Not found"},404);
    const size=o.value.byteLength,h={"content-type":o.metadata?.type||"application/octet-stream","x-content-type-options":"nosniff","cache-control":"public,max-age=86400","accept-ranges":"bytes"};
    // iPhones request videos in parts
    const m=(req.headers.get("range")||"").match(/^bytes=(\d+)-(\d*)$/);
    if(m){const s=+m[1],e=Math.min(m[2]?+m[2]:size-1,size-1);
      if(s>e)return new Response(null,{status:416,headers:{"content-range":`bytes */${size}`}});
      return new Response(o.value.slice(s,e+1),{status:206,headers:{...h,"content-range":`bytes ${s}-${e}/${size}`}})}
    return new Response(o.value,{headers:h})}
  if(path==="me")return J({me});
  if(path==="ads"&&!post){const p=url.searchParams,w=["a.status='live'","a.expires>?"],v=[now];
    if(p.get("q")){w.push("(a.title LIKE ? OR a.description LIKE ?)");v.push(`%${p.get("q")}%`,`%${p.get("q")}%`)}
    for(const [k,c] of [["category","a.category=?"],["district","a.district=?"],["max","a.price<=?"],["seller","a.uid=?"],["id","a.id=?"]])if(p.get(k)){w.push(c);v.push(p.get(k))}
    return J((await q(AD+"WHERE "+w.join(" AND ")+" ORDER BY a.featured DESC,a.created DESC LIMIT 60",...v).all()).results)}
  if(!post){
    if(path==="mine"&&me)return J((await q(AD+"WHERE a.uid=? ORDER BY a.created DESC",me.id).all()).results);
    if(path==="review"&&admin)return J((await q(AD+"WHERE a.status='pending' OR a.id IN (SELECT ad FROM reports) ORDER BY a.created").all()).results);
    return J({error:"Sign in first"},401)}

  const f=await req.formData(),s=k=>String(f.get(k)||"").trim();
  if(path==="register"){const email=s("email").toLowerCase(),pw=s("password");
    if(!s("name")||!/^\S+@\S+\.\S+$/.test(email)||!/^\+?\d{9,15}$/.test(s("phone"))||pw.length<8)return J({error:"Enter your name, a valid email and phone number, and a password of 8 or more characters"},400);
    if(await q("SELECT id FROM users WHERE email=?",email).first())return J({error:"That email is already registered"},400);
    const salt=rand(),r=await q("INSERT INTO users(name,email,phone,salt,hash) VALUES(?,?,?,?,?)",s("name").slice(0,60),email,s("phone"),salt,await hash(pw,salt)).run();
    return start(r.meta.last_row_id)}
  if(path==="login"){const u=await q("SELECT * FROM users WHERE email=?",s("email").toLowerCase()).first();
    if(u&&u.locked>now)return J({error:"Too many attempts. Try again in 15 minutes"},429);
    if(!u||await hash(s("password"),u.salt)!==u.hash){if(u)await q("UPDATE users SET fails=CASE WHEN fails>=4 THEN 0 ELSE fails+1 END,locked=CASE WHEN fails>=4 THEN ? ELSE 0 END WHERE id=?",now+9e5,u.id).run();return J({error:"Wrong email or password"},401)}
    await q("UPDATE users SET fails=0 WHERE id=?",u.id).run();return start(u.id)}
  if(path==="report"){await q("INSERT INTO reports(ad,reason,created) VALUES(?,?,?)",+s("id"),s("reason").slice(0,300),now).run();return J({ok:true})}
  if(!me)return J({error:"Sign in first"},401);
  if(path==="logout"){await q("DELETE FROM sessions WHERE token=?",token).run();return J({ok:true},200,cookie("",0))}
  if(path==="ads"){const file=f.get("media"),price=Math.floor(+s("price"));
    if(!s("title")||!s("description")||!s("category")||!s("district")||!(price>=0))return J({error:"Fill in every field"},400);
    let key="";
    if(file&&file.size){const max=TYPES[file.type];if(!max||file.size>max*1048576)return J({error:"Use a JPG, PNG or WebP up to 5 MB, or an MP4 up to 20 MB"},400);
      key=rand()+(file.type==="video/mp4"?".mp4":".img");await env.MEDIA.put(key,await file.arrayBuffer(),{metadata:{type:file.type}})}
    await q("INSERT INTO ads(uid,title,description,category,district,price,media,created,expires) VALUES(?,?,?,?,?,?,?,?,?)",me.id,s("title").slice(0,100),s("description").slice(0,2000),s("category"),s("district"),price,key,now,now+2592e6).run();
    return J({ok:true})}
  if(path==="action"){const ad=await q("SELECT * FROM ads WHERE id=?",+s("id")).first(),a=s("action");
    if(!ad||(ad.uid!==me.id&&!admin))return J({error:"Not allowed"},403);
    const own={pause:"status='paused'",resume:"status='live'"},mod={approve:"status='live'",reject:"status='rejected'",feature:"featured=1-featured"};
    if(a==="delete"){await q("DELETE FROM ads WHERE id=?",ad.id).run();if(ad.media)await env.MEDIA.delete(ad.media)}
    else if(a==="verify"&&admin)await q("UPDATE users SET verified=1 WHERE id=?",ad.uid).run();
    else if(own[a]&&ad.status===(a==="pause"?"live":"paused"))await q(`UPDATE ads SET ${own[a]} WHERE id=?`,ad.id).run();
    else if(mod[a]&&admin){await q(`UPDATE ads SET ${mod[a]} WHERE id=?`,ad.id).run();await q("DELETE FROM reports WHERE ad=?",ad.id).run()}
    else return J({error:"Not allowed"},403);
    return J({ok:true})}
  return J({error:"Not found"},404);
}
