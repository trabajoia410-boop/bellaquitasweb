#!/usr/bin/env node
/* All accounts, source subjects and balances are synthetic. No external API. */
import assert from "node:assert/strict";
import {clerkOwnerClaimRoute} from "./clerk-owner-claim.js";
import {readFileSync} from "node:fs";

const origin="https://bellaquitas.fr";
const owner="user_syntheticowner1234567890";
const admin={id:"11111111-1111-4111-8111-111111111111",role:"admin",points:150,visits:3};
const other={id:"22222222-2222-4222-8222-222222222222",role:"admin",points:440,visits:7};
const adminSub="111111111111111111111",otherSub="222222222222222222222";
let links=new Map(),writes=0,reads=0,providerReads=0;
const profiles=new Map([[adminSub,admin],[otherSub,other]]);
const env={
 CLERK_OWNER_LINK_ENABLED:"yes",CLERK_JWT_ENABLED:"yes",
 CLERK_ALLOWED_ORIGIN:origin,CLERK_OWNER_USER_ID:owner,
 CLERK_SECRET_KEY:"sk_live_"+"a".repeat(35),
 DB:{
  prepare(sql){
   if(sql.includes("FROM profiles p JOIN auth_identity_links old")){
    assert.match(sql,/p.role='admin'/);
    assert.match(sql,/old.provider='google'/);
    return {bind(sub){return {async first(){reads++;return profiles.get(sub)||null;}};}};
   }
   if(sql.includes("FROM auth_clerk_links WHERE clerk_user_id=? LIMIT 1")){
    return {bind(user){return {async first(){reads++;return links.get(user)||null;}};}};
   }
   if(sql.startsWith("INSERT INTO auth_clerk_links")){
    assert.match(sql,/VALUES \(\?,\?,'google',\?,'migration_confirmed',unixepoch\(\)\)/);
    return {bind(user,id,sub){return {async run(){
     if(!profiles.has(sub)||profiles.get(sub).id!==id||links.has(user))throw Error("duplicate");
     writes++;
     links.set(user,{profile_id:id,link_method:"migration_confirmed",
      evidence_provider:"google",evidence_subject:sub,verified_at:1795320000});
     return {success:true};
    }};}};
   }
   throw Error("Unexpected SQL "+sql);
  }
 }
};
const jwt=(user=owner,fva=[0,-1])=>async()=>({
 subject:user,factorVerificationAge:fva
});
const request=(method="POST",headers={
 Origin:origin,"Sec-Fetch-Site":"same-origin"
})=>new Request(origin+"/v1/auth/clerk/claim-original",{method,headers});
const checkedGoogle=(subject=adminSub,verified=true)=>({
 id:owner,external_accounts:[{provider:"oauth_google",
 provider_user_id:subject,verification:{status:verified?"verified":"unverified"}}],
 locked:false,banned:false
});
const backend=(object=checkedGoogle())=>async(url,options)=>{
 providerReads++;
 assert.equal(url,"https://api.clerk.com/v1/users/"+owner);
 assert.equal(options.method,"GET");
 assert.equal(options.headers.Authorization,"Bearer "+env.CLERK_SECRET_KEY);
 assert.equal(options.redirect,"error");
 return new Response(JSON.stringify(object),{status:200,headers:{"Content-Type":"application/json"}});
};
const response=async(e={...env},v=jwt(),n=backend(),req=request())=>
 clerkOwnerClaimRoute(req,e,v,n);
const closedProduction=await response({...env,SITE_MODE:"production"},async()=>{throw Error("Must not verify JWT");},async()=>{throw Error("Must not contact Clerk");});
assert.equal(closedProduction.status,410);assert.equal(writes,0);assert.equal(reads,0);assert.equal(providerReads,0);
const none=await response({...env,CLERK_OWNER_LINK_ENABLED:"no"});
assert.equal(none.status,503);
assert.equal(writes,0);
assert.equal((await response(env,jwt(),backend(),request("GET"))).status,405);
assert.equal((await response(env,jwt(),backend(),request("POST",{
 Origin:"https://evil.test","Sec-Fetch-Site":"cross-site"
}))).status,403);
assert.equal((await response(env,jwt("user_foreignaccount123456789"))).status,403);
assert.equal((await response(env,jwt(owner,[8,-1]))).status,403);
assert.equal((await response(env,jwt(),backend(checkedGoogle(adminSub,false)))).status,409);
assert.equal((await response(env,jwt(),backend(checkedGoogle("9999999999999999999")))).status,403);
assert.equal((await response(env,jwt(),backend({
 ...checkedGoogle(),id:"user_impersonator123456789"
}))).status,403);
assert.equal((await response(env,jwt(),backend({
 ...checkedGoogle(),external_accounts:[checkedGoogle().external_accounts[0],
  checkedGoogle(otherSub).external_accounts[0]]
}))).status,409);
assert.equal(writes,0);
const good=await response();
assert.equal(good.status,200);
assert.deepEqual(await good.json(),{linked:true,preservedOriginalProfile:true,role:"admin"});
assert.equal(writes,1);
assert.equal((await response()).status,200,"Same verified owner is idempotent");
assert.equal(writes,1);
assert.deepEqual([admin.points,admin.visits,other.points,other.visits],[150,3,440,7],
 "Historical data and other administrators must remain intact");
links.set(owner,{profile_id:other.id,link_method:"migration_confirmed",
 evidence_provider:"google",evidence_subject:otherSub,verified_at:1795320000});
assert.equal((await response()).status,409,"Never reassign a verified owner to another profile");
assert.equal(writes,1);
assert.equal(providerReads,7,"Fetch Google external account only after valid JWT and fresh first-factor");

const src=readFileSync("cloudflare/clerk-owner-claim.js","utf8");
assert.doesNotMatch(src,/\bUPDATE\s+profiles\b|\bDELETE\s+FROM\s+profiles\b|INSERT INTO profiles/i);
assert.match(src,/old.provider_subject=\?/);
assert.match(src,/p.role='admin'/);
assert.match(src,/jwt.subject!==env.CLERK_OWNER_USER_ID/);
assert.match(src,/x.verification\?\.status==="verified"/);
console.log("PASS: owner claim requires real verified Google subject, fresh Clerk identity, no new profile, no role or points changes.");
