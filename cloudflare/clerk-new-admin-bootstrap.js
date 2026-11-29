/**
 * Explicit owner bootstrap, not historical-account recovery.
 * The initial Clerk account was seeded via API with an email marked verified;
 * that flag alone NEVER proves control and NEVER grants administrator access.
 *
 * Before creating a new admin D1 profile, require a real recently verified
 * Clerk JWT, a subsequent real Clerk sign-in (email code or Google), and
 * a matching primary email on the single pinned Clerk owner account.
 *
 * All old profiles, balances and Google mappings are left completely intact.
 * No route is publicly enabled until Cloudflare production release approval.
 */
import {verifyClerkJwt} from "./clerk-auth-bridge.js";
import {readBoundedJson} from "./clerk-owner-claim.js";

const HEAD={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private",
 "X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff"};
const reply=(value,status)=>new Response(JSON.stringify(value),{status,headers:HEAD});
const USER=/^user_[A-Za-z0-9]{10,128}$/;
const EMAIL=/^[A-Za-z0-9.!#$%&'*+\/?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const normalize=s=>typeof s==="string"?s.trim().toLowerCase():"";

export async function findOwnerBootstrap(env,userId){
 if(!USER.test(userId||"")||typeof env.DB?.prepare!=="function")return null;
 return env.DB.prepare(
  "SELECT p.id,p.name,p.role,p.member_code,p.points,p.lifetime_points,p.visits "+
  "FROM auth_clerk_owner_admins b JOIN profiles p ON p.id=b.profile_id "+
  "WHERE b.clerk_user_id=? "+(env.SITE_MODE==="production"?
   "AND b.evidence_type='clerk_recent_verified_session' AND b.signed_in_at_ms>0 AND p.role='admin' ":"")+"LIMIT 1"
 ).bind(userId).first();
}

export async function clerkNewAdminBootstrapRoute(
 request,env,verifyJwt=verifyClerkJwt,network=fetch){
 const url=new URL(request.url);
 if(url.pathname!=="/v1/auth/clerk/bootstrap-new-admin")return null;
 if(request.method!=="POST")return reply({error:"Método no permitido"},405);
 if(env?.SITE_MODE!=="production"||
    env.CLERK_OWNER_BOOTSTRAP_ENABLED!=="yes"||
    env.CLERK_JWT_ENABLED!=="yes"||
    !USER.test(env.CLERK_OWNER_USER_ID||"")||
    !EMAIL.test(env.CLERK_OWNER_EMAIL||"")||
    !/^sk_live_[A-Za-z0-9_-]{15,500}$/.test(env.CLERK_SECRET_KEY||"")||
    typeof env.DB?.prepare!=="function"||
    typeof env.DB?.batch!=="function")
  return reply({error:"Alta de administrador todavía no habilitada"},503);
 if(url.origin!==env.CLERK_ALLOWED_ORIGIN||
    request.headers.get("Origin")!==env.CLERK_ALLOWED_ORIGIN||
    request.headers.get("Sec-Fetch-Site")!=="same-origin")
  return reply({error:"Origen no autorizado"},403);
 const jwt=await verifyJwt(request,env);
 if(!jwt||jwt.subject!==env.CLERK_OWNER_USER_ID)
  return reply({error:"Esta cuenta no está autorizada para la primera administración"},403);
 const fva=jwt.factorVerificationAge;
 if(!Array.isArray(fva)||fva.length!==2||
    !Number.isSafeInteger(fva[0])||fva[0]<0||fva[0]>2)
  return reply({error:"Debes verificar tu sesión antes de activar la administración"},403);
 let account;
 try{
  const res=await network("https://api.clerk.com/v1/users/"+encodeURIComponent(jwt.subject),{
   method:"GET",
   headers:{Authorization:"Bearer "+env.CLERK_SECRET_KEY,Accept:"application/json"},
   redirect:"error",signal:AbortSignal.timeout(4000)
  });
  account=await readBoundedJson(res);
 }catch{return reply({error:"No pudimos verificar la identidad con Clerk"},503);}
 if(!account||account.id!==jwt.subject||account.banned===true||
    account.locked===true||!Array.isArray(account.email_addresses)||
    !Number.isSafeInteger(account.created_at)||
    !Number.isSafeInteger(account.last_sign_in_at)||
    account.last_sign_in_at<=account.created_at)
  return reply({error:"Primero debes iniciar sesión realmente en Clerk"},403);
 // The API-created email initially reports 'verified' WITHOUT a real login.
 // Requiring a signed fresh fva and last_sign_in_at after account creation
 // prevents auto-provisioned emails from immediately receiving admin access.
 const primary=account.email_addresses.filter(e=>
  e.id===account.primary_email_address_id&&
  e.verification?.status==="verified"&&
  normalize(e.email_address)===normalize(env.CLERK_OWNER_EMAIL));
 if(primary.length!==1)
  return reply({error:"Tu cuenta de Clerk no corresponde al correo autorizado"},403);
 let current,previous,nativeRegistration;
 try{
  current=await findOwnerBootstrap(env,jwt.subject);
  previous=await env.DB.prepare(
   "SELECT 1 AS found FROM auth_clerk_links WHERE clerk_user_id=? LIMIT 1"
  ).bind(jwt.subject).first();
  nativeRegistration=await env.DB.prepare(
   "SELECT 1 AS found FROM auth_clerk_registrations "+
   "WHERE clerk_user_id=? LIMIT 1"
  ).bind(jwt.subject).first();
 }catch{return reply({error:"La base de datos aún no está preparada"},503);}
 if(previous||nativeRegistration)
  return reply({error:"Esta cuenta ya tiene otra ficha; no se crearán duplicados"},409);
 if(current){
  if(current.role==="admin")
   return reply({authorized:true,newAdminProfile:true,existing:true},200);
  return reply({error:"La ficha nueva no tiene permisos administrativos"},403);
 }
 const id=crypto.randomUUID();
 const memberCode="MBR-"+id.replace(/-/g,"").slice(0,10).toUpperCase();
 try{
  // D1.batch is a single transaction: never leave an unlinked admin profile.
  await env.DB.batch([
   env.DB.prepare(
    "INSERT INTO profiles(id,name,role,member_code,points,lifetime_points,visits) "+
    "VALUES (?,'Administrador Bellaquitas','admin',?,0,0,0)"
   ).bind(id,memberCode),
   env.DB.prepare(
    "INSERT INTO auth_clerk_owner_admins"+
    "(clerk_user_id,profile_id,evidence_type,signed_in_at_ms) "+
    "VALUES (?,?,'clerk_recent_verified_session',?)"
   ).bind(jwt.subject,id,account.last_sign_in_at)
  ]);
 }catch{
  // Unique constraints and triggers stop duplicates even in races.
  return reply({error:"No se pudo crear la administración de forma segura"},409);
 }
 return reply({authorized:true,newAdminProfile:true,existing:false},200);
}
