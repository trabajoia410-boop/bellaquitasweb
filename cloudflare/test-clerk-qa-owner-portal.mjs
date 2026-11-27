import test from "node:test";
import assert from "node:assert/strict";
import {qaOwnerPortalRoute,qaRoulettePrize} from "./clerk-qa-owner-portal.js";
const ORIGIN="https://pruebas.bellaquitas.fr";
const ownerId="user_12345678901234567890";
const profile={id:"owner-uuid",name:"Administrador Bellaquitas",role:"admin",
 member_code:"MBR-TEST",points:0,lifetime_points:0,visits:0};
const calls=[];
const env={
 SITE_MODE:"staging",STAGING_MUTATIONS:"disabled",ALLOW_NEW_ACCOUNTS:"no",
 CLERK_JWT_ENABLED:"yes",CLERK_EXCHANGE_ENABLED:"no",CLERK_NATIVE_LOGIN_ENABLED:"no",
 CLERK_OWNER_USER_ID:ownerId,
 DB:{prepare(sql){return {bind(...args){return {
  async first(){calls.push({sql,args,method:"first"});if(sql.includes("qa_ticket_settings"))return null;if(sql.includes("COUNT(*)"))return {n:0};return profile;},
  async run(){calls.push({sql,args,method:"run"});return {success:true};}
 };}};}}
};
const request=(path,opts={})=>new Request(ORIGIN+path,opts);
const signed=async()=>({subject:ownerId});
const outsider=async()=>({subject:"user_Another123456789012345"});
test("nunca funciona en production, otro host o con mutaciones generales habilitadas",async()=>{
 assert.equal(await qaOwnerPortalRoute(new Request("https://bellaquitas.fr/administracion/"),env,signed),null);
 for(const f of [{SITE_MODE:"production"},{STAGING_MUTATIONS:"enabled"},
  {ALLOW_NEW_ACCOUNTS:"yes"},{CLERK_EXCHANGE_ENABLED:"yes"}]){
  const response=await qaOwnerPortalRoute(request("/mi-cuenta/"),{...env,...f},signed);
  assert.equal(response.status,404);
 }
});
test("páginas de cuenta y administración Clerk se sirven con noindex y CSP",async()=>{
 for(const p of ["/mi-cuenta/","/administracion/","/tarjeta/","/perfil/","/eventos/","/premios/"]){
  const r=await qaOwnerPortalRoute(request(p),env,signed);
  assert.equal(r.status,200);
  assert.match(r.headers.get("content-security-policy"),/nonce-/);
  assert.match(r.headers.get("content-security-policy"),/fonts.googleapis.com/);
  assert.match(r.headers.get("x-robots-tag"),/noindex/);
  const html=await r.text();
  assert.match(html,/Puntos de prueba|Mi cuenta Bellaquitas/);
  assert.match(html,/clerk\.bellaquitas\.fr/);
  assert.match(html,/qa-admin-studio-frame/);
  assert.match(html,/data-src="\/laboratorio\/\?admin_embed=1"/);
  assert.match(html,/href="\/administracion\/" target="_blank" rel="noopener noreferrer"/);
  assert.match(html,/class="mobile-appbar"/);
  assert.doesNotMatch(html,/id="qa-account-skeleton"/);
  assert.match(html,/<div id="account-root">/);
  assert.match(html,/data-qa-pending="1"/);
  assert.match(html,/data-qa-page="/);
  const page=p==="/perfil/"?"profile":p==="/tarjeta/"?"card":p==="/administracion/"?"admin":p==="/eventos/"?"events":p==="/premios/"?"rewards":"home";
  assert.match(html,new RegExp('data-qa-page="'+page+'"'));
  assert.match(html,/body\[data-qa-pending\]/);
  assert.match(html,/document\.body\.removeAttribute\("data-qa-pending"\)/);
  assert.match(html,/DOMContentLoaded/);
  assert.match(html,/bellaquitas-qa-signed-ui-v1/);
  assert.doesNotMatch(html,/id="portal-status" aria-live="polite">Comprobando tu cuenta/);
  assert.match(html,/viewBox="0 0 24 24"/);
  assert.match(html,/data-page-link="home"/);
  assert.match(html,/profile-photo-button/);
  assert.ok(html.includes("getToken({skipCache:true})"));
  assert.match(html,/resp.status===401/);
  assert.match(html,/HTTP /);
  assert.doesNotMatch(html,/id="clerk-user"/);
  assert.match(html,/selectAdminView/);
  assert.match(html,/class="app-top-right qa-language-corner"/);
  assert.match(html,/id="lang-es"[^>]+aria-pressed="true"/);
  assert.match(html,/id="lang-fr"[^>]+aria-pressed="false"/);
  assert.doesNotMatch(html,/app-home-btn/);
  assert.doesNotMatch(html,/<span data-l10n="edit">Editar web<\/span>/);
  assert.match(html,/window.open\(link.href,"_blank"\)/);
  assert.match(html,/event\.preventDefault\(\); \/\/ Impide siempre el fallback/);
  assert.match(html,/id="qa-open-admin-help"/);
  assert.match(html,/noopener noreferrer/);



  assert.match(html,/class="app-shell qa-account-shell"/);
  assert.match(html,/class="sidebar"/);
  assert.match(html,/class="mobile-appbar"/);
  assert.match(html,/id="qr-card"/);
  // El reverso ya no usa el archivo con el QR viejo impreso.
  assert.match(html,/qa-clean-card-back/);
  assert.doesNotMatch(html,/tarjeta-qr-dorso\.webp/);
  assert.match(html,/qa-clean-card-logo/);
  assert.match(html,/right:8%!important;top:20%!important;width:35%!important/);
  assert.doesNotMatch(html,/inset:21% 20%/);
  assert.match(html,/\.qa-card-stage #qr-card\{display:grid;place-items:center;width:100%;height:100%/);
  assert.match(html,/display:grid;place-items:center;background:#fff/);
  assert.match(html,/id="qr-expanded"/);

  assert.match(html,/\/espejo\/assets\/qr-local\.js/);
 }
});
test("la sesión Clerk debe tener el subject exacto del propietario",async()=>{
 assert.equal((await qaOwnerPortalRoute(request("/v1/qa/owner/me"),env,async()=>null)).status,403);
 assert.equal((await qaOwnerPortalRoute(request("/v1/qa/owner/me"),env,outsider)).status,403);
});
test("perfil de lectura devuelve únicamente la nueva ficha del titular",async()=>{
 calls.length=0;
 const r=await qaOwnerPortalRoute(request("/v1/qa/owner/me"),env,signed);
 assert.equal(r.status,200);
 const data=await r.json();
 assert.equal(data.profile.role,"admin");
 assert.equal(data.profile.points,0);
 assert.equal(data.profile.visits,0);
 assert.equal(data.profile.id,undefined);
 assert.ok(calls[0].sql.includes("auth_clerk_owner_admins"));
 assert.deepEqual(calls[0].args,[ownerId]);
});
test("POST exige token, JSON y origen propio; nunca acepta otro socio",async()=>{
 const path="/v1/qa/owner/adjust";
 const body=JSON.stringify({points:10,visits:1,reason:"Prueba legítima"});
 assert.equal((await qaOwnerPortalRoute(request(path,{method:"POST",headers:{"Content-Type":"application/json"},body}),env,signed)).status,403);
 const bad=new Request(ORIGIN+path,{method:"POST",headers:{"Content-Type":"application/json","Origin":ORIGIN},body:JSON.stringify({points:999999999,visits:1,reason:"Prueba legítima"})});
 assert.equal((await qaOwnerPortalRoute(bad,env,signed)).status,400);
 const notOwner=new Request(ORIGIN+path,{method:"POST",headers:{"Content-Type":"application/json","Origin":ORIGIN},body});
 assert.equal((await qaOwnerPortalRoute(notOwner,env,outsider)).status,403);
});
test("cambio válido solo crea auditoría atómica para owner.id",async()=>{
 calls.length=0;
 const payload={points:20,visits:1,reason:"Prueba de fidelidad Bellaquitas"};
 const r=await qaOwnerPortalRoute(request("/v1/qa/owner/adjust",{
  method:"POST",headers:{"Content-Type":"application/json","Origin":ORIGIN},
  body:JSON.stringify(payload)
 }),env,signed);
 assert.equal(r.status,200);
 assert.ok(calls.some(x=>x.sql.includes("INSERT INTO admin_member_changes")));
 const audit=calls.find(x=>x.sql.includes("INSERT INTO admin_member_changes"));
 assert.equal(audit.args[1],profile.id);
 assert.equal(audit.args[2],profile.id);
 assert.equal(JSON.parse(audit.args[4]).points,20);
 assert.equal(JSON.parse(audit.args[4]).role,"admin");
 assert.equal(calls.filter(x=>x.sql.includes("UPDATE profiles")).length,0);
});

test("Mi cuenta conserva navegación original, perfil con foto y tarjetas",async()=>{
 const res=await qaOwnerPortalRoute(request("/perfil/"),env,signed);
 assert.equal(res.status,200);
 const html=await res.text();
 for(const required of [
  'class="app-shell qa-account-shell"','class="sidebar"',
  'class="mobile-appbar"','/espejo/styles.css',
  '/espejo/account-mobile-menu.js','/tarjeta/','/perfil/',
  'fonts.googleapis.com','fonts.gstatic.com',
  'id="profile-avatar"','id="profile-photo-input"',
  'id="profile-form"','id="clerk-settings"',
  'id="loyalty-front"','id="loyalty-back"',
  '/espejo/assets/tarjeta-conejita-frente.webp',
  'qa-clean-card-back',
  'clerk.user.setProfileImage({file})',
  '/v1/qa/owner/update-profile'
 ])assert.ok(html.includes(required),required);
});
test("solo el propietario puede editar el nombre de su NUEVA ficha",async()=>{
 const path="/v1/qa/owner/update-profile";
 const change={name:"Nuevo administrador",reason:"Prueba de nombre del titular"};
 assert.equal((await qaOwnerPortalRoute(request(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(change)}),env,signed)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(path,{method:"POST",headers:{"Origin":ORIGIN,"Content-Type":"application/json"},body:JSON.stringify(change)}),env,outsider)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(path,{method:"POST",headers:{"Origin":ORIGIN,"Content-Type":"application/json"},body:JSON.stringify({...change,name:"x"})}),env,signed)).status,400);
 calls.length=0;
 const r=await qaOwnerPortalRoute(request(path,{method:"POST",headers:{"Origin":ORIGIN,"Content-Type":"application/json"},body:JSON.stringify(change)}),env,signed);
 assert.equal(r.status,200);
 const audit=calls.find(c=>c.sql.includes("INSERT INTO admin_member_changes"));
 assert.ok(audit);
 assert.equal(audit.args[1],profile.id);
 assert.equal(audit.args[2],profile.id);
 assert.deepEqual(JSON.parse(audit.args[4]),{
  name:"Nuevo administrador",role:"admin",points:0,lifetime_points:0,visits:0
 });
});

