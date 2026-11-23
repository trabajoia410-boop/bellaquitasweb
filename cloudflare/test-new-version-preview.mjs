#!/usr/bin/env node
/* Read-only visual QA. No network, accounts, tokens, external data or DB. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {newVersionPreviewRoute} from "./new-version-preview.js";
const base="https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev";
const env={SITE_MODE:"staging",STAGING_MUTATIONS:"disabled",ALLOW_NEW_ACCOUNTS:"no"};
async function get(path="/nueva/",e=env,method="GET",host=base){
 return newVersionPreviewRoute(new Request(host+path,{method}),e);
}
const res=await get();
assert.equal(res.status,200);
assert.equal(res.headers.get("Cache-Control"),"no-store, max-age=0");
assert.equal(res.headers.get("X-Robots-Tag"),"noindex,nofollow");
assert.match(res.headers.get("Content-Security-Policy"),/connect-src 'none'/);
const html=await res.text();
for(const marker of ["NUEVA VERSIÓN","Mi cuenta","Panel administrador",
 "account-mobile-menu.js","/nueva/demo.js","Clerk real","side-group",
 "mobile-appbar"]){
 assert.ok(html.includes(marker),"Missing new preview marker "+marker);
}
assert.match(html,/<iframe[^>]+id="bf-real-web-preview"/);
assert.match(html,/src="\/espejo\/\?admin_embed=1#\/"/);
assert.match(html,/Portada original con vídeos/);
assert.match(html,/Mi cuenta · Nueva interfaz/);
assert.match(html,/body class="bf-preview-home"/);
assert.match(html,/bf-return-home/);
assert.match(res.headers.get("Content-Security-Policy"),/frame-src 'self'/);
const mirror=readFileSync("cloudflare/mirror-snapshot.js","utf8");
assert.match(mirror,/bellaquitas%20fiesta%20portada%20movil\.mp4/i,"Original mobile hero video exists");
assert.match(mirror,/bell.*fondo\.mp4/i,"Original second/background video exists");
assert.doesNotMatch(html,/api\.clerk\.com|sk_live_|access_token|supabase\.co|\/v1\/rewards\/|sendBeacon|localStorage/);
const script=await get("/nueva/demo.js");
assert.equal(script.status,200);
assert.match(script.headers.get("Content-Type"),/javascript/);
const js=await script.text();
for(const route of ["/mi-espacio","/tarjeta","/premios","/panel","/editor","/puerta"]){
 assert.ok(js.includes(route),"Missing preview section "+route);
}
assert.match(js,/routeFromIframe/);
assert.match(js,/frame\.contentDocument/);
assert.match(js,/hashchange/);
assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|localStorage|sessionStorage|document\.cookie|postMessage|\/v1\/auth/);
assert.equal((await get("/nueva",env)).status,308);
assert.equal((await get("/nueva/",{...env,SITE_MODE:"production"})).status,404);
assert.equal((await get("/nueva/",{...env,STAGING_MUTATIONS:"enabled"})).status,404);
assert.equal((await get("/nueva/",{...env,ALLOW_NEW_ACCOUNTS:"yes"})).status,404);
assert.equal((await get("/nueva/",env,"POST")).status,405);
assert.equal((await get("/nueva/",env,"HEAD")).status,200);
assert.equal((await get("/nueva/",env,"GET","https://bellaquitas.fr")).status,404);
assert.equal(await get("/espejo/"),null,"Historical mirror remains independent");
const router=readFileSync("cloudflare/bellaquitas-api-staging.js","utf8");
assert.match(router,/newVersionPreviewRoute\(request, env\)/);
const drawer=readFileSync("account-mobile-menu.js","utf8");
assert.match(drawer,/bf-account-menu-tab/);
assert.match(drawer,/touchend/);
console.log("PASS: /nueva/ is isolated, interactive mobile drawer preview, no auth or real data, disabled in production.");
