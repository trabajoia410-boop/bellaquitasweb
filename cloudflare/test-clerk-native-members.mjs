#!/usr/bin/env node
/* Zero-network tests.  All identities and balances are SYNTHETIC. */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {findNativeClerkMember,selfRegisterClerkMember} from "./clerk-native-members.js";

const owner="user_ownerexample12345",newUser="user_futuremember123456789";
const rows=new Map();
let batchCalls=0,writes=0;
let originalOwnerLinked=true,newOwnerBootstrapped=false;
const db={
 prepare(sql){
  if(sql.startsWith("SELECT p.id,p.name,p.role"))return {bind(id){
   return {first:async()=>rows.get(id)||null};
  }};
  if(sql.includes("FROM auth_clerk_links")&&sql.startsWith("SELECT 1"))
   return {bind(id){return {first:async()=>id===owner&&originalOwnerLinked?{present:1}:null};}};
  if(sql.startsWith("SELECT 1")&&sql.includes("FROM auth_clerk_owner_admins"))
   return {bind(id){return {first:async()=>id===owner&&newOwnerBootstrapped?{verified:1}:null};}};
  if(sql.startsWith("INSERT INTO profiles"))return {bind(id,code){
   assert.match(sql,/VALUES \(\?,'Socio Bellaquitas','socio',\?,0,0,0\)/);
   return {type:"profile",id,code};
  }};
  if(sql.startsWith("INSERT INTO auth_clerk_registrations"))return {bind(id,profileId){
   return {type:"link",id,profileId};
  }};
  throw Error("Unexpected SQL: "+sql.slice(0,90));
 },
 async batch(queries){
  batchCalls++;
  assert.equal(queries.length,2,"Atomic 2-query D1 batch required");
  assert.deepEqual(queries.map(x=>x.type),["profile","link"]);
  const [p,link]=queries;
  assert.equal(link.profileId,p.id);
  assert.match(p.id,/^[a-f0-9-]{36}$/);
  assert.match(p.code,/^MBR-[A-F0-9]{10}$/);
  if(rows.has(link.id))throw Error("duplicate Clerk identity");
  rows.set(link.id,{id:p.id,name:"Socio Bellaquitas",role:"socio",member_code:p.code,
    points:0,lifetime_points:0,visits:0});
  writes++;
  return [{success:true},{success:true}];
 }
};
const env={DB:db,CLERK_NATIVE_LOGIN_ENABLED:"yes",
  CLERK_SELF_SIGNUP_ENABLED:"yes",CLERK_OWNER_GOOGLE_BOUND:"yes",
  CLERK_OWNER_USER_ID:owner};
const noFlags=[
 {...env,CLERK_NATIVE_LOGIN_ENABLED:"no"},
 {...env,CLERK_SELF_SIGNUP_ENABLED:"no"},
 {...env,CLERK_OWNER_GOOGLE_BOUND:"no"},
 {...env,CLERK_OWNER_USER_ID:""},
 {...env,CLERK_OWNER_USER_ID:"user_otherowner123456789"},
 {DB:db}
];
for(const e of noFlags)assert.equal(await selfRegisterClerkMember(e,newUser),null);
assert.equal(writes,0,"Signups stay off by default");
assert.equal(await selfRegisterClerkMember(env,owner),null,
 "Existing original owner link must not create a second profile");
assert.equal(await selfRegisterClerkMember(env,"invalid"),null);
assert.equal(writes,0);
const member=await selfRegisterClerkMember(env,newUser);
assert.equal(member.role,"socio");
assert.equal(member.points,0);
assert.equal(member.lifetime_points,0);
assert.equal(member.visits,0);
assert.equal(member.name,"Socio Bellaquitas");
assert.equal(batchCalls,1);
assert.equal(writes,1);
assert.deepEqual(await findNativeClerkMember({DB:db},newUser),member);
assert.deepEqual(await selfRegisterClerkMember(env,newUser),member);
assert.equal(batchCalls,1,"User can enroll only once");
rows.get(newUser).role="admin"; // Only the protected admin panel may do this in the real app.
assert.equal((await findNativeClerkMember({DB:db},newUser)).role,"admin",
 "Roles are sourced from D1, not Clerk JWT claims or email");
assert.equal(batchCalls,1);

// Same member registration flow works after a NEW owner admin was created
// through a genuinely verified Clerk first-factor sign-in.
originalOwnerLinked=false;
newOwnerBootstrapped=true;
const newAdminEnv={...env,CLERK_OWNER_GOOGLE_BOUND:"no",
 CLERK_OWNER_AUTH_CONFIRMED:"yes"};
const freshUser="user_othernewmember987654321";
const fresh=await selfRegisterClerkMember(newAdminEnv,freshUser);
assert.equal(fresh.role,"socio");
assert.equal(fresh.points,0);
assert.equal(batchCalls,2);
assert.equal(writes,2);
assert.equal(await selfRegisterClerkMember(
 {...newAdminEnv,CLERK_OWNER_AUTH_CONFIRMED:"no"},
 "user_blockednewmember1234567"),null);

// In production, a historical owner proof cannot enable enrollment.
originalOwnerLinked=true;newOwnerBootstrapped=false;
const prod={...newAdminEnv,SITE_MODE:"production"};
assert.equal(await selfRegisterClerkMember({...prod,CLERK_OWNER_AUTH_CONFIRMED:"no",CLERK_OWNER_GOOGLE_BOUND:"yes"},"user_productionfixture12345"),null);
assert.equal(await selfRegisterClerkMember(prod,"user_productionfixture12345"),null);
assert.equal(writes,2);
newOwnerBootstrapped=true;
const prodMember=await selfRegisterClerkMember(prod,"user_productionfixture12345");
assert.equal(prodMember.role,"socio");assert.equal(prodMember.points,0);assert.equal(writes,3);
const sql=readFileSync("cloudflare/migrations/0010-clerk-new-members.sql","utf8");
assert.match(sql,/auth_clerk_registrations/);
assert.match(sql,/role='socio'/);
assert.match(sql,/ON DELETE RESTRICT/);
assert.doesNotMatch(sql,/\bDELETE\s+FROM\s+profiles\b|\bUPDATE\s+profiles\b/i);
const bridge=readFileSync("cloudflare/clerk-auth-bridge.js","utf8");
const exchange=readFileSync("cloudflare/clerk-session-exchange.js","utf8");
assert.match(bridge,/findNativeClerkMember\(env,identity.subject\)/);
assert.match(exchange,/findNativeClerkMember\(env,jwt.subject\)/);
assert.match(exchange,/selfRegisterClerkMember\(env,jwt.subject\)/);
assert.match(exchange,/!record&&!isAdminStepUp/,
 "Step-up must never trigger a new member registration");
console.log("PASS: signup feature OFF by default, one socio/0 points, atomic D1, no owner duplicate, roles only from D1.");