test("Diagnóstico QA no revela identidades y comprueba dependencias sin un JWT", async()=>{
 const originalFetch=globalThis.fetch;
 const safe={...env,DB:{prepare(sql){return {async first(){assert.equal(sql,"SELECT 1 AS ok");return {ok:1};}}}}};
 try{
  globalThis.fetch=async()=>Response.json({keys:[{kty:"RSA",alg:"RS256"}]});
  const response=await qaOwnerPortalRoute(request("/__qa/auth-health"),safe,signed);
  assert.equal(response.status,200);
  const output=await response.json();
  assert.deepEqual(output,{ok:true,database:"ok",clerkKeys:"ok",source:"remote"});
  globalThis.fetch=async()=>{throw Error("El origen remoto no debe consultarse con el pin vigente");};
  const pinned=await qaOwnerPortalRoute(request("/__qa/auth-health"),{
   ...safe,CLERK_JWKS_JSON:JSON.stringify({issuer:"https://clerk.bellaquitas.fr",
    keys:[{kty:"RSA",alg:"RS256",use:"sig",n:"publicrsa",e:"AQAB"}]})
  },signed);
  assert.equal(pinned.status,200);
  assert.equal((await pinned.json()).source,"pinned");
  assert.doesNotMatch(JSON.stringify(output),/user_|secret|Bearer|points/);
  const elsewhere=await qaOwnerPortalRoute(new Request("https://bellaquitas.fr/__qa/auth-health"),safe,signed);
  assert.equal(elsewhere,null);
  const blocked=await qaOwnerPortalRoute(request("/__qa/auth-health"),{...safe,SITE_MODE:"production"},signed);
  assert.equal(blocked.status,404);
 }finally{globalThis.fetch=originalFetch;}
});

