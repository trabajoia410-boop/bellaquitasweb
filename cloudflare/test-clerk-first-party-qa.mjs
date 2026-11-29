import {mirrorRoute,publicMirrorBody} from "./web-mirror.js";
import assert from "node:assert/strict";
import test from "node:test";
import {
  QA_FIRST_PARTY_HOST, QA_FIRST_PARTY_ORIGIN,
  scopedFirstPartyClerkEnv, firstPartyClerkPreviewRoute, decorateFirstPartyMirror
} from "./clerk-first-party-qa.js";

const flags = Object.freeze({
  SITE_MODE: "staging",
  STAGING_MUTATIONS: "disabled",
  ALLOW_NEW_ACCOUNTS: "no",
  CLERK_JWT_ENABLED: "yes",
  CLERK_EXCHANGE_ENABLED: "no",
  CLERK_NATIVE_LOGIN_ENABLED: "no",
  CLERK_ISSUER: "https://firm-skylark-7129.clerk.accounts.dev",
  CLERK_ALLOWED_ORIGIN: "https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev",
  DB: { protected: true }
});
const request = (path, options={}) => new Request(QA_FIRST_PARTY_ORIGIN + path, options);

test("el origen de QA es exacto, no se acepta workers.dev", () => {
  assert.equal(QA_FIRST_PARTY_HOST, "pruebas.bellaquitas.fr");
  const dev = new Request("https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev/acceso/");
  assert.equal(firstPartyClerkPreviewRoute(dev, flags), null);
  assert.equal(scopedFirstPartyClerkEnv(dev, flags), flags);
  const offsite = new Request("https://evil.example/acceso/");
  assert.equal(firstPartyClerkPreviewRoute(offsite, flags), null);
});

test("la QA no se abre con modos inseguros", () => {
  for (const mutation of [
    {STAGING_MUTATIONS:"enabled"},
    {ALLOW_NEW_ACCOUNTS:"yes"},
    {SITE_MODE:"production"},
    {CLERK_EXCHANGE_ENABLED:"yes"},
    {CLERK_NATIVE_LOGIN_ENABLED:"yes"},
    {CLERK_JWT_ENABLED:"no"}
  ]) {
    const blocked = firstPartyClerkPreviewRoute(request("/acceso/"), {...flags,...mutation});
    assert.equal(blocked.status, 503);
  }
});

test("Inicio apunta al espejo original sin mezclar dominios", () => {
  const res = firstPartyClerkPreviewRoute(request("/"), flags);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), QA_FIRST_PARTY_ORIGIN+"/espejo/");
});

test("el acceso Clerk real solo se sirve en el primer dominio propio", async () => {
  const res = firstPartyClerkPreviewRoute(request("/acceso/"), flags);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /pk_live_/);
  assert.match(html, /clerk\.bellaquitas\.fr/);
  assert.match(html, /Bellaquitas Fest/);
  assert.match(html, /lang-es/);
  assert.match(html, /lang-fr/);
  assert.match(html, /\/v1\/qa\/owner\/me/);
  assert.match(html, /\/v1\/qa\/member\/me/);
  assert.doesNotMatch(html, /supabase\.co|service_role|sk_live_/i);
  assert.match(res.headers.get("x-robots-tag"), /noindex/i);
  assert.match(res.headers.get("content-security-policy"), /nonce-/);
});

test("solo las rutas publicas y la verificacion Clerk read-only pueden pasar", () => {
  for (const path of ["/espejo/", "/espejo/app.js", "/v1/events", "/v1/site",
    "/v1/auth/clerk/me", "/health"]) {
    assert.equal(firstPartyClerkPreviewRoute(request(path), flags), null, path);
  }
  for (const path of ["/v1/auth/google/start", "/v1/auth/clerk/exchange",
    "/v1/admin/members", "/administracion/", "/__qa/clerk/", "/v1/rewards/request"]) {
    assert.equal(firstPartyClerkPreviewRoute(request(path), flags).status, 404, path);
  }
});

test("QA no trata la sesion Clerk como sesion BF del socio legado", async () => {
  const guest=firstPartyClerkPreviewRoute(request("/v1/auth/me"), flags);
  assert.equal(guest.status,200);
  assert.deepEqual(await guest.json(),{authenticated:false,profile:null});
  assert.match(guest.headers.get("cache-control"),/no-store/);
  assert.match(guest.headers.get("content-type"),/application\/json/);
  const forbidden=firstPartyClerkPreviewRoute(request("/v1/auth/me",{method:"POST"}),flags);
  assert.equal(forbidden.status,405);
  const outside=new Request("https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev/v1/auth/me");
  assert.equal(firstPartyClerkPreviewRoute(outside,flags),null);
});

