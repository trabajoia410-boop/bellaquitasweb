/**
 * Explicit owner bootstrap, not historical-account recovery.
 * The initial Clerk account was seeded via API with an email marked verified;
 * that flag alone NEVER proves control and NEVER grants administrator access.
 *
 * Before creating a new admin D1 profile, require a real recently verified
 * Clerk JWT, a Google OAuth account reported verified by Clerk Backend API,
 * AND the actual verified Google provider email matching the pinned owner.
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
const SUBJECT=/^[0-9]{1,64}$/;
const EMAIL=/^[A-Za-z0-9.!#$%&'*+\/?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const normalize=s=>typeof s==="string"?s.trim().toLowerCase():"";

export async function findOwnerBootstrap(env,userId){
 if(!USER.test(userId||"")||typeof env.DB?.prepare!=="function")return null;
 return env.DB.prepare(
  "SELECT p.id,p.name,p.role,p.member_code,p.points,p.lifetime_points,p.visits "+
  "FROM auth_clerk_owner_admins b JOIN profiles p ON p.id=b.profile_id "+
  "WHERE b.clerk_user_id=? LIMIT 1"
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
    account.locked===true||!Array.isArray(account.external_accounts)||
    !Number.isFinite(account.last_sign_in_at)||account.last_sign_in_at<=0)
  return reply({error:"Falta demostrar un inicio de sesión real en Clerk"},403);
 // A pre-created API email may show "verified" without possession proof.
 // Only the separately VERIFIED Google provider's email satisfies this.
 const matches=account.external_accounts.filter(g=>
  (g.provider==="oauth_google"||g.provider==="google")&&
  g.verification?.status==="verified"&&
  SUBJECT.test(g.provider_user_id||"")&&
  normalize(g.email_address)===normalize(env.CLERK_OWNER_EMAIL));
 if(matches.length!==1)
  return reply({error:"Conecta el Google correspondiente a tu correo para verificar que eres el propietario"},409);
 const subject=matches[0].provider_user_id;
 let current,legacy,previous;
 try{
  current=await findOwnerBootstrap(env,jwt.subject);
  legacy=await env.DB.prepare(
   "SELECT 1 AS found FROM auth_identity_links "+
   "WHERE provider='google' AND provider_subject=? LIMIT 1"
  ).bind(subject).first();
  previous=await env.DB.prepare(
   "SELECT 1 AS found FROM auth_clerk_links WHERE clerk_user_id=? LIMIT 1"
  ).bind(jwt.subject).first();
 }catch{return reply({error:"La base de datos aún no está preparada"},503);}
 // Never create a duplicate when an existing Google profile is recoverable.
 if(legacy||previous)
  return reply({error:"Esta identidad ya existe en la base original; utiliza la vinculación histórica"},409);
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
    "INSERT INTO auth_clerk_owner_admins(clerk_user_id,profile_id,google_subject) "+
    "VALUES (?,?,?)"
   ).bind(jwt.subject,id,subject)
  ]);
 }catch{
  // Unique constraints and triggers stop duplicates even in races.
  return reply({error:"No se pudo crear la administración de forma segura"},409);
 }
 return reply({authorized:true,newAdminProfile:true,existing:false},200);
}
