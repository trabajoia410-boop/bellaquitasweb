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
 "account-mobile-menu.js","/nueva/demo.js","Clerk","side-group",
 "mobile-appbar"]){
 assert.ok(html.includes(marker),"Missing new preview marker "+marker);
}
assert.match(html,/<iframe[^>]+id="bf-real-web-preview"/);
assert.ok(html.includes('src="/espejo/?admin_embed=1&bf_preview_guest=1#/"'),"The full-site frame must not resume legacy sessions");
assert.match(html,/Portada original con vídeos/);
assert.match(html,/Mi cuenta · Nueva interfaz/);
assert.match(html,/href="\/__qa\/clerk\/"/,"Clerk development login must be reachable from the preview");
assert.match(html,/Acceso Clerk/,"Clerk entry must be visible on the original cover");
assert.match(html,/body class="bf-preview-home"/);
assert.match(html,/bf-return-home/);
assert.match(res.headers.get("Content-Security-Policy"),/frame-src 'self'/);
const mirrorJs=readFileSync("cloudflare/web-mirror.js","utf8");
assert.ok(mirrorJs.includes("bf_preview_guest"),"The visual mirror must have guest-only session bypass");
const mirror=readFileSync("cloudflare/mirror-snapshot.js","utf8");
assert.match(mirror,/bellaquitas%20fiesta%20portada%20movil\.mp4/i,"Original mobile hero video exists");
assert.match(mirror,/bell.*fondo\.mp4/i,"Original second/background video exists");
assert.ok(html.includes('href="/espejo/styles.css"'),"The new account UI must reuse the original design stylesheet");
assert.doesNotMatch(html,/api\.clerk\.com|sk_live_|access_token|supabase\.co|\/v1\/rewards\/|sendBeacon|localStorage/);
const script=await get("/nueva/demo.js");
assert.equal(script.status,200);
assert.match(script.headers.get("Content-Type"),/javascript/);
const js=await script.text();
for(const route of ["/mi-espacio","/tarjeta","/premios","/panel","/editor","/puerta"]){
 assert.ok(js.includes(route),"Missing preview section "+route);
}
for(const asset of ["tarjeta-conejita-frente.webp","tarjeta-qr-dorso.webp"]){
 assert.ok(js.includes("/espejo/assets/"+asset), "Missing real loyalty card image: "+asset);
}
assert.ok(js.includes("loyalty-profile"),"Must render the same original loyalty card markup");
assert.ok(js.includes("loyalty-summary"),"Must show loyalty balance, visits and tier UI");
assert.ok(js.includes("Puntos disponibles"),"Must preserve the old points system until authenticated cutover");
assert.ok(js.includes('data-action=\\"loyalty-face\\"'),"Original front/back flip should be interactive");
assert.ok(js.includes("Tu saldo aparecerá"),"Never invent a member points balance in visual QA");
const mediaManifest=readFileSync("cloudflare/site-media-manifest.js","utf8");
for(const asset of ["tarjeta-conejita-frente.webp","tarjeta-qr-dorso.webp"]){
 assert.ok(mediaManifest.includes(asset),"Real card asset absent from Cloudflare mirror allowlist");
}
assert.match(js,/routeFromIframe/);
assert.ok(js.includes('location.assign("/__qa/clerk/")'),"Legacy sign-in in the iframe must redirect to Clerk development QA");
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
