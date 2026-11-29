import {findNativeClerkMember} from "./clerk-native-members.js";
import {findOwnerBootstrap} from "./clerk-new-admin-bootstrap.js";
/**
 * Bellaquitas Fest - Clerk JWT read-only identity adapter (phase 6).
 * Does NOT create identities, change points, create BF sessions or grant admin.
 * A Clerk user is NOT a Bellaquitas member until a separately reconciled
 * signed subject->profile_id mapping exists in auth_clerk_links.
 * No Clerk secret key is required: verify RS256 with pinned issuer's JWKS.
 */
const HEAD={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow","Referrer-Policy":"no-referrer"};
const reply=(body,status)=>new Response(JSON.stringify(body),{status,headers:HEAD});
// Avoid re-fetching JWKS and importing RSA keys on every 60-second Clerk JWT.
// Short-lived, issuer-pinned, bounded isolate cache: never trust a JWT header
// URL, and throttle unknown KIDs to avoid repeated paid-resource subrequests.
const JWKS_MAX_AGE_MS=5*60*1000, JWKS_UNKNOWN_KID_RETRY_MS=30*1000;
const jwksCache=new Map();
// Agrupar recargas simultáneas para no multiplicar subrequests a Clerk.
const jwksInFlight=new Map();
// Fallos del proveedor: rechazar tokens sin gastar subrequests repetidas.
const jwksFailureRetryAt=new Map();
// Límite de memoria de la respuesta REAL, aunque el proveedor omita
// Content-Length. Un JWKS no confiable nunca debe reservar bytes sin límite.
const MAX_JWKS_BYTES=65536;
async function boundedJwksBody(response) {
 const declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>MAX_JWKS_BYTES))
  return null;
 if(!response.body||typeof response.body.getReader!=="function")return null;
 const reader=response.body.getReader(),chunks=[];
 let total=0;
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array))return null;
   total+=value.byteLength;
   if(total>MAX_JWKS_BYTES){await reader.cancel();return null;}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);
 let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}

async function readPinnedJwksOnce(cfg,network) {
 const existing=jwksInFlight.get(cfg.issuer);
 if(existing)return existing;
 const task=(async()=>{
  const reply=await network(cfg.jwks,{headers:{Accept:"application/json"},
   cf:{cacheEverything:true,cacheTtl:300},
   signal:AbortSignal.timeout(5000)});
  if(!reply.ok)return null;
  return boundedJwksBody(reply);
 })();
 jwksInFlight.set(cfg.issuer,task);
 try{return await task;}
 finally{if(jwksInFlight.get(cfg.issuer)===task)jwksInFlight.delete(cfg.issuer);}
}

