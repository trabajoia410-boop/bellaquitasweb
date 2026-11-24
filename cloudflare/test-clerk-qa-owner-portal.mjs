import test from "node:test";
import assert from "node:assert/strict";
import {qaOwnerPortalRoute} from "./clerk-qa-owner-portal.js";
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
  async first(){calls.push({sql,args,method:"first"});if(sql.includes("COUNT(*)"))return {n:0};return profile;},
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
 for(const p of ["/mi-cuenta/","/administracion/"]){
  const r=await qaOwnerPortalRoute(request(p),env,signed);
  assert.equal(r.status,200);
  assert.match(r.headers.get("content-security-policy"),/nonce-/);
  assert.match(r.headers.get("x-robots-tag"),/noindex/);
  const html=await r.text();
  assert.match(html,/Puntos de prueba|Mi cuenta Bellaquitas/);
  assert.match(html,/clerk\.bellaquitas\.fr/);
  assert.match(html,/id="member-qr"/);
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
