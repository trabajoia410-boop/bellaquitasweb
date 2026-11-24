/* Bellaquitas Fest: panel de ensayo de la NUEVA cuenta Clerk del titular.
 * Solo staging, subdominio exacto, identidad Clerk firmada y perfil
 * auth_clerk_owner_admins. No altera cuentas históricas ni producción. */
import {verifyClerkJwt} from "./clerk-auth-bridge.js";
const QA_OWNER_ORIGIN="https://pruebas.bellaquitas.fr";
const QA_OWNER_HEADERS={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow",
 "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY"};
function ownerReply(body,status=200){
 return new Response(JSON.stringify(body),{status,headers:{
  ...QA_OWNER_HEADERS,"Content-Type":"application/json; charset=utf-8"
 }});
}
function ownerReady(request,env){
 const url=new URL(request.url);
 return url.origin===QA_OWNER_ORIGIN&&env?.SITE_MODE==="staging"&&
  env.STAGING_MUTATIONS==="disabled"&&env.ALLOW_NEW_ACCOUNTS==="no"&&
  env.CLERK_JWT_ENABLED==="yes"&&env.CLERK_EXCHANGE_ENABLED==="no"&&
  env.CLERK_NATIVE_LOGIN_ENABLED==="no"&&
  /^user_[A-Za-z0-9]{10,128}$/.test(env.CLERK_OWNER_USER_ID||"")&&
  typeof env.DB?.prepare==="function";
}
async function readOwner(request,env,verify){
 const signed=await verify(request,{...env,CLERK_ISSUER:"https://clerk.bellaquitas.fr",
  CLERK_ALLOWED_ORIGIN:QA_OWNER_ORIGIN});
 if(!signed||signed.subject!==env.CLERK_OWNER_USER_ID)return null;
 return env.DB.prepare(
  "SELECT p.id,p.name,p.role,p.member_code,p.points,p.lifetime_points,p.visits "+
  "FROM auth_clerk_owner_admins b JOIN profiles p ON p.id=b.profile_id "+
  "WHERE b.clerk_user_id=? AND b.evidence_type='clerk_recent_verified_session' "+
  "AND p.role='admin' LIMIT 1"
 ).bind(signed.subject).first();
}
function portalBrowser(){
 "use strict";
 const $=s=>document.getElementById(s);
 const notice=$("notice"),root=$("account-root");
 let clerk=null,profile=null,submitting=false;
 const label=(txt)=>{notice.textContent=txt;};
 const fields=p=>{
  profile=p;root.hidden=false;
  $("name").textContent=p.name;
  $("code").textContent=p.member_code;
  $("role").textContent=p.role==="admin"?"Administrador":p.role;
  for(const k of ["points","lifetime_points","visits"])$("stat-"+k).textContent=String(p[k]);
  $("points").value=String(p.points);$("visits").value=String(p.visits);
  try { if(window.BellaQR?.render){
   window.BellaQR.render($("member-qr"),String(p.member_code),{label:"Código QR personal del socio"});
  }}catch { $("member-qr").textContent="QR no disponible"; }
  $("edit-card").hidden=location.pathname!=="/administracion/";
 };
 async function call(path,options={}){
  const token=await clerk.session?.getToken();
  if(!token)throw Error("Sesión Clerk caducada");
  const response=await fetch(path,{
   ...options,cache:"no-store",credentials:"omit",
   headers:{"Authorization":"Bearer "+token,"Accept":"application/json",...(options.headers||{})}
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw Error(data.error||"No autorizado");
  return data;
 }
 async function load(){
  const data=await call("/v1/qa/owner/me");
  fields(data.profile);
 }
 $("adjust").addEventListener("submit",async e=>{
  e.preventDefault();if(submitting||!profile)return;
  const points=Number($("points").value),visits=Number($("visits").value);
  if(!Number.isSafeInteger(points)||points<0||points>100000||
     !Number.isSafeInteger(visits)||visits<0||visits>10000){
   label("Escribe puntos y visitas válidos.");return;
  }
  submitting=true;$("save").disabled=true;label("Guardando cambios de prueba…");
  try{
   const data=await call("/v1/qa/owner/adjust",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({points,visits,reason:"Prueba del panel administrador Bellaquitas"})
   });
   fields(data.profile);label("Guardado. Solo tu cuenta nueva de pruebas ha cambiado.");
  }catch{label("No se pudieron guardar los cambios. Vuelve a intentar.");}
  finally{submitting=false;$("save").disabled=false;}
 });
 $("reset").addEventListener("click",async()=>{
  if(submitting||!profile||!confirm("¿Poner a cero tu cuenta de pruebas?"))return;
  submitting=true;$("reset").disabled=true;label("Restableciendo…");
  try{
   const data=await call("/v1/qa/owner/adjust",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({points:0,visits:0,reset:true,
      reason:"Restablecimiento de la cuenta nueva de pruebas"})
   });
   fields(data.profile);label("Puntos y visitas de prueba restablecidos a cero.");
  }catch{label("No se pudo restablecer. Vuelve a intentar.");}
  finally{submitting=false;$("reset").disabled=false;}
 });
 window.addEventListener("load",async()=>{
  try{
   clerk=window.Clerk;
   if(!clerk||!window.__internal_ClerkUICtor)throw Error("Clerk no cargó");
   await clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
   if(!clerk.isSignedIn){
    label("Inicia sesión con Clerk para entrar a tu cuenta.");
    $("login-link").hidden=false;return;
   }
   clerk.mountUserButton($("user-button"));
   await load();label("");
  }catch{
   label("No se pudo verificar la sesión. Entra otra vez con Clerk.");
   $("login-link").hidden=false;
  }
 });
}
function ownerPage(nonce){
 const css="*{box-sizing:border-box}:root{color-scheme:dark}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at top,#432438,#100b12 70%);color:#fff4e9;font:16px/1.5 system-ui,Arial,sans-serif}a{color:#f2ca80}header,main{max-width:950px;margin:auto;padding:20px}header{display:flex;justify-content:space-between;align-items:center;gap:15px;flex-wrap:wrap}.brand{font-weight:900;letter-spacing:.08em}h1{font-size:clamp(28px,5vw,42px);color:#f2ca80}h2{margin-top:0}.card{border:1px solid #b99a65;border-radius:18px;background:#231820ee;padding:clamp(18px,4vw,30px);margin:20px 0;box-shadow:0 15px 35px #0006}.muted{color:#c8b6c5}.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.stat{border:1px solid #6e5864;border-radius:12px;background:#130e15;padding:14px}.stat b{display:block;color:#f2ca80;font-size:30px}.stat small{color:#d4c1cf}nav,.buttons{display:flex;gap:10px;flex-wrap:wrap;margin:15px 0}nav a,button,.btn{display:inline-block;border:1px solid #ad8954;border-radius:10px;padding:10px 14px;background:#2a2028;color:#f2ca80;font:inherit;cursor:pointer;text-decoration:none}button.primary{background:#eac374;color:#221409;font-weight:800}button:disabled{opacity:.5}input{display:block;width:100%;max-width:400px;padding:12px;background:#130e15;color:white;border:1px solid #b99a65;border-radius:9px;font:inherit;margin:6px 0 12px}label{font-weight:650}[hidden]{display:none!important}#notice{color:#f2ca80;min-height:25px}@media(max-width:580px){.stats{grid-template-columns:1fr 1fr}.stat:last-child{grid-column:span 2}}";
 return [
 '<!doctype html><html lang="es"><head><meta charset="utf-8">',
 '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
 '<meta name="robots" content="noindex,nofollow"><title>Mi cuenta · Bellaquitas Fest</title>',
 '<style>'+css+'</style></head><body>',
 '<header><a class="brand" href="/espejo/">BELLAQUITAS FEST</a>',
 '<div><a href="/espejo/">Inicio</a> <span id="user-button"></span></div></header>',
 '<main><p class="muted">CUENTA NUEVA · ENTORNO DE PRUEBAS</p>',
 '<h1>Mi cuenta Bellaquitas</h1><p id="notice" role="status">Conectando con Clerk…</p>',
 '<a href="/acceso/" id="login-link" hidden>Iniciar sesión con Clerk</a>',
 '<div id="account-root" hidden>',
 '<nav><a href="/mi-cuenta/">Mi cuenta</a><a href="/administracion/">Panel administrador</a>',
 '<a href="/espejo/#/eventos">Eventos</a>',
 '<a target="_blank" rel="noopener noreferrer" href="https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev/laboratorio/">Editor visual de pruebas</a></nav>',
 '<section class="card"><h2 id="name">Administrador Bellaquitas</h2>',
 '<p>Rango: <b id="role">Administrador</b> · Tarjeta: <code id="code"></code></p>',
 '<div id="member-qr" style="width:max-content;max-width:100%;padding:12px;background:white;border-radius:12px;margin:14px auto"></div>',
 '<div class="stats"><div class="stat"><b id="stat-points">0</b><small>Puntos</small></div>',
 '<div class="stat"><b id="stat-visits">0</b><small>Visitas</small></div>',
 '<div class="stat"><b id="stat-lifetime_points">0</b><small>Puntos acumulados</small></div></div>',
 '<p class="muted">Tu cuenta anterior y los datos de otros socios permanecen separados.</p></section>',
 '<section class="card" id="edit-card" hidden><h2>Editar mi tarjeta de pruebas</h2>',
 '<p class="muted">Estos cambios se aplican únicamente a tu nueva cuenta de administrador de pruebas.</p>',
 '<form id="adjust"><label for="points">Puntos de prueba</label>',
 '<input id="points" type="number" min="0" max="100000" required inputmode="numeric">',
 '<label for="visits">Visitas de prueba</label>',
 '<input id="visits" type="number" min="0" max="10000" required inputmode="numeric">',
 '<div class="buttons"><button class="primary" type="submit" id="save">Guardar cambios</button>',
 '<button id="reset" type="button">Poner a cero</button></div></form>',
 '<p class="muted">Los cambios quedan auditados en la base de pruebas. No afectan a producción.</p></section>',
 '</div></main>',
 '<script defer src="/espejo/assets/qr-local.js"></script>',
 '<script defer crossorigin="anonymous" src="https://clerk.bellaquitas.fr/npm/@clerk/ui@1/dist/ui.browser.js"></script>',
 '<script defer crossorigin="anonymous" data-clerk-publishable-key="pk_live_Y2xlcmsuYmVsbGFxdWl0YXMuZnIk" src="https://clerk.bellaquitas.fr/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script>',
 '<script nonce="'+nonce+'">('+portalBrowser.toString()+')();</script></body></html>'
 ].join("\n");
}
export async function qaOwnerPortalRoute(request,env,verify=verifyClerkJwt){
 const url=new URL(request.url);
 if(url.origin!==QA_OWNER_ORIGIN)return null; // No interceptar el panel antiguo ni produccion.
 const path=url.pathname;
 const pages=["/mi-cuenta/","/administracion/"];
 const apis=["/v1/qa/owner/me","/v1/qa/owner/adjust"];
 if(!pages.includes(path)&&!apis.includes(path))return null;
 if(!ownerReady(request,env))return ownerReply({error:"No disponible"},404);
 if(pages.includes(path)){
  if(!["GET","HEAD"].includes(request.method))return ownerReply({error:"Método no permitido"},405);
  const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const csp=[
   "default-src 'none'","script-src 'self' 'nonce-"+nonce+"' https://clerk.bellaquitas.fr",
   "style-src 'self' 'unsafe-inline' https://clerk.bellaquitas.fr",
   "connect-src 'self' https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr",
   "frame-src https://accounts.bellaquitas.fr https://clerk.bellaquitas.fr",
   "img-src 'self' data: blob: https:","font-src 'self' data: https:",
   "form-action 'self' https://accounts.bellaquitas.fr",
   "base-uri 'none'","object-src 'none'","frame-ancestors 'none'"
  ].join("; ");
  return new Response(request.method==="HEAD"?null:ownerPage(nonce),{
   status:200,headers:{...QA_OWNER_HEADERS,"Content-Type":"text/html; charset=utf-8",
    "Content-Security-Policy":csp}
  });
 }
 if(path==="/v1/qa/owner/me"&&request.method!=="GET")return ownerReply({error:"Método no permitido"},405);
 if(path==="/v1/qa/owner/adjust"&&request.method!=="POST")return ownerReply({error:"Método no permitido"},405);
 if(path==="/v1/qa/owner/adjust"&&(request.headers.get("Origin")!==QA_OWNER_ORIGIN||
    (request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin")))
  return ownerReply({error:"Origen no autorizado"},403);
 let owner;
 try{owner=await readOwner(request,env,verify);}
 catch{return ownerReply({error:"Identidad no disponible"},503);}
 if(!owner)return ownerReply({error:"Sesión Clerk no autorizada"},403);
 if(path==="/v1/qa/owner/me")
  return ownerReply({authenticated:true,profile:{name:owner.name,role:owner.role,
   member_code:owner.member_code,points:owner.points,
   lifetime_points:owner.lifetime_points,visits:owner.visits}});
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))
  return ownerReply({error:"Se requiere JSON"},415);
 if(Number(request.headers.get("Content-Length")||0)>1024)
  return ownerReply({error:"Solicitud demasiado grande"},413);
 let body;
 try{const raw=await request.text();if(raw.length>1024)throw Error("size");body=JSON.parse(raw);}
 catch{return ownerReply({error:"JSON inválido"},400);}
 if(!body||Array.isArray(body)||typeof body!=="object"||
    !Number.isSafeInteger(body.points)||body.points<0||body.points>100000||
    !Number.isSafeInteger(body.visits)||body.visits<0||body.visits>10000||
    (body.reset!==undefined&&typeof body.reset!=="boolean")||
    typeof body.reason!=="string"||body.reason.trim().length<5||body.reason.length>100)
  return ownerReply({error:"Datos no válidos"},400);
 const reset=body.reset===true;
 if(reset&&(body.points!==0||body.visits!==0))
  return ownerReply({error:"Restablecimiento inválido"},400);
 const before={name:owner.name,role:owner.role,points:owner.points,
  lifetime_points:owner.lifetime_points,visits:owner.visits};
 const after={name:owner.name,role:"admin",points:body.points,
  lifetime_points:reset?0:Math.max(owner.lifetime_points,body.points),visits:body.visits};
 if(before.points===after.points&&before.lifetime_points===after.lifetime_points&&
    before.visits===after.visits)return ownerReply({ok:true,unchanged:true,
   profile:{...after,member_code:owner.member_code}});
 try{
  const recently=await env.DB.prepare(
   "SELECT COUNT(*) AS n FROM admin_member_changes WHERE admin_id=? "+
   "AND created_at>=datetime('now','-1 minute')").bind(owner.id).first();
  if((recently?.n||0)>=12)return ownerReply({error:"Demasiados cambios seguidos"},429);
  // El trigger comprueba los datos anteriores, la identidad admin,
  // actualiza el saldo y genera auditoría de forma atómica.
  await env.DB.prepare(
   "INSERT INTO admin_member_changes(id,member_id,admin_id,before_data,after_data,reason) "+
   "VALUES (?,?,?,?,?,?)"
  ).bind(crypto.randomUUID(),owner.id,owner.id,
   JSON.stringify(before),JSON.stringify(after),body.reason.trim()).run();
  const updated=await env.DB.prepare(
   "SELECT name,role,member_code,points,lifetime_points,visits FROM profiles WHERE id=?"
  ).bind(owner.id).first();
  return ownerReply({ok:true,profile:updated});
 }catch{return ownerReply({error:"No se pudo guardar con seguridad"},409);}
}