test("Administrador usa su propia pantalla completa sin navegación pública", async()=>{
 const response=await qaOwnerPortalRoute(request("/administracion/"),env,signed);
 const html=await response.text();
 assert.match(html,/body\[data-qa-page="admin"\] \.qa-account-shell>\.sidebar/);
 assert.match(html,/body\[data-qa-page="admin"\] \.mobile-appbar/);
 assert.match(html,/body\[data-qa-page="admin"\] \.qa-admin-lab iframe/);
 assert.match(html,/height:calc\(100dvh - 60px\)/);
 assert.match(html,/qa-admin-studio-frame/);
 assert.match(html,/data-src="\/laboratorio\/\?admin_embed=1"/);
 assert.match(html,/data-qa-page="admin"/);
 assert.doesNotMatch(html,/href="\/espejo\/#\/eventos"/);
});
test("Premium no tiene pantalla; Eventos y ruleta tienen rutas propias y QR limpio",async()=>{
 const removed=await qaOwnerPortalRoute(request("/premium/"),env,signed);
 assert.equal(removed.status,302);
 assert.equal(removed.headers.get("Location"),"/mi-cuenta/");
 for(const [route,page] of [["/eventos/","events"],["/premios/","rewards"]]){
  const res=await qaOwnerPortalRoute(request(route),env,signed);
  assert.equal(res.status,200);
  const html=await res.text();
  assert.match(html,new RegExp('data-qa-page="'+page+'"'));
  assert.match(html,new RegExp('data-panel="'+page+'"'));
  assert.doesNotMatch(html,/href="\/premium\/"/);
  assert.doesNotMatch(html,/data-panel="premium"/);
  assert.match(html,/href="\/eventos\/"/);
  assert.match(html,/href="\/premios\/"/);
  assert.match(html,/href="\/espejo\/" aria-label="Volver a Inicio"/);
 }
 const page=(await (await qaOwnerPortalRoute(request("/premios/"),env,signed)).text());
 assert.match(page,/class="qa-wheel"/);
 assert.match(page,/disabled type="button" data-l10n="rouletteDisabled"/);
 assert.doesNotMatch(page,/>BOTELLA<|>SORPRESA</);
 assert.match(page,/data-l10n="rp_entry"/);
 assert.match(page,/data-l10n="rp_second"/);
 assert.match(page,/reglas/i);
 const profileHtml=await (await qaOwnerPortalRoute(request("/perfil/"),env,signed)).text();
 for(const x of ['qa-manage-email','qa-manage-password','qa-manage-security','qa-primary-email','clerk.openUserProfile()'])
  assert.ok(profileHtml.includes(x),x);
 assert.doesNotMatch(profileHtml,/tarjeta-qr-dorso\.webp/);
});
test("El catálogo real de eventos/premios es solo lectura y exige la sesión Clerk del titular",async()=>{
 let readCount=0;
 const catalogEnv={...env,DB:{prepare(sql){
  if(sql.includes("auth_clerk_owner_admins"))return {bind(){return {async first(){return profile;}}}};
  if(sql.includes("FROM events"))return {async all(){
   readCount++;return {results:[{name:"Fiesta Latina",date_label:"2026-12-14",location:"Paris",
    description:"Una noche latina",start_time:"23:00:00"}]};
  }};
  if(sql.includes("FROM rewards"))return {async all(){
   readCount++;return {results:[{name:"Refresco gratis",cost:30,description:"Recompensa activa"}]};
  }};
  throw Error("Unexpected query");
 }}};
 assert.equal((await qaOwnerPortalRoute(request("/v1/qa/owner/catalog"),catalogEnv,outsider)).status,403);
 assert.equal(readCount,0);
 assert.equal((await qaOwnerPortalRoute(request("/v1/qa/owner/catalog",{method:"POST"}),catalogEnv,signed)).status,405);
 const r=await qaOwnerPortalRoute(request("/v1/qa/owner/catalog"),catalogEnv,signed);
 assert.equal(r.status,200);
 const data=await r.json();
 assert.equal(data.events.length,1);
 assert.equal(data.rewards.length,1);
 assert.equal(data.events[0].name,"Fiesta Latina");
 assert.equal(data.rewards[0].cost,30);
 assert.equal(data.events[0].id,undefined);
 assert.equal(readCount,2);
});

