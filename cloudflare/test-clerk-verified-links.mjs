#!/usr/bin/env node
import assert from "node:assert/strict";
import {planClerkVerifiedLinks,planClerkAdminLinks} from "./plan-clerk-verified-links.mjs";
const uuid=x=>"00000000-0000-4000-8000-"+String(x).padStart(12,"0");
const original=Array.from({length:6},(_,i)=>({
 provider:"google",provider_subject:String(1000000000000+i),profile_id:uuid(i+1)
}));
const users=original.map((x,i)=>({
 id:"user_"+String(i+1).repeat(20),
 emailAddresses:[{emailAddress:"possible-duplicate@example.test"}],
 externalAccounts:[{provider:"google",providerUserId:x.provider_subject,verification:{status:"verified"}}]
}));
const actual=planClerkVerifiedLinks({originalGoogleLinks:original,clerkUsers:users});
assert.equal(actual.complete,true);
assert.equal(actual.googleCohortComplete,true);
assert.equal(actual.fullCutoverReady,false,
 "Seis Google no son las siete cuentas ni certifican el delta final de origen");
assert.equal(actual.originalEmailProfileRequiresIndependentProof,true);
assert.equal(actual.verifiedGoogleMatches,6);
const rawClerkApiUsers=users.map(x=>({
 id:x.id,email_addresses:[{email_address:"untrusted@example.test"}],
 external_accounts:[{
  provider:"oauth_google",
  provider_user_id:x.externalAccounts[0].providerUserId,
  verification:{status:"verified"}
 }]
}));
const rawPlan=planClerkVerifiedLinks({originalGoogleLinks:original,clerkUsers:rawClerkApiUsers});
assert.equal(rawPlan.complete,true,
 "La API real Clerk external_accounts.provider_user_id debe vincular por subject");
assert.equal(rawPlan.verifiedGoogleMatches,6);
const rawNotVerified=structuredClone(rawClerkApiUsers);
rawNotVerified[0].external_accounts[0].verification.status="unverified";
assert.equal(planClerkVerifiedLinks({originalGoogleLinks:original,clerkUsers:rawNotVerified}).verifiedGoogleMatches,5);
assert.equal(actual.pendingOriginal,0);
assert.equal(actual.dryRun,true);
assert.equal(actual.productionWriteAuthorized,false);
assert.equal(actual.adminApproved,false);
assert.equal(actual.links.length,6);
assert.ok(actual.links.every((x,i)=>x.evidenceProvider==="google" &&
 x.evidenceSubject===original[i].provider_subject &&
 x.verifiedAtRequiredAtInsertion===true),
 "Guardar la evidencia original de Google en el plan de enlace Clerk");

assert.deepEqual(actual.links.map(x=>x.profileId),original.map(x=>x.profile_id));
const noUsers=planClerkVerifiedLinks({originalGoogleLinks:original,clerkUsers:[]});
assert.equal(noUsers.pendingOriginal,6);
assert.equal(noUsers.complete,false);
const emailOnly=users.map(x=>({id:x.id,emailAddresses:x.emailAddresses,externalAccounts:[]}));
assert.equal(planClerkVerifiedLinks({originalGoogleLinks:original,clerkUsers:emailOnly}).verifiedGoogleMatches,0,
 "Coincidencia de email no puede dar puntos de perfiles antiguos");
assert.equal(planClerkVerifiedLinks({originalGoogleLinks:original,clerkUsers:[{
 id:users[0].id,externalAccounts:[{provider:"google",providerUserId:original[0].provider_subject,verification:{status:"unverified"}}]
}]}).verifiedGoogleMatches,0,"Un enlace no verificado nunca autoriza perfil");
assert.throws(()=>planClerkVerifiedLinks({originalGoogleLinks:original,
 clerkUsers:[users[0],{...users[0],id:"user_otherclerkid12345"}]}),/Dos usuarios Clerk/);
assert.throws(()=>planClerkVerifiedLinks({originalGoogleLinks:original,
 clerkUsers:[users[0],users[0]]}),/duplicado/);
assert.throws(()=>planClerkVerifiedLinks({originalGoogleLinks:[...original,original[0]],
 clerkUsers:users}),/repetido/);
assert.throws(()=>planClerkVerifiedLinks({originalGoogleLinks:original,
 clerkUsers:[{id:"user_malformed4567890",externalAccounts:[
 {provider:"google",providerUserId:original[0].provider_subject,verification:{status:"verified"}},
 {provider:"google",providerUserId:original[1].provider_subject,verification:{status:"verified"}}
 ]}]}),/varias identidades/);
console.log("PASS: 6 Google original->Clerk por providerUserId exacto, 0 enlaces por email; rechaza suplantación y duplicados sin escritura.");


const twoAdmins=original.slice(0,2).map(x=>({...x,role:"admin"}));
const adminUsers=users.slice(0,2);
const adminOnly=planClerkAdminLinks({
 originalAdminGoogleLinks:twoAdmins,clerkUsers:adminUsers
});
assert.equal(adminOnly.migrationScope,"two-admins-only");
assert.equal(adminOnly.expectedClerkAccounts,2);
assert.equal(adminOnly.verifiedAdminGoogleMatches,2);
assert.equal(adminOnly.pendingAdminAccounts,0);
assert.equal(adminOnly.adminCohortComplete,true);
assert.equal(adminOnly.fullCutoverReady,false);
assert.equal(adminOnly.productionWriteAuthorized,false);
assert.equal(adminOnly.nonAdminClerkAccessAuthorized,false);
assert.equal(adminOnly.historicalNonAdminProfilesPreserved,true);
assert.equal(adminOnly.links.length,2);
const noAdmins=planClerkAdminLinks({originalAdminGoogleLinks:twoAdmins,clerkUsers:[]});
assert.equal(noAdmins.pendingAdminAccounts,2);
assert.equal(noAdmins.adminCohortComplete,false);
// Cuentas ajenas, aunque tengan Google comprobado, NO se crean ni enlazan.
const extraMembers=planClerkAdminLinks({
 originalAdminGoogleLinks:twoAdmins,clerkUsers:users
});
assert.equal(extraMembers.adminCohortComplete,false);
assert.equal(extraMembers.unlinkedClerkUsers,4);
assert.throws(()=>planClerkAdminLinks({originalAdminGoogleLinks:[
 ...twoAdmins,{...original[2],role:"socio"}
],clerkUsers:[]}),/exactamente las dos/);
assert.throws(()=>planClerkAdminLinks({originalAdminGoogleLinks:[
 twoAdmins[0],{...twoAdmins[1],role:"socio"}
],clerkUsers:[]}),/administradores/);
assert.equal(planClerkAdminLinks({
 originalAdminGoogleLinks:twoAdmins,
 clerkUsers:adminUsers.map(u=>({...u,externalAccounts:[]}))
}).verifiedAdminGoogleMatches,0,
 "No activar cuentas administradoras únicamente por dirección de correo");
console.log("PASS: Clerk solamente para los dos administradores Google originales, 0 socios, sin escrituras.");
