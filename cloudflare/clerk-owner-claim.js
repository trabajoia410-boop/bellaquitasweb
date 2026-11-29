/**
 * Claims ONE already-existing administrator profile for its original owner.
 * Requires a recently verified signed Clerk session, a live and verified
 * Google external account from Clerk's own Backend API, and exact numeric
 * Google subject equality with the historical D1 auth_identity_links row.
 *
 * This never creates a profile, edits roles/points, or reassigns a legacy link.
 * The owner account ID and Clerk API secret are runtime-only bindings.
 */
import {verifyClerkJwt} from "./clerk-auth-bridge.js";

const HEAD={"Cache-Control":"no-store","Content-Type":"application/json; charset=utf-8",
 "X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex,nofollow"};
const respond=(body,status)=>new Response(JSON.stringify(body),{status,headers:HEAD});
const VALID_USER=/^user_[A-Za-z0-9]{10,128}$/;
const VALID_GOOGLE_SUB=/^[0-9]{1,64}$/;
const MAX_CLERK_BODY=32768;

export async function readBoundedJson(response){
 if(!response.ok||!response.body)return null;
 const len=response.headers.get("content-length");
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>MAX_CLERK_BODY))return null;
 const reader=response.body.getReader();
 const chunks=[];let total=0;
 try {
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array))return null;
   total+=value.length;
   if(total>MAX_CLERK_BODY){await reader.cancel();return null;}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const data=new Uint8Array(total);let pos=0;
 for(const part of chunks){data.set(part,pos);pos+=part.length;}
 try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(data));}
 catch{return null;}
}

export async function clerkOwnerClaimRoute(request,env,
 verifyJwt=verifyClerkJwt,network=fetch){
 const url=new URL(request.url);
 if(url.pathname!=="/v1/auth/clerk/claim-original")return null;
 if(request.method!=="POST")return respond({error:"Método no permitido"},405);
 // The owner chose a new account; no historical claim in production, even with a stale flag.
 if(env?.SITE_MODE==="production")return respond({error:"Vinculación histórica desactivada"},410);
 if(env?.CLERK_OWNER_LINK_ENABLED!=="yes"||
    env.CLERK_JWT_ENABLED!=="yes"||
    !VALID_USER.test(env.CLERK_OWNER_USER_ID||"")||
    !/^sk_live_[A-Za-z0-9_-]{15,500}$/.test(env.CLERK_SECRET_KEY||"")||
    typeof env.DB?.prepare!=="function")
  return respond({error:"Vinculación todavía no habilitada"},503);
 if(url.origin!==env.CLERK_ALLOWED_ORIGIN||
    request.headers.get("Origin")!==env.CLERK_ALLOWED_ORIGIN||
    (request.headers.get("Sec-Fetch-Site")!=="same-origin"))
  return respond({error:"Origen no autorizado"},403);
 const jwt=await verifyJwt(request,env);
 if(!jwt||jwt.subject!==env.CLERK_OWNER_USER_ID)
  return respond({error:"Cuenta de origen no autorizada"},403);
 const fva=jwt.factorVerificationAge;
 if(!Array.isArray(fva)||fva.length!==2||
    !Number.isSafeInteger(fva[0])||fva[0]<0||fva[0]>2)
  return respond({error:"Vuelve a verificar tu cuenta Google en Clerk"},403);

 // Backend API is the authority for Google account ownership, NOT email,
 // public/unsafe metadata, user-supplied provider subject or external_id.
 let clerk;
 try{
  const r=await network("https://api.clerk.com/v1/users/"+encodeURIComponent(jwt.subject),{
   method:"GET",headers:{
    Authorization:"Bearer "+env.CLERK_SECRET_KEY,
    Accept:"application/json"
   },redirect:"error",signal:AbortSignal.timeout(4000)
  });
  clerk=await readBoundedJson(r);
 }catch{return respond({error:"No se pudo verificar Google con Clerk"},503);}
 if(!clerk||clerk.id!==jwt.subject||clerk.banned===true||
    clerk.locked===true||!Array.isArray(clerk.external_accounts))
  return respond({error:"Identidad Clerk no verificable"},403);
 const google=clerk.external_accounts.filter(x=>
  x.provider==="oauth_google"&&x.verification?.status==="verified"&&
  VALID_GOOGLE_SUB.test(x.provider_user_id||""));
 if(google.length!==1)return respond({error:"Conecta tu cuenta Google original con Clerk"},409);
 const sub=google[0].provider_user_id;
 let profile,existing;
 try{
  profile=await env.DB.prepare(
   "SELECT p.id,p.role FROM profiles p JOIN auth_identity_links old "+
   "ON old.profile_id=p.id WHERE old.provider='google' "+
   "AND old.provider_subject=? AND p.role='admin' LIMIT 1"
  ).bind(sub).first();
  existing=await env.DB.prepare(
   "SELECT profile_id,link_method,evidence_provider,evidence_subject,verified_at "+
   "FROM auth_clerk_links WHERE clerk_user_id=? LIMIT 1"
  ).bind(jwt.subject).first();
 }catch{return respond({error:"Identidad antigua no disponible"},503);}
 if(!profile)return respond({error:"Google no coincide con un administrador histórico"},403);
 if(existing){
  if(existing.profile_id===profile.id&&
     existing.link_method==="migration_confirmed"&&
     existing.evidence_provider==="google"&&
     existing.evidence_subject===sub&&existing.verified_at)
   return respond({linked:true,preservedOriginalProfile:true,role:"admin"},200);
  return respond({error:"Esta cuenta tiene otra vinculación, requiere revisión"},409);
 }
 try{
  await env.DB.prepare(
   "INSERT INTO auth_clerk_links "+
   "(clerk_user_id,profile_id,evidence_provider,evidence_subject,link_method,verified_at) "+
   "VALUES (?,?,'google',?,'migration_confirmed',unixepoch())"
  ).bind(jwt.subject,profile.id,sub).run();
 }catch{return respond({error:"La vinculación no pudo confirmarse de forma segura"},409);}
 return respond({linked:true,preservedOriginalProfile:true,role:"admin"},200);
}
