#!/usr/bin/env node
// Test the bundled entrypoint directly; no Cloudflare account, actual D1,
// tokens or external network. This is not a live Worker CPU attestation.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
const cfg=JSON.parse(readFileSync("cloudflare/wrangler-api-preproduccion.jsonc","utf8"));
assert.ok(process.argv[2],"Compiled module path required");
let external=0,db=0,assets=0;
globalThis.fetch=async()=>{external++;throw Error("Unexpected network");};
const env={...cfg.vars,DB:{prepare(){db++;throw Error("Unexpected D1");}},ASSETS:{fetch(){assets++;throw Error("Unexpected assets");}}};
const {default:worker}=await import(pathToFileURL(resolve(process.argv[2])).href);
assert.equal(typeof worker.fetch,"function");
const paths=["/","/acceso/","/mi-cuenta/","/mi-espacio/","/eventos/","/moments/","/entradas/","/premios/","/administracion/","/v1/auth/clerk/me","/v1/auth/clerk/exchange","/v1/auth/clerk/claim-original","/v1/auth/clerk/bootstrap-new-admin","/v1/auth/clerk/admin/step-up","/v1/admin/feature-readiness","/v1/member/overview","/__internal/providers"];
let cases=0;
for(const origin of ["https://bellaquitas.fr","https://www.bellaquitas.fr","https://private-fixture.example"]){
 for(const path of paths)for(const method of ["GET","HEAD","POST","OPTIONS"]){
  const r=await worker.fetch(new Request(origin+path,{method,headers:{Origin:"https://bellaquitas.fr"}}),env);
  assert.equal(r.status,503,origin+path+" "+method);
  assert.match(r.headers.get("cache-control"),/no-store/);
  assert.equal(r.headers.get("set-cookie"),null);
  assert.equal(r.headers.get("access-control-allow-origin"),null);
  cases++;
 }
}
for(const mode of ["production","staging"]){
 const r=await worker.fetch(new Request("https://bellaquitas.fr/v1/auth/clerk/exchange",{method:"POST"}),{...env,SITE_MODE:mode});
 assert.equal(r.status,503,"Changing SITE_MODE alone must not open access");
 cases++;
}
assert.deepEqual([external,db,assets],[0,0,0]);
console.log("OK: "+cases+" bundled private gate cases; zero network/D1/assets invocations, cookies or CORS. No live Cloudflare test.");