test("ninguna escritura se permite aunque el endpoint sea de lectura", () => {
  const res = firstPartyClerkPreviewRoute(request("/v1/auth/clerk/me", {method:"POST"}), flags);
  assert.equal(res.status, 405);
  const res2 = firstPartyClerkPreviewRoute(request("/v1/site", {method:"PUT"}), flags);
  assert.equal(res2.status, 405);
});


test("el espejo original conserva diseño y redirige accesos antiguos a Clerk", async () => {
  const req = request("/espejo/");
  const original = new Response("<html><body><h1>Inicio original</h1></body></html>", {
    status: 200, headers: {"Content-Type":"text/html; charset=utf-8"}
  });
  const result = await decorateFirstPartyMirror(req, original);
  const text = await result.text();
  assert.match(text, /Inicio original/);
  assert.ok(text.includes("clerk-entry-guard.js"));
  assert.ok(text.includes("clerk-menu-sync.js"));
  assert.ok(text.includes("clerk.browser.js"));
  assert.ok(text.includes("clerk.browser.js"));
  const js = firstPartyClerkPreviewRoute(request("/espejo/clerk-entry-guard.js"), flags);
  assert.equal(js.status, 200);
  assert.ok((await js.text()).includes("/acceso/"));
  assert.match(js.headers.get("content-type"), /javascript/);
});

test("la capa de identidad usa el emisor real sin habilitar el intercambio de sesiones", () => {
  const active = scopedFirstPartyClerkEnv(request("/v1/auth/clerk/me"), flags);
  assert.notEqual(active, flags);
  assert.equal(active.CLERK_ISSUER, "https://clerk.bellaquitas.fr");
  assert.equal(active.CLERK_ALLOWED_ORIGIN, QA_FIRST_PARTY_ORIGIN);
  assert.match(active.CLERK_PUBLISHABLE_KEY, /^pk_live_/);
  assert.equal(active.CLERK_EXCHANGE_ENABLED, "no");
  assert.equal(active.CLERK_OWNER_BOOTSTRAP_LOGIN_ENABLED, "no");
  const ownerId = "user_TestOwner123456789";
  const granted = scopedFirstPartyClerkEnv(request("/v1/auth/clerk/me"), {...flags, CLERK_OWNER_USER_ID: ownerId});
  assert.equal(granted.CLERK_OWNER_USER_ID, ownerId);
  assert.equal(granted.CLERK_OWNER_BOOTSTRAP_LOGIN_ENABLED, "yes");
  assert.equal(granted.CLERK_EXCHANGE_ENABLED, "no");
  assert.equal(active.EMAIL_AUTH_ENABLED, "no");
  assert.equal(active.SUGGESTIONS_ENABLED, "no");
  assert.equal(active.DB, flags.DB);
  assert.equal(flags.CLERK_ISSUER, "https://firm-skylark-7129.clerk.accounts.dev");
});

test("El laboratorio sólo lectura pasa a su ruta aislada en QA", () => {
  assert.equal(firstPartyClerkPreviewRoute(request("/laboratorio/"),flags),null);
  assert.equal(firstPartyClerkPreviewRoute(request("/laboratorio"),flags),null);
  const unknown=firstPartyClerkPreviewRoute(request("/laboratorio/privado"),flags);
  assert.equal(unknown.status,404);
});

