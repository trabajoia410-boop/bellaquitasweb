import test from "node:test";
import assert from "node:assert/strict";
import {productionMemberRoute} from "./production-member-api.js";
import worker from "./bellaquitas-api-staging.js";
const ORIGIN="https://bellaquitas.fr",owner="user_fixtureowner123456",profile={id:"fixture-owner",name:"Fixture",role:"admin",points:999,member_code:"secret"};
const paths=["/v1/member/overview","/v1/member/events","/v1/member/moments","/v1/member/entries","/v1/member/rewards","/v1/admin/feature-readiness"];
const req=(p,o={})=>new Request(ORIGIN+p,o);
const make=({mapped=true}={})=>{
 const calls=[];
 const DB={prepare(sql){calls.push(sql);assert.match(sql,/^SELECT /);return {bind(){return {first:async()=>mapped?{ok:1}:null};},all:async()=>({results:[{name:"Evento",title:"Álbum",event_date:"2026-12-01",private_token:"never",id:"private",points:999}]})};}};
 return {calls,env:{SITE_MODE:"production",PUBLISH_APPROVED:"yes",FINAL_ORIGIN_RECONCILED:"yes",BACKUP_KEY_CUSTODIED:"yes",FREE_TIER_BILLING_VERIFIED:"yes",FREE_TIER_CPU_VERIFIED:"yes",PUBLIC_ORIGIN:ORIGIN,STAGING_MUTATIONS:"enabled",ALLOW_NEW_ACCOUNTS:"yes",EMAIL_AUTH_ENABLED:"no",EMAIL_REGISTRATION_ENABLED:"no",ADMIN_EMAIL_LINK_ENABLED:"no",SUGGESTIONS_ENABLED:"yes",CLERK_UI_ENABLED:"yes",CLERK_JWT_ENABLED:"yes",CLERK_EXCHANGE_ENABLED:"yes",CLERK_ADMIN_STEPUP_ENABLED:"yes",CLERK_ISSUER:"https://clerk.bellaquitas.fr",CLERK_ALLOWED_ORIGIN:ORIGIN,CLERK_PUBLISHABLE_KEY:"pk_live_"+Buffer.from("clerk.bellaquitas.fr$").toString("base64"),CLERK_OWNER_USER_ID:owner,CLERK_NATIVE_LOGIN_ENABLED:"yes",GOOGLE_CLIENT_ID:"fixture-google-client",GOOGLE_CLIENT_SECRET:"fixture-google-secret",RESEND_API_KEY:"fixture-resend",EMAIL_RATE_KEY:"x".repeat(48),TURNSTILE_SECRET:"fixture-turnstile",TURNSTILE_SITE_KEY:"fixture-site",RESEND_FROM:"no-reply@bellaquitas.fr",DB,ASSETS:{fetch(){}},PRODUCTION_MEMBER_API_ENABLED:"yes"}};
};
const actor=async()=>profile,member=async()=>({...profile,role:"socio"}),none=async()=>null;
test("final member API has independent feature flag and global fail-closed gate",async()=>{
 const {env,calls}=make();
 for(const p of paths){
  assert.equal(await productionMemberRoute(req(p),{...env,SITE_MODE:"staging"},actor),null);
  assert.equal((await productionMemberRoute(req(p),{...env,PRODUCTION_MEMBER_API_ENABLED:"no"},actor)).status,503);
  assert.equal((await productionMemberRoute(req(p),{...env,FREE_TIER_CPU_VERIFIED:"no"},actor)).status,503);
  assert.equal((await worker.fetch(req(p),{...env,PUBLISH_APPROVED:"no"})).status,503);
  assert.equal((await productionMemberRoute(new Request("https://pruebas.bellaquitas.fr"+p),env,actor)).status,403);
  assert.equal((await productionMemberRoute(req(p,{method:"POST"}),env,actor)).status,405);
  assert.equal((await productionMemberRoute(req(p+"?profile=other"),env,actor)).status,403);
  assert.equal((await productionMemberRoute(req(p,{headers:{"Sec-Fetch-Site":"cross-site"}}),env,actor)).status,403);
  assert.equal((await productionMemberRoute(req(p),env,none)).status,401);
 }
 assert.equal(calls.length,0);
});
test("member API only accepts mapped new owner or native account, never historic links",async()=>{
 const {env,calls}=make({mapped:false});
 const res=await productionMemberRoute(req(paths[0]),env,actor);
 assert.equal(res.status,403);
 assert.equal(calls.length,1);assert.match(calls[0],/auth_clerk_owner_admins/);assert.match(calls[0],/auth_clerk_registrations/);assert.doesNotMatch(calls[0],/auth_clerk_links|auth_identity_links/);
});
test("features are read-only, private, bounded, and unavailable until real integrations",async()=>{
 const {env,calls}=make();
 for(const p of paths.slice(0,5)){
  const res=await productionMemberRoute(req(p),env,member);
  assert.equal(res.status,200);assert.match(res.headers.get("cache-control"),/no-store/);assert.equal(res.headers.get("access-control-allow-origin"),null);assert.equal(res.headers.get("set-cookie"),null);
  const data=await res.json();assert.doesNotMatch(JSON.stringify(data),/private_token|secret|fixture-owner|"points"|"id"/);
  if(p.endsWith("entries"))assert.equal(data.salesEnabled,false);
  if(p.endsWith("rewards"))assert.equal(data.drawEnabled,false);
  if(p.endsWith("moments")){assert.equal(data.mediaAvailable,false);assert.match(calls.at(-1),/WHERE published=1/);}
  if(p.endsWith("events"))assert.match(calls.at(-1),/WHERE active=1/);
 }
 assert.ok(calls.every(x=>x.startsWith("SELECT ")));
});
test("admin feature status requires actual role and independent step-up for same actor",async()=>{
 const {env}=make();const p=paths.at(-1);
 assert.equal((await productionMemberRoute(req(p),env,member,actor)).status,403);
 assert.equal((await productionMemberRoute(req(p),env,actor,none)).status,403);
 assert.equal((await productionMemberRoute(req(p),env,actor,async()=>({...profile,id:"other"}))).status,403);
 const res=await productionMemberRoute(req(p),env,actor,actor);
 assert.equal(res.status,200);assert.equal((await res.json()).configurationWritable,false);
});
test("new API real router: unauthenticated requests cannot read mapped profiles",async()=>{
 const {env,calls}=make();
 const res=await worker.fetch(req(paths[0]),env);
 assert.equal(res.status,401);assert.equal(calls.length,0);
});