test("Administrador puede ver conteos reales y propuestas sin acceso de terceros",async()=>{
 const sqlSeen=[];
 const rosterEnv={...env,DB:{prepare(sql){
  sqlSeen.push(sql);
  if(sql.includes("auth_clerk_owner_admins")&&!sql.includes("LEFT JOIN qa_role_drafts"))return {bind(){return {async first(){return profile;}}}};
  if(sql.startsWith("SELECT role, COUNT(*)"))return {async all(){return {results:[
   {role:"admin",n:3},{role:"socio",n:4},{role:"puerta",n:1}
  ]}}};
  if(sql.includes("LEFT JOIN qa_role_drafts"))return {async all(){return {results:[
   {id:"historico-1234",name:"Miembro test",role:"socio",points:10,visits:2,proposed_role:null,clerk_linked:0,qa_blocked:1},
   {id:profile.id,name:profile.name,role:"admin",points:0,visits:0,proposed_role:null,clerk_linked:1,qa_blocked:0}
  ]}}};
  throw Error("Unexpected query "+sql);
 }}};
 const blocked=await qaOwnerPortalRoute(request("/v1/qa/owner/members"),rosterEnv,outsider);
 assert.equal(blocked.status,403);
 assert.equal(sqlSeen.length,0);
 const resp=await qaOwnerPortalRoute(request("/v1/qa/owner/members"),rosterEnv,signed);
 assert.equal(resp.status,200);
 const data=await resp.json();
 assert.equal(data.total,8);
 assert.deepEqual(data.roles,{admin:3,socio:4,puerta:1});
 assert.equal(data.users.length,2);
 assert.equal(data.users[1].own,true);
 assert.equal(data.users[0].email,undefined);
 assert.equal(data.users[0].role,"socio");
 assert.equal(data.users[0].qa_blocked,true);assert.equal(data.users[1].clerk_linked,true);
 assert.ok(sqlSeen.every(q=>!q.includes("UPDATE profiles")));
});
test("Guardar rango es solo borrador QA y nunca modifica profiles.role",async()=>{
 const writes=[];
 const roleEnv={...env,DB:{prepare(sql){
  return {
   bind(...args){return {
    async first(){
     if(sql.includes("auth_clerk_owner_admins"))return profile;
     if(sql.includes("SELECT id,role FROM profiles"))return {id:"historico-1234",role:"socio"};
     if(sql.includes("COUNT(*) AS n FROM qa_role_drafts"))return {n:0};
     throw Error("Unexpected read "+sql);
    },
    async run(){writes.push({sql,args});return {success:true}}
   }}
  }
 }}};
 const payload={member_id:"historico-1234",role:"puerta"};
 const url="/v1/qa/owner/role-draft";
 const body=JSON.stringify(payload);
 assert.equal((await qaOwnerPortalRoute(request(url,{
  method:"POST",headers:{"Content-Type":"application/json"},body
 }),roleEnv,signed)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{
  method:"POST",headers:{"Origin":ORIGIN,"Content-Type":"application/json"},body
 }),roleEnv,outsider)).status,403);
 assert.equal(writes.length,0);
 const valid=await qaOwnerPortalRoute(request(url,{
  method:"POST",headers:{"Origin":ORIGIN,"Content-Type":"application/json"},body
 }),roleEnv,signed);
 assert.equal(valid.status,200);
 const result=await valid.json();
 assert.deepEqual({simulation:result.simulation,actual:result.actual_role,proposed:result.proposed_role},{
  simulation:true,actual:"socio",proposed:"puerta"
 });
 assert.equal(writes.length,1);
 assert.match(writes[0].sql,/INSERT INTO qa_role_drafts/);
 assert.doesNotMatch(writes[0].sql,/UPDATE profiles/);
 assert.deepEqual(writes[0].args,["historico-1234","puerta",profile.id]);
 const self=await qaOwnerPortalRoute(request(url,{
  method:"POST",headers:{"Origin":ORIGIN,"Content-Type":"application/json"},
  body:JSON.stringify({member_id:profile.id,role:"socio"})
 }),roleEnv,signed);
 assert.equal(self.status,403);
});

test("Moments ofrece acceso privado a GitHub y la ruleta solo anima en QA", async()=>{
 const html=await (await qaOwnerPortalRoute(request("/mi-cuenta/"),env,signed)).text();
 assert.match(html,/id="moments"/);
 assert.match(html,/href="\/mi-cuenta\/#moments"/);
 assert.match(html,/data-admin-view="moments"/);
 assert.match(html,/data-admin-section="moments"/);
 assert.match(html,/https:\/\/github\.com\/trabajoia410-boop\/bellaquitas-media\/tree\/main\/fotos/);
 assert.match(html,/https:\/\/github\.com\/trabajoia410-boop\/bellaquitas-media\/tree\/main\/videos/);
 assert.match(html,/id="qa-wheel-preview"/);
 assert.match(html,/disabled type="button" data-l10n="rouletteDisabled"/);
 assert.match(html,/if\(!owner\|\|demoBusy\|\|screen!=="rewards"\)return/);
 assert.match(html,/no concede premios ni consume puntos/);
});

test("moderación QA requiere titular, protege administradores y solo guarda borradores",async()=>{
 const writes=[];
 const moderationEnv={...env,DB:{prepare(sql){return {bind(...args){return {
  async first(){
   if(sql.includes("auth_clerk_owner_admins"))return profile;
   if(sql.includes("SELECT id,role FROM profiles"))return {id:args[0],role:args[0]==="other-admin"?"admin":"socio"};
   if(sql.includes("COUNT(*) AS n FROM qa_moderation_drafts"))return {n:0};
   throw Error("Unexpected read");
  },
  async all(){return {results:[{profile_id:"historico-1234",proposed_banned:1}]}},
  async run(){writes.push({sql,args});return {success:true}}
 }}}}}};
 const url="/v1/qa/owner/moderation-draft";
 const send=(body,verify=signed,origin=ORIGIN)=>qaOwnerPortalRoute(request(url,{method:"POST",headers:{"Origin":origin,"Content-Type":"application/json"},body:JSON.stringify(body)}),moderationEnv,verify);
 const payload={member_id:"historico-1234",banned:true,reason:"Prueba aislada"};
 assert.equal((await send(payload,outsider)).status,403);
 assert.equal((await send(payload,signed,"https://example.org")).status,403);
 assert.equal((await send({...payload,member_id:profile.id})).status,403);
 assert.equal((await send({...payload,member_id:"other-admin"})).status,403);
 assert.equal((await send({...payload,banned:"true"})).status,400);
 assert.equal(writes.length,0);
 const res=await send(payload);
 assert.equal(res.status,200);
 assert.equal((await res.json()).simulation,true);
 assert.equal(writes.length,1);
 assert.match(writes[0].sql,/INSERT INTO qa_moderation_drafts/);
 assert.deepEqual(writes[0].args,["historico-1234",1,profile.id,"Prueba aislada"]);
 assert.equal((await send({...payload,banned:false})).status,200);
 assert.equal(writes[1].args[1],0);
 const list=await qaOwnerPortalRoute(request("/v1/qa/owner/moderation-drafts"),moderationEnv,signed);
 assert.equal(list.status,200);
 assert.deepEqual((await list.json()).drafts,[{member_id:"historico-1234",banned:true}]);
});