test("La navegacion de Inicio se actualiza solo con Clerk verificado",async()=>{
  const script=firstPartyClerkPreviewRoute(request("/espejo/clerk-menu-sync.js"),flags);
  assert.equal(script.status,200);
  assert.match(script.headers.get("content-type"),/javascript/);
  const code=await script.text();
  assert.match(code,/\/v1\/qa\/owner\/me/);
  assert.match(code,/approved=data\?\.profile\?\.role==="admin"/);
  assert.match(code,/\/mi-cuenta\//);
  assert.match(code,/\/administracion\//);
  assert.match(code,/bf-community-account-actions/);
  assert.match(code,/MutationObserver/);
  assert.match(code,/link\.remove\(\)/);
  assert.match(code,/data-clerk-qa-admin/);
  assert.match(code,/window\.open\(panel\.href,"_blank"\)/);
  assert.match(code,/event\.preventDefault\(\); \/\/ No reutilizar la portada/);
  assert.match(code,/bf-qa-admin-new-tab-warning/);

  assert.match(code,/href==="#\/registro"/);
  assert.match(code,/link\.href="\/mi-cuenta\/"/);

  assert.match(code,/subtree:true/);
  assert.match(code,/bellaquitas-qa-signed-ui-v1/);
  assert.match(code,/if\(!clerk\)return/);
  assert.match(code,/localStorage\.removeItem\(HINT_KEY\)/);
  assert.match(code,/approved=data\?\.profile\?\.role==="admin"/);

  assert.match(code,/else await clerk.load\(\)/);
  assert.match(code,/window.addEventListener\("pageshow"/);
  assert.match(code,/window.addEventListener\("focus"/);
  assert.match(code,/signOut/);
  assert.match(code,/a\[href="#\/editor"\]/);

  assert.doesNotMatch(code,/localStorage\.setItem\(.+token/);
});

test("Al confirmar administrador, el acceso salta a Mi cuenta sin pantalla intermedia",async()=>{
  const r=firstPartyClerkPreviewRoute(request("/acceso/"),flags);
  const html=await r.text();
  assert.match(html,/location\.replace\(\"\/mi-cuenta\/\"\)/);
  assert.match(html,/bellaquitas-qa-signed-ui-v1/);
  assert.match(html,/DOMContentLoaded/);
  assert.doesNotMatch(html,/role="status" aria-live="polite">Preparando inicio/);
});

test("El CSP de la portada QA permite SDK Clerk sin alterar otras webs", async()=>{
  const page='<html><head><meta http-equiv="Content-Security-Policy" content="script-src \x27self\x27 https://challenges.cloudflare.com; connect-src \x27self\x27; frame-src \x27self\x27; form-action \x27self\x27"></head><body><h1>Portada</h1></body></html>';
  const output=await decorateFirstPartyMirror(request("/espejo/"),new Response(page,{status:200}));
  const text=await output.text();
  assert.match(text,/script-src [^;]*https:\/\/clerk\.bellaquitas\.fr/);
  assert.match(text,/connect-src [^;]*https:\/\/accounts\.bellaquitas\.fr/);
  assert.match(text,/clerk-menu-sync\.js/);
});

test("login routes only server-authorized owner or member; stale UI hints cannot bypass checks",async()=>{
 const {runInNewContext}=await import("node:vm");
 const html=await (firstPartyClerkPreviewRoute(request("/acceso/"),flags)).text();
 const client=html.match(/<script nonce="[^"]+">([\s\S]+?)<\/script>/)[1];
 for(const [kind,expected] of [["owner","/mi-cuenta/"],["member","/mi-espacio/"],["blocked",null],["guest",null],["error",null]]){
  const requests=[],redirects=[],nodes=new Map();let mounted=false;
  const get=id=>{if(!nodes.has(id))nodes.set(id,{textContent:"",dataset:{},addEventListener(){},append(){}});return nodes.get(id);};
  const clerk={isSignedIn:kind!=="guest",async load(){},session:{async getToken(){return "fixture";}},mountSignIn(){mounted=true;}};
  const document={readyState:"complete",documentElement:{},getElementById:get,querySelectorAll(){return [];},createElement(){return {dataset:{},addEventListener(){}};}};
  const store={getItem(){return String(Date.now());},setItem(){},removeItem(){}};
  const fetch=async path=>{requests.push(path);if(path==="/v1/qa/owner/me")return kind==="owner"?new Response(JSON.stringify({profile:{role:"admin"}})):new Response(null,{status:kind==="error"?503:403});return kind==="member"?new Response(JSON.stringify({authenticated:true,adminSessionAuthorized:false,profile:{role:"socio"}})):new Response(null,{status:403});};
  runInNewContext(client,{window:{Clerk:clerk},document,localStorage:store,location:{replace:path=>redirects.push(path)},fetch,Date});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(redirects,expected?[expected]:[],kind);
  if(kind==="guest"){assert.equal(mounted,true);assert.deepEqual(requests,[]);}
  else if(kind==="member"||kind==="blocked")assert.deepEqual(requests,["/v1/qa/owner/me","/v1/qa/member/me"]);
  else assert.deepEqual(requests,["/v1/qa/owner/me"]);
 }
});

test("public immutable mirror decoration reuses template without reading response body or caching request headers",async()=>{
 const r=request("/espejo/");
 const first=await mirrorRoute(r,flags);
 const raw=publicMirrorBody(first);
 assert.equal(typeof raw,"string");
 const baseline=await decorateFirstPartyMirror(r,new Response(raw,{headers:first.headers}));
 const expected=await baseline.text();
 first.text=async()=>{throw Error("Public snapshot must not be decoded again");};
 const decorated=await decorateFirstPartyMirror(r,first);
 assert.equal(await decorated.text(),expected);
 const er=request("/espejo/?admin_embed=1");
 const second=await mirrorRoute(er,flags);
 second.text=async()=>{throw Error("Cached immutable body must not be decoded again");};
 const next=await decorateFirstPartyMirror(er,second);
 assert.equal(await next.text(),expected);
 assert.equal(next.headers.get("x-frame-options"),"SAMEORIGIN");
 assert.equal(decorated.headers.get("x-frame-options"),"DENY");
 assert.equal(next.headers.get("cache-control"),first.headers.get("cache-control"));
 assert.equal(next.headers.get("set-cookie"),null);
 const unknown=new Response("<html><body>Uncached fixture</body></html>",{headers:{"X-Test":"fixture"}});
 assert.equal(publicMirrorBody(unknown),undefined);
 const other=await decorateFirstPartyMirror(r,unknown);
 assert.match(await other.text(),/Uncached fixture/);
 assert.equal(other.headers.get("x-test"),"fixture");
 const head=await mirrorRoute(request("/espejo/",{method:"HEAD"}),flags);
 assert.equal(publicMirrorBody(head),undefined);
 assert.equal(await (await decorateFirstPartyMirror(request("/espejo/",{method:"HEAD"}),head)).text(),"");
});

test("mirror navigation coalesces focus/load/pageshow checks and does not poll permissions",async()=>{
 const {runInNewContext}=await import("node:vm");
 const code=await firstPartyClerkPreviewRoute(request("/espejo/clerk-menu-sync.js"),flags).text();
 const events={},docEvents={},timers=new Map(),intervals=new Map(),requests=[];
 let seq=0,loads=0,redirects=[],hold=false,release=null;
 const root={querySelector(){return null;},querySelectorAll(){return [];}};
 const document={readyState:"complete",hidden:false,documentElement:{lang:"es"},getElementById(){return root;},addEventListener(n,fn){docEvents[n]=fn;}};
 const clerk={isSignedIn:true,async load(){loads++;},session:{async getToken(){return "synthetic";}}};
 const observer=class{observe(){}};
 const window={Clerk:clerk,MutationObserver:observer,addEventListener(n,fn){events[n]=fn;}};
 const ctx={window,document,MutationObserver:observer,localStorage:{getItem(){return null;},setItem(){},removeItem(){}},location:{replace:p=>redirects.push(p)},Date,fetch:async p=>{requests.push(p);if(hold)await new Promise(r=>{release=r;});return new Response(JSON.stringify({profile:{role:"admin"}}));},setTimeout(fn){const i=++seq;timers.set(i,fn);return i;},clearTimeout:i=>timers.delete(i),setInterval(fn){const i=++seq;intervals.set(i,fn);return i;},clearInterval:i=>intervals.delete(i)};
 const flush=async()=>{for(const [i,f] of [...timers]){timers.delete(i);f();}await new Promise(r=>setImmediate(r));};
 runInNewContext(code,ctx);
 events.load();events.pageshow();events.focus();docEvents.visibilitychange();
 assert.equal(timers.size,1);
 await flush();assert.equal(requests.length,1);assert.equal(loads,1);
 for(const f of [...intervals.values()])f();
 assert.equal(intervals.size,0);await flush();assert.equal(requests.length,1);
 document.hidden=true;docEvents.visibilitychange();events.focus();assert.equal(timers.size,0);
 document.hidden=false;docEvents.visibilitychange();events.focus();events.pageshow();await flush();
 assert.equal(requests.length,2);
 // A delayed response from a hidden tab must not restore approval;
 // returning while it is in flight requires exactly one fresh check.
 hold=true;events.focus();await flush();assert.equal(requests.length,3);
 document.hidden=true;docEvents.visibilitychange();
 document.hidden=false;docEvents.visibilitychange();events.focus();events.pageshow();
 assert.equal(timers.size,0);hold=false;release();await new Promise(r=>setImmediate(r));
 assert.equal(timers.size,1);await flush();assert.equal(requests.length,4);
 clerk.isSignedIn=false;events.focus();await flush();
 assert.equal(requests.length,4);assert.deepEqual(redirects,["/espejo/"]);
 assert.match(code,/if\(panel\.textContent!==words\.admin\)panel\.textContent=words\.admin/);
});
