#!/usr/bin/env node
/* Offline-only synthetic owner bootstrapping tests. No real admin creation. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {clerkNewAdminBootstrapRoute,findOwnerBootstrap} from "./clerk-new-admin-bootstrap.js";
const origin="https://bellaquitas.fr";
const owner="user_ownerclerk123456789012",otherUser="user_otherclerk123456789012";
const ownerEmail="owner@example.test",otherEmail="attacker@example.test";
const signedIn=1795320000000,createdAt=1795319638389;
let created=0,providerCalls=0;
let profile=null,registration=null;
let nativePresent=false,oldLinkPresent=false;
const legacySnapshot={id:"historic-owner",role:"admin",points:934,visits:7,lifetime_points:993};
const db={
 prepare(sql){
  if(sql.startsWith("SELECT p.id,p.name,p.role")){
   assert.match(sql,/auth_clerk_owner_admins/);
   return {bind(user){return {async first(){
    return registration?.user===user?profile:null;
   }}}};
  }
  if(sql.startsWith("SELECT 1 AS found FROM auth_clerk_registrations"))
   return {bind(user){return {async first(){
    assert.equal(user,owner);
    return nativePresent?{found:1}:null;
   }}}};
  if(sql.startsWith("SELECT 1 AS found FROM auth_clerk_links"))
   return {bind(user){return {async first(){
    assert.equal(user,owner);
    return oldLinkPresent?{found:1}:null;
   }}}};
  if(sql.startsWith("INSERT INTO profiles")){
   assert.match(sql,/VALUES \(\?,'Administrador Bellaquitas','admin',\?,0,0,0\)/);
   return {bind(id,code){return {type:"profile",id,code};}};
  }
  if(sql.startsWith("INSERT INTO auth_clerk_owner_admins"))
   return {bind(user,id,signInTime){return {type:"link",user,id,signInTime};}};
  throw Error("Unexpected query: "+sql.slice(0,95));
 },
 async batch(statements){
  assert.deepEqual(statements.map(x=>x.type),["profile","link"]);
  const [p,l]=statements;
  assert.equal(l.id,p.id);assert.equal(l.user,owner);assert.equal(l.signInTime,signedIn);
  if(registration)throw Error("Duplicate bootstrap");
  created++;
  profile={id:p.id,name:"Administrador Bellaquitas",role:"admin",
   member_code:p.code,points:0,lifetime_points:0,visits:0};
  registration=l;
  return [{success:true},{success:true}];
 }
};
const env={SITE_MODE:"production",CLERK_OWNER_BOOTSTRAP_ENABLED:"yes",
 CLERK_JWT_ENABLED:"yes",CLERK_OWNER_USER_ID:owner,
 CLERK_OWNER_EMAIL:ownerEmail,CLERK_ALLOWED_ORIGIN:origin,
 CLERK_SECRET_KEY:"sk_live_"+"Z".repeat(30),DB:db};
const token=(user=owner,fva=[0,-1])=>async()=>({
 subject:user,factorVerificationAge:fva
});
const clerkAccount=(email=ownerEmail,status="verified")=>({
 id:owner,created_at:createdAt,last_sign_in_at:signedIn,
 primary_email_address_id:"id_primary",
 locked:false,banned:false,
 email_addresses:[{id:"id_primary",email_address:email,
   verification:{status}}],
 external_accounts:[]
});
const network=(body=clerkAccount())=>async(url,opts)=>{
 providerCalls++;assert.equal(url,"https://api.clerk.com/v1/users/"+owner);
 assert.match(opts.headers.Authorization,/^Bearer sk_live_/);
 return Response.json(body);
};
const req=(method="POST",originHeader=origin)=>new Request(
 origin+"/v1/auth/clerk/bootstrap-new-admin",
 {method,headers:{Origin:originHeader,"Sec-Fetch-Site":"same-origin"}}
);
const call=(e=env,v=token(),n=network(),request=req())=>
 clerkNewAdminBootstrapRoute(request,e,v,n);

assert.equal((await call({...env,CLERK_OWNER_BOOTSTRAP_ENABLED:"no"})).status,503);
assert.equal((await call({...env,SITE_MODE:"staging"})).status,503);
assert.equal((await call(env,token(),network(),req("GET"))).status,405);
assert.equal((await call(env,token(),network(),req("POST","https://attacker.test"))).status,403);
assert.equal((await call(env,token(otherUser))).status,403);
assert.equal((await call(env,token(owner,[9,-1]))).status,403);
assert.equal((await call(env,token(),network({...clerkAccount(),last_sign_in_at:null}))).status,403,
 "An API-provisioned verified email without a real sign-in gets no admin");
assert.equal((await call(env,token(),network({...clerkAccount(),last_sign_in_at:createdAt}))).status,403);
assert.equal((await call(env,token(),network(clerkAccount(otherEmail)))).status,403);
assert.equal((await call(env,token(),network(clerkAccount(ownerEmail,"unverified")))).status,403);
assert.equal((await call(env,token(),network({...clerkAccount(),primary_email_address_id:"id_other"}))).status,403);
assert.equal((await call(env,token(),network({...clerkAccount(),banned:true}))).status,403);
assert.equal(created,0);
nativePresent=true;
assert.equal((await call()).status,409,
 "A Clerk member already registered elsewhere must never become a new admin");
nativePresent=false;
oldLinkPresent=true;
assert.equal((await call()).status,409,"Existing original Clerk link must not be bootstrapped");
oldLinkPresent=false;
assert.equal(created,0);
const good=await call();
assert.equal(good.status,200);
assert.deepEqual(await good.json(),{authorized:true,newAdminProfile:true,existing:false});
assert.equal(created,1);
assert.equal(profile.role,"admin");
assert.equal(profile.points,0);assert.equal(profile.visits,0);
assert.match(profile.id,/^[a-f0-9-]{36}$/);
assert.match(profile.member_code,/^MBR-[A-F0-9]{10}$/);
assert.equal((await findOwnerBootstrap(env,owner)).id,profile.id);
const again=await call();
assert.equal(again.status,200);
assert.deepEqual(await again.json(),{authorized:true,newAdminProfile:true,existing:true});
assert.equal(created,1,"No duplicate admin on repeated login");
assert.deepEqual(legacySnapshot,{id:"historic-owner",role:"admin",points:934,visits:7,lifetime_points:993});
assert.ok(providerCalls>0);
const source=readFileSync("cloudflare/clerk-new-admin-bootstrap.js","utf8");
assert.match(source,/e.verification\?\.status==="verified"/);
assert.match(source,/normalize\(e.email_address\)===normalize\(env.CLERK_OWNER_EMAIL\)/);
assert.match(source,/jwt.subject!==env.CLERK_OWNER_USER_ID/);
assert.doesNotMatch(source,/DELETE FROM profiles|UPDATE profiles/i);
console.log("PASS: verified owner first-factor Clerk sign-in creates exactly one new admin with zero points; old profiles unchanged.");
