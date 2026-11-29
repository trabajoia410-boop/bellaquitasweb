/**
 * Final-site member API. Read-only foundation; not the QA portal and not a
 * mechanism for enabling purchases, prizes, media transfers or registration.
 * Never imports a legacy account or accepts a caller-supplied profile ID.
 */
import {productionConfigurationReady} from "./production-auth-readiness.js";
import {authenticatedProfile,authenticatedAdminAccess} from "./auth-routes.js";

const ORIGIN="https://bellaquitas.fr";
const ROUTES=new Set(["/v1/member/overview","/v1/member/events","/v1/member/moments","/v1/member/entries","/v1/member/rewards","/v1/admin/feature-readiness"]);
const HEAD={"Cache-Control":"private, no-store","Content-Type":"application/json; charset=utf-8","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin","X-Frame-Options":"DENY"};
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:HEAD});
const bounded=(v,n)=>typeof v==="string"?v.slice(0,n):"";
const status=()=>({moments:{mediaAvailable:false,uploadEnabled:false},entries:{provider:"Shotgun",connected:false,salesEnabled:false,historyVerified:false},rewards:{drawEnabled:false,redemptionEnabled:false,loyaltyEnabled:false}});
async function currentNewMember(env,profile){
 if(!profile||!["admin","socio","puerta"].includes(profile.role)||typeof profile.id!=="string")return false;
 // Accept ONLY the new verified owner or native registrations. Never use
 // email or the historic Google association to grant these new features.
 const row=await env.DB.prepare(
  "SELECT 1 AS ok WHERE EXISTS (SELECT 1 FROM auth_clerk_owner_admins b "+
  "WHERE b.profile_id=? AND b.clerk_user_id=? AND b.evidence_type='clerk_recent_verified_session' AND b.signed_in_at_ms>0 AND ?='admin') "+
  "OR EXISTS (SELECT 1 FROM auth_clerk_registrations r WHERE r.profile_id=? AND ?='yes')"
 ).bind(profile.id,env.CLERK_OWNER_USER_ID||"",profile.role,profile.id,env.CLERK_NATIVE_LOGIN_ENABLED||"no").first();
 return row?.ok===1;
}
export async function productionMemberRoute(request,env,readProfile=authenticatedProfile,readAdmin=authenticatedAdminAccess){
 const url=new URL(request.url),path=url.pathname;
 if(!ROUTES.has(path)||env?.SITE_MODE!=="production")return null;
 if(url.origin!==ORIGIN)return reply({error:"Origen no autorizado"},403);
 if(!productionConfigurationReady(env)||env.PRODUCTION_MEMBER_API_ENABLED!=="yes")return reply({error:"No disponible"},503);
 if(request.method!=="GET")return reply({error:"Método no permitido"},405);
 if(url.search||request.headers.get("Sec-Fetch-Site")==="cross-site"||
    (request.headers.has("Origin")&&request.headers.get("Origin")!==ORIGIN))return reply({error:"Solicitud no autorizada"},403);
 try{
  const actor=await readProfile(request,env);
  if(!actor)return reply({error:"Sesión requerida"},401);
  if(!await currentNewMember(env,actor))return reply({error:"Acceso no disponible"},403);
  if(path==="/v1/admin/feature-readiness"){
   if(actor.role!=="admin")return reply({error:"Acceso no autorizado"},403);
   const admin=await readAdmin(request,env);
   if(!admin||admin.id!==actor.id||admin.role!=="admin")return reply({error:"Reautenticación requerida"},403);
   return reply({features:status(),configurationWritable:false});
  }
  if(path==="/v1/member/overview")return reply({profile:{name:bounded(actor.name,80),role:actor.role},features:status()});
  if(path==="/v1/member/entries")return reply(status().entries);
  if(path==="/v1/member/rewards")return reply(status().rewards);
  if(path==="/v1/member/moments"){
   // Metadata only, published albums only. No files or private GitHub paths.
   const data=await env.DB.prepare("SELECT title,event_date FROM moments_albums WHERE published=1 ORDER BY event_date DESC LIMIT 30").all();
   return reply({albums:(data.results||[]).slice(0,30).map(x=>({title:bounded(x.title,120),event_date:bounded(x.event_date,40)})),...status().moments});
  }
  const data=await env.DB.prepare("SELECT name,date_label,location,description,start_time FROM events WHERE active=1 AND lower(trim(name))<>'prueba' ORDER BY date_label DESC LIMIT 30").all();
  return reply({events:(data.results||[]).slice(0,30).map(x=>({name:bounded(x.name,120),date_label:bounded(x.date_label,60),location:bounded(x.location,140),description:bounded(x.description,450),start_time:bounded(x.start_time,10)}))});
 }catch{return reply({error:"Servicio no disponible"},503);}
}