test("GitHub media: solo titular, solo GET, secreto no expuesto y lectura de índice acotada",async()=>{
 const url="/v1/qa/owner/media-status", token="test-token-not-real";
 const cfg={...env,GITHUB_MEDIA_TOKEN:token};let count=0;
 const original=globalThis.fetch;
 try{
  globalThis.fetch=async (target,options)=>{
   count++;assert.equal(target,"https://api.github.com/repos/trabajoia410-boop/bellaquitas-media/contents/albums/index.json?ref=main");
   assert.equal(options.headers.Authorization,"Bearer "+token);
   assert.equal(options.method,"GET");assert.equal(options.redirect,"manual");
   return new Response(JSON.stringify({version:1,albums:[]}));
  };
  assert.equal((await qaOwnerPortalRoute(request(url),cfg,outsider)).status,403);
  assert.equal((await qaOwnerPortalRoute(request(url,{method:"POST"}),cfg,signed)).status,405);
  assert.equal((await qaOwnerPortalRoute(request(url),{...cfg,SITE_MODE:"production"},signed)).status,404);
  assert.equal((await qaOwnerPortalRoute(request(url),env,signed)).status,503);
  assert.equal(count,0);
  const result=await qaOwnerPortalRoute(request(url),cfg,signed);
  assert.equal(result.status,200);assert.match(result.headers.get("cache-control"),/no-store/);
  const body=await result.text();assert.ok(!body.includes(token));
  assert.deepEqual(JSON.parse(body),{connected:true,albumCount:0,mode:"read-only"});
  assert.equal(count,1);
  globalThis.fetch=async()=>new Response(token,{status:403});
  const denied=await qaOwnerPortalRoute(request(url),cfg,signed);
  assert.equal(denied.status,502);assert.ok(!(await denied.text()).includes(token));
  globalThis.fetch=async()=>new Response("x".repeat(65537));
  assert.equal((await qaOwnerPortalRoute(request(url),cfg,signed)).status,502);
 }finally{globalThis.fetch=original;}
});

test("ruleta: ocho premios definidos, porcentajes solo en API de titular y giro real cerrado",async()=>{
 const url="/v1/qa/owner/roulette-config";
 const expected=[["twoShots",13],["soft",21],["shot",15],["drink",15],["early",14],["photo",8],["second",8],["entry",6]];
 assert.equal((await qaOwnerPortalRoute(request(url),env,outsider)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url),env,async()=>null)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{method:"POST"}),env,signed)).status,405);
 assert.equal((await qaOwnerPortalRoute(request(url),{...env,SITE_MODE:"production"},signed)).status,404);
 const result=await qaOwnerPortalRoute(request(url),env,signed);
 assert.equal(result.status,200);assert.match(result.headers.get("cache-control"),/no-store/);
 const config=await result.json();
 assert.deepEqual(config.prizes.map(p=>[p.id,p.weight]),expected);
 assert.equal(config.prizes.reduce((sum,p)=>sum+p.weight,0),100);
 assert.equal(config.total,100);assert.equal(config.active,false);
 for(const path of ["/premios/","/administracion/"]){
  const html=await (await qaOwnerPortalRoute(request(path),env,signed)).text();
  assert.match(html,/qa-wheel-wrap/);
  assert.match(html,/id="qa-wheel-preview"/);
  assert.match(html,/data-admin-view="roulette"/);
  assert.match(html,/id="qa-roulette-probabilities"><\/div>/);
  assert.doesNotMatch(html,/"weight"\s*:\s*\d+/);
  assert.doesNotMatch(html,/>13 %<|>21 %<|>15 %<|>14 %<|>8 %<|>6 %</);
  assert.match(html,/disabled type="button" data-l10n="rouletteDisabled"/);
  for(const [id] of expected)assert.match(html,new RegExp('data-l10n="rp_'+id+'"'));
 }
});

test("Entradas: ruta y menú propios; configuración Shotgun solo titular y sin ventas",async()=>{
 const url="/v1/qa/owner/ticket-config";
 assert.equal((await qaOwnerPortalRoute(request(url),env,outsider)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{method:"POST"}),env,signed)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{method:"PUT"}),env,signed)).status,405);
 assert.equal((await qaOwnerPortalRoute(request(url),{...env,SITE_MODE:"production"},signed)).status,404);
 const res=await qaOwnerPortalRoute(request(url),env,signed);
 assert.equal(res.status,200);assert.match(res.headers.get("cache-control"),/no-store/);
 const data=await res.json();assert.equal(data.api_connected,false);assert.equal(data.sales_enabled,false);assert.equal(data.event_url,"");
 const invalid=await (await qaOwnerPortalRoute(request(url),{...env,SHOTGUN_EVENT_URL:"https://evil.test/events/x",SHOTGUN_EVENT_TITLE:"x"},signed)).json();
 assert.equal(invalid.event_url,"");
 const valid=await (await qaOwnerPortalRoute(request(url),{...env,SHOTGUN_EVENT_URL:"https://shotgun.live/events/example",SHOTGUN_EVENT_TITLE:"Ejemplo"},signed)).json();
 assert.equal(valid.event_url,"https://shotgun.live/events/example");assert.equal(valid.sales_enabled,false);
 const html=await (await qaOwnerPortalRoute(request("/entradas/"),env,signed)).text();
 assert.match(html,/<body[^>]+data-qa-page="tickets"/);
 assert.match(html,/data-page-link="tickets"/);assert.match(html,/data-admin-view="tickets"/);
 assert.match(html,/id="bf-premium-styles"/);assert.doesNotMatch(html,/"weight"\s*:\s*\d+/);
});

