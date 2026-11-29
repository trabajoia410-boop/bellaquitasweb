#!/usr/bin/env node
/**
 * Planificador PURO/offline de vinculación Google antigua -> Clerk.
 * Acepta datos ya verificados de D1 (auth_identity_links) y registros Clerk
 * consultados por Backend API desde una fuente autorizada.
 * Nunca enlazar por email, nombre, role, points, ni solo por external_id.
 * No escribe en D1/Clerk y no imprime identidades reales.
 */
import assert from "node:assert/strict";
export function planClerkVerifiedLinks({originalGoogleLinks,clerkUsers}){
 assert.ok(Array.isArray(originalGoogleLinks)&&Array.isArray(clerkUsers));
 const source=new Map();
 const originalProfileIds=new Set();
 for(const row of originalGoogleLinks){
  assert.equal(row.provider,"google");
  assert.match(row.provider_subject||"",/^[0-9]{1,64}$/);
  assert.match(row.profile_id||"",/^[0-9a-f-]{36}$/i);
  assert.ok(!source.has(row.provider_subject),"Google subject repetido en origen");
  assert.ok(!originalProfileIds.has(row.profile_id),"Perfil original con dos Google");
  source.set(row.provider_subject,row.profile_id);
  originalProfileIds.add(row.profile_id);
 }
 const matched=[],clerkSeen=new Set(),profileSeen=new Set(),unknown=[];
 for(const person of clerkUsers){
  assert.match(person.id||"",/^user_[A-Za-z0-9]{10,128}$/);
  assert.ok(!clerkSeen.has(person.id),"Clerk user duplicado");
  clerkSeen.add(person.id);
  const providers=(person.externalAccounts??person.external_accounts??[]);
  assert.ok(Array.isArray(providers));
  const google=providers.filter(x=>(x.provider==="google"||x.provider==="oauth_google")&&
    x.verification?.status==="verified"&&
    typeof (x.providerUserId??x.provider_user_id)==="string");
  if(google.length>1)throw Error("Cuenta Clerk con varias identidades Google verificadas");
  if(google.length===0){unknown.push("sin-google-verificado");continue;}
  // Clerk Backend API sends provider_user_id; SDK-derived test fixtures may
  // use providerUserId. Both require verification and exact Google subject.
  const subject=google[0].providerUserId??google[0].provider_user_id;
  if(!/^[0-9]{1,64}$/.test(subject))throw Error("Google subject Clerk inválido");
  const profileId=source.get(subject);
  if(!profileId){unknown.push("nuevo-usuario");continue;}
  if(profileSeen.has(profileId))throw Error("Dos usuarios Clerk para un perfil antiguo");
  profileSeen.add(profileId);
  matched.push(Object.freeze({
   clerkUserId:person.id,profileId,method:"migration_confirmed",
   evidenceProvider:"google",evidenceSubject:subject,
   verifiedAtRequiredAtInsertion:true
  }));
 }
 const pending=originalGoogleLinks.length-matched.length;
 assert.ok(pending>=0);
 return Object.freeze({
  // "complete" only describes the original Google cohort. Bellaquitas also
  // has a seventh independently verified EMAIL profile which this planner
  // deliberately cannot match just by email or by an external_id claim.
  complete:pending===0&&unknown.length===0,
  googleCohortComplete:pending===0&&unknown.length===0,
  fullCutoverReady:false, // Separate email proof, final source delta and QA required.
  originalEmailProfileRequiresIndependentProof:true,
  dryRun:true,links:matched,originalGoogleAccounts:originalGoogleLinks.length,
  clerkUsers:clerkUsers.length,verifiedGoogleMatches:matched.length,
  pendingOriginal:pending,unlinkedClerkUsers:unknown.length,
  adminApproved:false,productionWriteAuthorized:false,
  note:"Solo emparejamiento de subject OAuth Google verificado; no corresponde por email ni transfiere sesiones/puntos."});
}


// ÚNICO plan de incorporación autorizado para la fase 6: los DOS
// administradores originales Google. Los 5 perfiles no administradores
// permanecen intactos en D1 pero NO obtienen cuentas ni sesiones Clerk.
// Este método jamás crea usuarios ni firma que la migración esté terminada.
export function planClerkAdminLinks({originalAdminGoogleLinks,clerkUsers}){
 assert.ok(Array.isArray(originalAdminGoogleLinks));
 assert.equal(originalAdminGoogleLinks.length,2,
  "Clerk exige exactamente las dos identidades administradoras originales");
 assert.ok(originalAdminGoogleLinks.every(x=>x.role==="admin"&&x.provider==="google"),
  "Los dos perfiles deben constar como administradores con identidad Google original");
 const plan=planClerkVerifiedLinks({
  originalGoogleLinks:originalAdminGoogleLinks,clerkUsers
 });
 return Object.freeze({
  ...plan,
  migrationScope:"two-admins-only",
  expectedClerkAccounts:2,
  historicalNonAdminProfilesPreserved:true,
  nonAdminClerkAccessAuthorized:false,
  verifiedAdminGoogleMatches:plan.verifiedGoogleMatches,
  pendingAdminAccounts:plan.pendingOriginal,
  adminCohortComplete:plan.complete&&plan.verifiedGoogleMatches===2,
  // La creación/consentimiento de cuentas y prueba real de acceso son
  // comprobaciones externas al planificador. No otorgar roles por correo.
  fullCutoverReady:false,
  productionWriteAuthorized:false,
  note:"Únicamente dos admin Google, coincidencia de subject OAuth verificado. Otros perfiles no se migran a Clerk ni se eliminan de D1."
 });
}