async function verifiedClerkKey(cfg,kid,network,pinnedJson) {
 const clock=Date.now(),item=jwksCache.get(cfg.issuer);
 const fresh=!!item&&clock-item.fetchedAt<JWKS_MAX_AGE_MS;
 if(fresh){
  const known=item.keys.get(kid);
  if(known)return known;
 }
 // Clave PUBLICA Clerk fijada desde su propio JWKS HTTPS: no requiere
 // una subrequest en cada login. Sigue validándose RS256, iss, azp, sub, sid.
 // El emisor se fija también dentro del JSON; nunca confiar en un kid del JWT
 // para elegir URL, aplicación o identidad.
 if(typeof pinnedJson==="string"&&pinnedJson.length>0&&pinnedJson.length<16000){
  try{
   const pinned=JSON.parse(pinnedJson);
   const key=pinned?.issuer===cfg.issuer&&Array.isArray(pinned.keys)&&
    pinned.keys.length<=4&&pinned.keys.find(k=>k.kid===kid&&
     k.kty==="RSA"&&k.alg==="RS256"&&k.use==="sig"&&
     typeof k.n==="string"&&typeof k.e==="string");
   if(key){
    const imported=await crypto.subtle.importKey("jwk",
     {kty:"RSA",n:key.n,e:key.e,alg:"RS256",ext:true},
     {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
    const latest=jwksCache.get(cfg.issuer),valid=!!latest&&
     Date.now()-latest.fetchedAt<JWKS_MAX_AGE_MS;
    const keys=valid?new Map(latest.keys):new Map();
    keys.set(kid,imported);
    while(keys.size>2)keys.delete(keys.keys().next().value);
    if(!jwksCache.has(cfg.issuer)&&jwksCache.size>=2)
     jwksCache.delete(jwksCache.keys().next().value);
    jwksCache.set(cfg.issuer,{fetchedAt:Date.now(),lastRefreshAt:Date.now(),keys});
    return imported;
   }
  }catch{
   // Fallar cerrado: si el pin está dañado, intentar JWKS oficial habitual.
  }
 }
 if(fresh&&clock-(item.lastRefreshAt??item.fetchedAt)<JWKS_UNKNOWN_KID_RETRY_MS)
  return null;
 // Fail closed during a provider incident; avoid repeated external
 // subrequests if JWT verification cannot obtain an authoritative JWKS.
 if((jwksFailureRetryAt.get(cfg.issuer)||0)>clock)return null;
 let body;
 try{body=await readPinnedJwksOnce(cfg,network);}
 catch{
  jwksFailureRetryAt.set(cfg.issuer,Date.now()+JWKS_UNKNOWN_KID_RETRY_MS);
  return null;
 }
 if(!body||!Array.isArray(body.keys)||body.keys.length>25){
  jwksFailureRetryAt.set(cfg.issuer,Date.now()+JWKS_UNKNOWN_KID_RETRY_MS);
  return null;
 }
 jwksFailureRetryAt.delete(cfg.issuer);
 const match=body.keys.find(k=>k.kid===kid&&k.kty==="RSA"&&
  (!k.alg||k.alg==="RS256")&&(!k.use||k.use==="sig")&&
  typeof k.n==="string"&&typeof k.e==="string");
 // Resolver la importación asíncrona ANTES de leer la caché:
 // durante importKey otra invocación puede incorporar otra clave válida.
 let imported=null;
 if(match)imported=await crypto.subtle.importKey("jwk",
  {kty:"RSA",n:match.n,e:match.e,alg:"RS256",ext:true},
  {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["verify"]);
 // Releer justo antes de la escritura, sin ningún await entre medias.
 // Conservar como máximo dos claves durante el TTL original de cinco minutos.
 const latest=jwksCache.get(cfg.issuer);
 const latestFresh=!!latest&&clock-latest.fetchedAt<JWKS_MAX_AGE_MS;
 const keys=latestFresh?new Map(latest.keys):new Map();
 if(imported)keys.set(kid,imported);
 while(keys.size>2)keys.delete(keys.keys().next().value);
 // Keep at most two issuers; production allows only the fixed custom domain.
 if(!jwksCache.has(cfg.issuer)&&jwksCache.size>=2)
  jwksCache.delete(jwksCache.keys().next().value);
 jwksCache.set(cfg.issuer,{fetchedAt:latestFresh?latest.fetchedAt:clock,
  lastRefreshAt:clock,keys});
 return keys.get(kid)||null;
}
function decode64(data){
 if(typeof data!=="string"||data.length>12000||!/^[A-Za-z0-9_-]+$/.test(data))throw Error("JWT encoding");
 const b=atob(data.replace(/-/g,"+").replace(/_/g,"/"));
 return Uint8Array.from(b,c=>c.charCodeAt(0));
}
function parsed(data){return JSON.parse(new TextDecoder().decode(decode64(data)));}
function issuerConfig(env){
 if(env?.CLERK_JWT_ENABLED!=="yes"||typeof env.CLERK_ISSUER!=="string"||
    typeof env.CLERK_ALLOWED_ORIGIN!=="string")return null;
 let url,origin;
 try{url=new URL(env.CLERK_ISSUER);origin=new URL(env.CLERK_ALLOWED_ORIGIN);}
 catch{return null;}
 if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash||
    url.pathname!=="/"||url.port||
    !(/^[a-z0-9-]+\.clerk\.accounts\.dev$/i.test(url.hostname)||
      url.hostname==="clerk.bellaquitas.fr"))return null;
 if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||
    origin.search||origin.hash)return null;
 // Production tokens MUST be issued for the final canonical origin, not GitHub.
 if(env.SITE_MODE==="production" &&
    (url.hostname!=="clerk.bellaquitas.fr"||
     origin.origin!=="https://bellaquitas.fr"))return null;
 return {issuer:url.origin,origin:origin.origin,jwks:url.origin+"/.well-known/jwks.json"};
}
export async function verifyClerkJwt(request,env,network=fetch){
 const cfg=issuerConfig(env);if(!cfg)return null;
 const auth=request.headers.get("Authorization")||"";
 if(!/^Bearer [A-Za-z0-9._-]{60,10000}$/.test(auth))return null;
 const value=auth.slice(7);
 const parts=value.split(".");if(parts.length!==3)return null;
 let header,claims;
 try{header=parsed(parts[0]);claims=parsed(parts[1]);}
 catch{return null;}
 if(header?.alg!=="RS256"||header.typ&&header.typ!=="JWT"||
    !/^[A-Za-z0-9_-]{5,128}$/.test(header.kid||"")||header.jku||header.jwk||header.x5u)return null;
 const now=Math.floor(Date.now()/1000);
 // Los tokens de sesiones todavía pendientes o impersonadas pueden
 // estar firmados: firma válida no equivale a una sesión de socio activa.
 // Clerk usa sts='pending' y act para impersonación administrativa.
 if(claims?.sts==="pending"||claims?.sts==="ended"||
    (claims?.sts!==undefined&&claims.sts!=="active")||
    claims?.act!==undefined)return null;
 if(claims?.iss!==cfg.issuer||claims.azp!==cfg.origin||
    !/^user_[A-Za-z0-9]{10,128}$/.test(claims.sub||"")||
    !/^sess_[A-Za-z0-9]{10,128}$/.test(claims.sid||"")||
    !Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.nbf)||
    !Number.isSafeInteger(claims.exp)||claims.nbf>now+5||
    claims.iat>now+60||claims.exp<=now||
    claims.exp-claims.iat>3600||claims.exp-claims.iat<=0)return null;
 try{
  const key=await verifiedClerkKey(cfg,header.kid,network,env.CLERK_JWKS_JSON);
  if(!key)return null;
  const ok=await crypto.subtle.verify("RSASSA-PKCS1-v1_5",key,decode64(parts[2]),
     new TextEncoder().encode(parts[0]+"."+parts[1]));
  if(!ok)return null;
 }catch{return null;}
 // fva es firmado por Clerk y mide minutos desde la verificación
 // de primer/segundo factor. No inferir MFA desde iat del JWT.
 return {subject:claims.sub,sessionId:claims.sid,
  factorVerificationAge:Array.isArray(claims.fva)?claims.fva:null};
}
export async function clerkIdentityRoute(request,env){
 if(new URL(request.url).pathname!=="/v1/auth/clerk/me")return null;
 if(request.method!=="GET")return reply({error:"Método no permitido"},405);
 // Must be explicitly enabled only in an isolated, pre-approved environment.
 if(env?.CLERK_JWT_ENABLED!=="yes")return reply({error:"Acceso Clerk no habilitado"},503);
 const identity=await verifyClerkJwt(request,env);
 if(!identity)return reply({authenticated:false,error:"Token Clerk inválido"},401);
 if(typeof env.DB?.prepare!=="function")return reply({error:"Base de datos no disponible"},503);
 let row;
 // Historical links remain readable only by the isolated migration QA.
 if(env.SITE_MODE!=="production")try{
  row=await env.DB.prepare(
    "SELECT p.id,p.name,p.role,p.member_code,p.points,p.lifetime_points,p.visits "+
    "FROM auth_clerk_links l JOIN profiles p ON p.id=l.profile_id "+
    "JOIN auth_identity_links proof ON proof.profile_id=l.profile_id "+
    "AND proof.provider=l.evidence_provider AND proof.provider_subject=l.evidence_subject "+
    "WHERE l.clerk_user_id=? AND l.link_method='migration_confirmed' "+
    "AND l.verified_at IS NOT NULL LIMIT 1"
  ).bind(identity.subject).first();
 }catch{
  // Missing schema is not a reason to create accounts or bypass mapping.
  return reply({error:"Vinculación todavía no preparada"},503);
 }
 if(!row&&env?.CLERK_OWNER_BOOTSTRAP_LOGIN_ENABLED==="yes"&&
    identity.subject===env.CLERK_OWNER_USER_ID){
  try{row=await findOwnerBootstrap(env,identity.subject);}
  catch{return reply({error:"Administración inicial no disponible"},503);}
 }
 if(!row&&env?.CLERK_NATIVE_LOGIN_ENABLED==="yes"&&
    (env.SITE_MODE!=="production"||identity.subject!==env.CLERK_OWNER_USER_ID)) {
  try{row=await findNativeClerkMember(env,identity.subject);}
  catch{return reply({error:"Registro Clerk todavía no disponible"},503);}
 }
 if(!row)return reply({authenticated:false,error:"Identidad sin vinculación verificada"},403);
 // Admin role is only informational; this read-only endpoint cannot open the
 // administration console. The existing BF admin step-up remains mandatory.
 return reply({authenticated:true,profile:row,adminSessionAuthorized:false},200);
}