test("Checkout remains in Bellaquitas and history stays unverified until API connection",async()=>{
 const html=await (await qaOwnerPortalRoute(request("/entradas/"),env,signed)).text();
 assert.match(html,/<button type="button" id="qa-ticket-event" disabled/);
 assert.match(html,/<dialog id="qa-ticket-checkout"/);
 assert.match(html,/id="qa-ticket-widget-slot"/);
 assert.doesNotMatch(html,/<a id="qa-ticket-event"/);
 assert.match(html,/href="\/perfil\/#ticket-history"/);
 assert.match(html,/id="qa-tickets-purchased">—<\/strong>/);
 assert.match(html,/id="qa-ticket-points">—<\/strong>/);
 assert.doesNotMatch(html,/<iframe[^>]*src="https:\/\/shotgun\.live/);
 const config=await (await qaOwnerPortalRoute(request("/v1/qa/owner/ticket-config"),env,signed)).json();
 assert.equal(config.widget_enabled,false);assert.equal(config.orders_synced,false);assert.equal(config.sales_enabled,false);
});

test("Moments: accepts 25 MB photo selection, optimizes locally, and keeps large videos disabled",async()=>{
 const html=await (await qaOwnerPortalRoute(request("/administracion/"),env,signed)).text();
 assert.match(html,/25000000/);assert.match(html,/300000000/);
 assert.match(html,/file\.type==="video\/mp4"&&file\.size>1048576/);
 assert.match(html,/mediaVideoPending/);
 const start=html.indexOf("async function prepareMomentsPhoto("),end=html.indexOf('$("media-upload-form")?.addEventListener',start);
 assert.ok(start>=0&&end>start);
 const vm=await import("node:vm");let closed=0,drawn=0;
 const canvas={width:0,height:0,getContext(){return {clearRect(){},drawImage(){drawn++;}};},toBlob(cb,format){cb({type:format,size:800000});}};
 const context={createImageBitmap:async()=>({width:4000,height:3000,close(){closed++;}}),document:{createElement(){return canvas;}}};
 const prepare=vm.runInNewContext(html.slice(start,end)+"\nprepareMomentsPhoto",context);
 const small={type:"image/jpeg",size:500000};assert.equal(await prepare(small),small);
 const big={type:"image/jpeg",size:25000000};const result=await prepare(big);
 assert.equal(result.size,800000);assert.equal(result.type,"image/webp");assert.equal(closed,1);assert.equal(drawn,1);
 await assert.rejects(prepare({type:"image/jpeg",size:25000001}));
});

test("Moments member page is an empty shell until verified identity, independent of owner admin",async()=>{
 const page=await qaOwnerPortalRoute(request("/moments/"),env,signed);
 assert.equal(page.status,200);assert.match(page.headers.get("cache-control"),/no-store/);
 const html=await page.text();assert.match(html,/id="moments-member-grid"><\/div>/);
 assert.doesNotMatch(html,/data-admin-view=/);
 assert.equal((await qaOwnerPortalRoute(request("/v1/qa/member/media-items"),env,async()=>null)).status,401);
 let queries=[];const DB={prepare(sql){queries.push(sql);return {bind(){return {async first(){return null;}};}};}};
 assert.equal((await qaOwnerPortalRoute(request("/v1/qa/member/media-items"),{...env,DB},outsider)).status,403);
 assert.match(queries[0],/auth_identity_links proof/);
 const linkedDB={prepare(sql){return {bind(){return {async first(){return {id:"member-qa",role:"socio"};}};},async all(){return {results:[]};}};}};
 const linked=await qaOwnerPortalRoute(request("/v1/qa/member/media-items"),{...env,DB:linkedDB},outsider);
 assert.equal(linked.status,200);assert.deepEqual(await linked.json(),{items:[]});
});

test("LFS readiness is owner-only and never enables media transfers by configuration alone",async()=>{
 const route="/v1/qa/owner/lfs-status";
 assert.equal((await qaOwnerPortalRoute(request(route),env,outsider)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(route,{method:"POST"}),env,signed)).status,405);
 const DB={prepare(sql){if(sql.includes("qa_lfs_reservations"))return {async first(){return {storage:0,bandwidth:0};}};return env.DB.prepare(sql);}};
 const response=await qaOwnerPortalRoute(request(route),{...env,DB},signed);
 assert.equal(response.status,200);assert.match(response.headers.get("cache-control"),/no-store/);
 const data=await response.json();assert.equal(data.enabled,false);assert.equal(data.target_video_bytes,300000000);assert.equal(data.reason,"billing_unverified");assert.equal(data.local_reserved_storage,0);
 const html=await (await qaOwnerPortalRoute(request("/administracion/"),env,signed)).text();assert.match(html,/id="qa-lfs-status"/);assert.match(html,/id="qa-lfs-storage"/);
});

test("real SQLite: verified member identity, scoped reversible access, protected admins",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const {readFileSync}=await import("node:fs");
 const sqlite=new DatabaseSync(":memory:");sqlite.exec("PRAGMA foreign_keys=ON");
 sqlite.exec("CREATE TABLE profiles(id TEXT PRIMARY KEY,name TEXT,role TEXT,member_code TEXT,points INTEGER,lifetime_points INTEGER,visits INTEGER); CREATE TABLE auth_clerk_owner_admins(profile_id TEXT,clerk_user_id TEXT,evidence_type TEXT); CREATE TABLE auth_clerk_links(profile_id TEXT,clerk_user_id TEXT,evidence_provider TEXT,evidence_subject TEXT,link_method TEXT,verified_at TEXT); CREATE TABLE auth_identity_links(profile_id TEXT,provider TEXT,provider_subject TEXT)");
 sqlite.exec(readFileSync(new URL("./qa-member-access.sql",import.meta.url),"utf8"));
 const ins=sqlite.prepare("INSERT INTO profiles VALUES (?,?,?,?,?,?,?)");
 ins.run(profile.id,"Owner","admin","A",0,0,0);ins.run("member-test","Member","socio","B",123,123,2);ins.run("admin-other","Admin","admin","C",5,5,0);ins.run("unlinked-test","Unlinked","socio","D",0,0,0);
 sqlite.prepare("INSERT INTO auth_clerk_owner_admins VALUES(?,?,?)").run(profile.id,ownerId,"clerk_recent_verified_session");
 sqlite.prepare("INSERT INTO auth_clerk_links VALUES(?,?,?,?,?,?)").run("member-test","user_Another123456789012345","google","fixture-proof","migration_confirmed","2026-11-26");
 sqlite.prepare("INSERT INTO auth_identity_links VALUES(?,?,?)").run("member-test","google","fixture-proof");
 const DB={prepare(sql){const stmt=sqlite.prepare(sql);const bound=(...args)=>({async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}});return {...bound(),bind:bound};}};
 const cfg={...env,DB};
 const me="/v1/qa/member/me",access="/v1/qa/owner/member-access";
 const change=(id,blocked,verify=signed,origin=ORIGIN,confirm=true)=>qaOwnerPortalRoute(request(access,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({member_id:id,blocked,reason:"QA test reason",confirm})}),cfg,verify);
 try{
  const before=await qaOwnerPortalRoute(request(me),cfg,outsider);assert.equal(before.status,200);assert.deepEqual((await before.json()).profile,{name:"Member",role:"socio"});
  assert.equal((await qaOwnerPortalRoute(request(me),cfg,async()=>null)).status,401);
  assert.equal((await qaOwnerPortalRoute(request(me),cfg,async()=>({subject:"user_Unlinked1234567890"}))).status,403);
  assert.equal((await change("member-test",true,outsider)).status,403);
  assert.equal((await change("member-test",true,signed,"https://evil.invalid")).status,403);
  assert.equal((await change("member-test",true,signed,ORIGIN,false)).status,400);
  assert.equal((await change(profile.id,true)).status,403);assert.equal((await change("admin-other",true)).status,403);
  assert.equal((await change("member-test",true)).status,200);
  assert.equal((await qaOwnerPortalRoute(request(me),cfg,outsider)).status,403);
  assert.equal((await qaOwnerPortalRoute(request("/v1/qa/member/media-items"),cfg,outsider)).status,403);
  assert.equal((await qaOwnerPortalRoute(request("/v1/qa/member/events"),cfg,outsider)).status,403);
  assert.equal((await qaOwnerPortalRoute(request("/v1/qa/member/media-file?id=12345678-1234-1234-1234-123456789012"),cfg,outsider)).status,403);
  assert.equal((await change("member-test",false)).status,200);
  assert.equal((await qaOwnerPortalRoute(request(me),cfg,outsider)).status,200);
  assert.equal(sqlite.prepare("SELECT points FROM profiles WHERE id=?").get("member-test").points,123);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM profiles").get().n,4);
  assert.equal((await qaOwnerPortalRoute(request("/v1/qa/owner/me"),cfg,signed)).status,200);
 }finally{sqlite.close();}
});

test("member space is staging-only, empty before verified identity, with no administrative controls",async()=>{
 const response=await qaOwnerPortalRoute(request("/mi-espacio/"),env,outsider);
 assert.equal(response.status,200);assert.match(response.headers.get("cache-control"),/no-store/);
 const html=await response.text();assert.match(html,/id="member-space-content" hidden/);assert.match(html,/id="member-space-name"><\/h2>/);
 assert.match(html,/\/v1\/qa\/member\/me/);assert.match(html,/skipCache:true/);
 assert.doesNotMatch(html,/\/v1\/qa\/owner\/|data-admin-view=|owner-uuid/);
 assert.equal((await qaOwnerPortalRoute(request("/mi-espacio/",{method:"POST"}),env,outsider)).status,405);
 assert.equal((await qaOwnerPortalRoute(request("/mi-espacio/"),{...env,SITE_MODE:"production"},outsider)).status,404);
 const own=await (await qaOwnerPortalRoute(request("/mi-cuenta/"),env,signed)).text();
 assert.match(own,/error.status===403&&screen==="home"/);assert.match(own,/location.replace\("\/mi-espacio\/"\)/);
});

test("member calendar requires verified access and returns only bounded public event fields",async()=>{
 const route="/v1/qa/member/events",seen=[];
 const DB={prepare(sql){seen.push(sql);if(sql.includes("auth_clerk_links"))return {bind(){return {async first(){return {id:"member-qa",name:"Member",role:"socio"};}};}};if(sql.startsWith("SELECT name,date_label,location,description,start_time FROM events"))return {async all(){return {results:[{name:"Fiesta",date_label:"2026-12-12",location:"Paris",description:"Evento",start_time:"23:00",internal_secret:"fixture"}]};}};throw Error("unexpected");}};
 const cfg={...env,DB};
 assert.equal((await qaOwnerPortalRoute(request(route),cfg,async()=>null)).status,401);assert.equal(seen.length,0);
 assert.equal((await qaOwnerPortalRoute(request(route,{method:"POST"}),cfg,outsider)).status,405);
 const response=await qaOwnerPortalRoute(request(route),cfg,outsider);assert.equal(response.status,200);assert.match(response.headers.get("cache-control"),/no-store/);
 assert.deepEqual(await response.json(),{events:[{name:"Fiesta",date_label:"2026-12-12",location:"Paris",description:"Evento",start_time:"23:00"}]});
 assert.match(seen[0],/qa_member_access/);assert.match(seen[1],/active=1/);assert.match(seen[1],/LIMIT 30/);
 const html=await (await qaOwnerPortalRoute(request("/mi-espacio/"),cfg,outsider)).text();assert.match(html,/id="member-space-settings"/);assert.match(html,/clerk.openUserProfile\(\)/);assert.match(html,/id="member-space-events-panel" hidden/);
});

test("Shotgun configuration is owner-only, persists in isolated SQLite, and never grants points",async()=>{
 const {DatabaseSync}=await import("node:sqlite"),{readFileSync}=await import("node:fs");
 const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON;CREATE TABLE profiles(id TEXT PRIMARY KEY,points INTEGER);INSERT INTO profiles VALUES('owner-uuid',0)");
 db.exec(readFileSync(new URL("./qa-ticket-settings.sql",import.meta.url),"utf8"));
 const DB={prepare(sql){if(sql.includes("auth_clerk_owner_admins"))return env.DB.prepare(sql);const q=db.prepare(sql);return {bind(...args){return {async first(){return q.get(...args)||null;},async run(){return {meta:{changes:Number(q.run(...args).changes)}};}};}};}};
 const cfg={...env,DB},url="/v1/qa/owner/ticket-config";
 const d={organizer_url:"",event_url:"https://shotgun.live/events/test-event",event_title:"Fixture",points_per_ticket:12,preview_enabled:true,confirm:true};
 const save=(data=d,verify=signed,origin=ORIGIN)=>qaOwnerPortalRoute(request(url,{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify(data)}),cfg,verify);
 try{
  assert.equal((await save(d,outsider)).status,403);
  assert.equal((await save(d,signed,"https://evil.invalid")).status,403);
  assert.equal((await save({...d,points_per_ticket:-1})).status,400);
  assert.equal((await save()).status,200);
  const data=await (await qaOwnerPortalRoute(request(url),cfg,signed)).json();
  assert.equal(data.widget_url,"https://shotgun.live/events/test-event?embedded=true&ui=dark");assert.equal(data.points_per_ticket,12);
  assert.equal(data.sales_enabled,false);assert.equal(data.orders_synced,false);assert.equal(data.api_connected,false);
  assert.equal(db.prepare("SELECT points FROM profiles").get().points,0);
  assert.equal((await save({...d,preview_enabled:false})).status,200);
  assert.equal((await (await qaOwnerPortalRoute(request(url),cfg,signed)).json()).widget_url,"");
  const ticket=await qaOwnerPortalRoute(request("/entradas/"),cfg,signed),admin=await qaOwnerPortalRoute(request("/administracion/"),cfg,signed);
  assert.match(ticket.headers.get("content-security-policy"),/frame-src [^;]*https:\/\/shotgun\.live/);
  assert.doesNotMatch(admin.headers.get("content-security-policy"),/https:\/\/shotgun\.live/);
 }finally{db.close();}
});

test("Shotgun connection button leads to official Smartboard and does not claim API authorization",async()=>{
 const html=await (await qaOwnerPortalRoute(request("/administracion/"),env,signed)).text();
 assert.match(html,/id="qa-ticket-connect" href="https:\/\/smartboard\.shotgun\.live\/fr\/login" target="_blank" rel="noopener noreferrer"/);
 assert.match(html,/id="qa-ticket-connection-state" data-l10n="ticketDisconnected"/);
 assert.match(html,/ticketLinksSaved/);
 assert.match(html,/API no conectada/);
 assert.match(html,/data-l10n="ticketNoSecret"/);
 assert.doesNotMatch(html,/id="qa-ticket-api-token"/);
});


test("ruleta QA: los 100 buckets reproducen exactamente los pesos aprobados",()=>{
 const actual={};
 for(let i=0;i<100;i++){const id=qaRoulettePrize(i);actual[id]=(actual[id]||0)+1;}
 assert.deepEqual(actual,{twoShots:13,soft:21,shot:15,drink:15,early:14,photo:8,second:8,entry:6});
 for(const invalid of [-1,100,1.5,NaN,"1",null])assert.throws(()=>qaRoulettePrize(invalid));
});
test("ruleta QA: sorteo ponderado en servidor solo titular, mismo origen, sin escrituras ni canje",async()=>{
 const url="/v1/qa/owner/roulette-preview",opts={method:"POST",headers:{Origin:ORIGIN,"Sec-Fetch-Site":"same-origin"}};
 assert.equal((await qaOwnerPortalRoute(request(url),env,signed)).status,405);
 assert.equal((await qaOwnerPortalRoute(request(url,opts),env,outsider)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,opts),env,async()=>null)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{method:"POST"}),env,signed)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{method:"POST",headers:{Origin:"https://other.example"}}),env,signed)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{method:"POST",headers:{Origin:ORIGIN,"Sec-Fetch-Site":"cross-site"}}),env,signed)).status,403);
 assert.equal((await qaOwnerPortalRoute(request(url,{...opts,body:"{}"}),env,signed)).status,400);
 assert.equal((await qaOwnerPortalRoute(request(url,opts),{...env,SITE_MODE:"production"},signed)).status,404);
 assert.equal((await qaOwnerPortalRoute(request(url,opts),{...env,STAGING_MUTATIONS:"enabled"},signed)).status,404);
 const before=calls.length;
 for(let i=0;i<32;i++){
  const res=await qaOwnerPortalRoute(request(url,opts),env,signed);
  assert.equal(res.status,200);assert.match(res.headers.get("cache-control"),/no-store/);
  const data=await res.json();
  assert.deepEqual(Object.keys(data).sort(),["awarded","points_debited","prize_id","simulation"]);
  assert.equal(data.simulation,true);assert.equal(data.awarded,false);assert.equal(data.points_debited,0);
  assert.ok(["twoShots","soft","shot","drink","early","photo","second","entry"].includes(data.prize_id));
 }
 assert.ok(calls.slice(before).every(c=>c.method==="first"&&/^SELECT /.test(c.sql)));
 const html=await (await qaOwnerPortalRoute(request("/premios/"),env,signed)).text();
 assert.match(html,/id="qa-roulette-preview-result"/);
 assert.match(html,/api\("\/v1\/qa\/owner\/roulette-preview"/);
 assert.match(html,/disabled type="button" data-l10n="rouletteDisabled"/);
 assert.doesNotMatch(html,/"weight"\s*:\s*\d+/);
});
