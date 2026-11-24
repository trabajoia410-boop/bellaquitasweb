import {MIRROR_SNAPSHOT} from "./mirror-snapshot.js";
import {SITE_MEDIA} from "./site-media-manifest.js";
import {ADDITIONAL_MEDIA} from "./visual-extra-media.js";
import {MIRROR_SUGGESTIONS_UI} from "./mirror-suggestions-ui.js";
import {MIRROR_ADMIN_NEW_TAB} from "./mirror-admin-newtab.js";
import {fixMirrorNavigation} from "./mirror-navigation-guard.js";
import {setupMobileAccountMenu} from "../account-mobile-menu.js";
const MIRROR_BASE="/espejo/";
const QA_MEDIA_PROXY="https://bellaquitas-media-qa.bellaquitas-fest-410.workers.dev";
const STAGING_HOSTNAME="bellaquitas-api-staging.bellaquitas-fest-410.workers.dev";
// En staging, el Service Binding VIDEO_QA_PROXY apunta a Static Assets Cloudflare,
// no al proxy temporal GitHub. No activar este acceso en bellaquitas.fr.
// Cuando el backend tenga ASSETS directo, se preferirá ese binding.
function temporaryMediaAllowed(request,env){
 // Staging puede preferir el Worker de medios PUBLICOS con cache activado:
 // evita recortar MP4 completos en el Worker de login/QR. Nunca en prod.
 return env?.SITE_MODE!=="production"&&
  typeof env?.VIDEO_QA_PROXY?.fetch==="function"&&
  env?.STAGING_MUTATIONS==="disabled"&&
  env?.ALLOW_NEW_ACCOUNTS==="no"&&
  [STAGING_HOSTNAME,"pruebas.bellaquitas.fr"].includes(new URL(request.url).hostname);
}
async function fromTemporaryMedia(request,filename,env){
 const safe=new URL(QA_MEDIA_PROXY+"/assets/"+encodeURIComponent(filename));
 const headers=new Headers();
 const range=request.headers.get("Range");
 if(range)headers.set("Range",range);
 // Solo Service Binding interno. Jamás transmitir cookies, Authorization o headers
 // del usuario; tampoco realizar llamadas externas workers.dev desde otro Worker.
 return env.VIDEO_QA_PROXY.fetch(new Request(safe,{
  method:request.method,headers,redirect:"manual"
 }));
}

// Enviar a Static Assets solo Range: ni cookies ni Authorization viajan
// al backend de medios, aunque la petición proceda de un socio autenticado.
function fromOriginalStaticAssets(request,assetUrl,env){
 const headers=new Headers();
 const range=request.headers.get("Range");
 if(range)headers.set("Range",range);
 return env.ASSETS.fetch(new Request(assetUrl,{
  method:request.method,headers,redirect:"manual"
 }));
}

// Algunos nodos Static Assets contestan 200 a una solicitud Range. Para un
// fragmento pequeño, reabrir SIN Range, verificar Content-Length total y
// recoger solo los bytes pedidos con un lector de stream. No se almacena el
// vídeo completo en RAM ni se emplea R2.
async function recoverSmallRangeFromFullAsset(env,assetUrl,start,end,total){
 const full=await env.ASSETS.fetch(new Request(assetUrl,{
  method:"GET",redirect:"manual"
 }));
 if(full.status!==200||!full.body)return null;
 const size=full.headers.get("Content-Length");
 if(size!==null&&Number(size)!==total)return null;
 const mime=full.headers.get("Content-Type");
 if(mime&&!/^video\/mp4(?:;|$)/i.test(mime))return null;
 const output=new Uint8Array(end-start+1),reader=full.body.getReader();
 let seen=0,collected=0;
 try{
  while(collected<output.length){
   const {value,done}=await reader.read();
   if(done)break;
   const chunk=value instanceof Uint8Array?value:new Uint8Array(value);
   const first=Math.max(0,start-seen);
   const last=Math.min(chunk.byteLength,end-seen+1);
   if(last>first){
    const selected=chunk.subarray(first,last);
    output.set(selected,collected);
    collected+=selected.byteLength;
   }
   seen+=chunk.byteLength;
  }
 }catch{return null;}
 finally{try{await reader.cancel()}catch{}}
 return collected===output.length?output:null;
}

const PROTECTED={
 "Cache-Control":"no-store",
 "X-Content-Type-Options":"nosniff",
 "X-Frame-Options":"DENY",
 "X-Robots-Tag":"noindex, nofollow",
 "Referrer-Policy":"no-referrer",
 "Cross-Origin-Resource-Policy":"same-origin"
};
function js(code){return new Response(code,{headers:{...PROTECTED,"Content-Type":"application/javascript; charset=utf-8"}});}
function fail(status,message){return new Response(message,{status,headers:{...PROTECTED,"Content-Type":"text/plain; charset=utf-8"}});}
async function original(file){
 // Copia verificada y congelada en GitHub; ya NO pide HTML/CSS/JS a producción.
 if(!Object.prototype.hasOwnProperty.call(MIRROR_SNAPSHOT,file))
  throw Error("El archivo no forma parte de la copia visual original.");
 return MIRROR_SNAPSHOT[file];
}
const config=String.raw`// Espejo de solo lectura. No existen claves Supabase en este origen.
window.BELLAQUITAS_CONFIG={supabaseUrl:"",supabaseAnonKey:"",siteUrl:"https://bellaquitas.fr/"};
`;
function sameDesignHTML(html){
 if(!html.includes('id="app"')||!html.includes('src="config.js"')||
   !/src="app\.js\?v=/.test(html)||!html.includes('styles.css?'))
   throw Error("The website template changed: inspect before mirroring");
 // Conserva la estructura, imágenes, estilos y CSS originales.
 // Aísla el navegador de Supabase; la única API posible es Cloudflare de staging.
 let out=html.replace('content="index,follow"','content="noindex,nofollow"');
 out=out.replaceAll("https://vlsipvngvxcgnwrhpjgg.supabase.co","");
 out=out.replaceAll("wss://vlsipvngvxcgnwrhpjgg.supabase.co","");
 // El formulario original necesita Turnstile; solo se autoriza su proveedor.
 out=out.replaceAll("https://esm.sh","https://challenges.cloudflare.com");
 out=out.replaceAll("frame-src 'self' blob: about:","frame-src 'self' blob: about: https://challenges.cloudflare.com");
 out=out.replace("</body>",`<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" async defer></script><script src="/espejo/auth-ui.js" defer></script><script src="/espejo/suggestions-ui.js" defer></script><script src="/espejo/admin-newtab.js" defer></script><script src="/espejo/account-mobile-menu.js" defer></script></body>`);
 out=out.replace("</body>",`<div role="status" aria-label="Copia de pruebas Cloudflare" style="position:fixed;bottom:12px;right:12px;z-index:99999;pointer-events:none;padding:8px 13px;border:1px solid #d5a749;border-radius:999px;color:#f8d98d;background:#100c12ee;box-shadow:0 4px 18px #0009;font:600 11px/1.4 system-ui,sans-serif">PRUEBAS · SOLO LECTURA</div></body>`);
 return out;
}
function sameDesignJS(source){
 const needle="await import('https://esm.sh/@supabase/supabase-js@2.118.0')";
 const live="const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);";
 if(!source.includes(needle)||!source.includes(live))
   throw Error("Renderer changed; do not serve an unsafe Supabase-connected preview");
 // El vídeo bajo la banda amarilla ya incluye <source media>, pero Safari
 // puede ignorar ese media al elegir fuente. Reforzamos SOLO la selección,
 // usando los dos MP4 originales SIN modificar CSS, dimensiones ni bytes.
 const anchor="  video.load();\n  const playback=video.play();";
 const select=[
   "  // Fuente original correcta bajo la banda amarilla, también en Safari iOS.",
   "  if(video.matches('.bf-after-marquee-video')){",
   "   const mobile=video.querySelector('source[media]');",
   "   const desktop=video.querySelector('source:not([media])');",
   "   const selected=bfVideoMobileMedia.matches?mobile?.getAttribute('src'):desktop?.getAttribute('src');",
   "   if(selected && video.getAttribute('src')!==selected)video.setAttribute('src',selected);",
   "  }"
 ].join("\n");
 if(!source.includes(anchor)||!source.includes("video.matches('.bf-hero-video')")||
    !source.includes('assets/Bellaquitas%20Fest%20para%20m%C3%B3vil.mp4'))
    throw Error("Selector de vídeo original cambió; comprobar antes de aplicar parche iOS");
 // En la portada incrustada de /nueva/ nunca reanudar sesiones legadas.
 // El resto del espejo y su laboratorio siguen con su flujo de datos original.
 const initSession="if(live){\n  try{\n   const m=await import(";
 if(!source.includes(initSession))throw Error("Punto de inicio original cambiado; revisar antes de continuar");
 const safeGuest=source.replace(initSession,
   "if(live && !new URLSearchParams(location.search).has('bf_preview_guest')){\n  try{\n   const m=await import(");
 // Solo se sustituye la conexión de datos y se corrige la elección de fuente.
 return fixMirrorNavigation(safeGuest.replace(needle,"await import('/espejo/bridge.js')")
   .replace(live,"const live = true; // Catálogos y sesiones de Cloudflare, sin Supabase.")
   .replace(anchor,select+"\n"+anchor));

}
// La copia visual es INMUTABLE por versión de Worker: transformar HTML y JS
// una sola vez por isolate evita repetir regex/reemplazos para cada visita.
// Los datos privados, sesiones y permisos siguen pasando siempre por la API.
let cachedMirrorHtml = null;
let cachedMirrorJs = null;
export async function mirrorRoute(request,env){
 const url=new URL(request.url),path=url.pathname;
 if(path==="/espejo")return Response.redirect(url.origin+MIRROR_BASE,302);
 if(!path.startsWith(MIRROR_BASE))return null;
 if(request.method!=="GET"&&request.method!=="HEAD")return fail(405,"Método no permitido");
 if(path==="/espejo/sw.js"||path==="/espejo/manifest.webmanifest")return fail(404,"PWA desactivada en pruebas");
 if(path==="/espejo/config.js")return js(config);
 if(path==="/espejo/bridge.js")return js(BRIDGE);
 if(path.startsWith("/espejo/assets/")){
   let filename;
   try{filename=decodeURIComponent(path.slice("/espejo/assets/".length));}
   catch{return fail(404,"Nombre de archivo no válido");}
   if(!filename||filename.includes("/")||filename.includes("\\")||
      filename==="."||filename===".."||
      filename.length>200||/[\x00-\x1f]/.test(filename))
      return fail(404,"Recurso no permitido");
   // Bibliotecas originales idénticas a producción, sin redirecciones externas.
   if(filename==="qr-local.js"||filename==="jsqr-local.js"){
     try{return js(await original("assets/"+filename));}
     catch(_){return fail(503,"No se pudo cargar el generador/lector QR");}
   }
   const expected=SITE_MEDIA.find(f=>f.path===filename) ||
     (filename===ADDITIONAL_MEDIA.path?ADDITIONAL_MEDIA:null);
   if(!expected)return fail(404,"Este archivo no pertenece al diseño original");
   // Los originales se alojan en Cloudflare Static Assets, disponibles desde
   // el Worker multimedia aislado por Service Binding; nunca GitHub ni R2.
   const useProxy=temporaryMediaAllowed(request,env)&&
     (!env?.ASSETS||expected.type==="video/mp4");
   if(!env?.ASSETS&&!useProxy)return fail(503,"Los medios estáticos aún no están desplegados");
   const assetUrl=new URL(request.url);
   assetUrl.pathname="/assets/"+encodeURIComponent(filename);
   try{
     let served=useProxy
      ?await fromTemporaryMedia(request,filename,env)
      :await fromOriginalStaticAssets(request,assetUrl,env);
     if(served.status!==200&&served.status!==206)return fail(503,"Medio original pendiente de verificación");

     // Algunas respuestas 206 de un Worker a otro tienen Content-Length
     // correcto pero entregan un cuerpo vacío durante un fallo transitorio
     // de streaming. En rangos pequeños, COMPROBAR bytes antes de enviarlos
     // a Safari; un segundo intento interno es seguro, sin cookies ni D1.
     // No ocultar un segundo fallo devolviendo 206 vacío: responder 503.
     const requested=/^bytes=(\d+)-(\d+)$/.exec(request.headers.get("Range")||"");
     if(request.method==="GET"&&expected.type==="video/mp4"&&requested){
       const start=Number(requested[1]),end=Number(requested[2]);
       const length=end-start+1;
       if(Number.isSafeInteger(length)&&start>=0&&length>0&&length<=262144){
         const correctRange="bytes "+start+"-"+end+"/"+expected.bytes;
         let body=null;
         for(let attempt=0;attempt<2;attempt++){
           if(attempt>0)served=useProxy
             ?await fromTemporaryMedia(request,filename,env)
             :await fromOriginalStaticAssets(request,assetUrl,env);
           if(served.status===200&&!useProxy){
             // Static Assets ignoró Range; recuperar el fragmento desde
             // una solicitud sin Range y comprobar los bytes recibidos.
             try{body=await recoverSmallRangeFromFullAsset(
               env,assetUrl,start,end,expected.bytes
             );}catch{body=null;}
             if(body&&body.byteLength===length)break;
             console.warn("Fragmento completo de ASSETS incompleto, intento "+(attempt+1));
             continue;
           }
           if(served.status!==206||
               served.headers.get("Content-Range")!==correctRange||
               Number(served.headers.get("Content-Length"))!==length){
             return fail(503,"Fragmento de vídeo no verificado");
           }
           try{body=new Uint8Array(await served.arrayBuffer());}
           catch{body=null;}
           if(body&&body.byteLength===length)break;
           console.warn("Fragmento multimedia incompleto, intento "+(attempt+1));
         }
         // Última vía únicamente para ASSETS directos: si dos rangos 206
         // llegaron vacíos, probar representación COMPLETA sin Range.
         if((!body||body.byteLength!==length)&&!useProxy){
           try{body=await recoverSmallRangeFromFullAsset(
             env,assetUrl,start,end,expected.bytes
           );}catch{body=null;}
         }
         if(!body||body.byteLength!==length)
           return fail(503,"Fragmento de vídeo temporalmente no disponible");
         const verifiedHeaders=new Headers(served.headers);
         verifiedHeaders.set("Content-Range",correctRange);
         verifiedHeaders.set("Content-Length",String(length));
         verifiedHeaders.set("Content-Type",expected.type);
         verifiedHeaders.delete("Content-Encoding");
         served=new Response(body,{status:206,headers:verifiedHeaders});
       }
     }
     const headers=new Headers(served.headers);
     for(const [name,value] of Object.entries(PROTECTED))headers.set(name,value);
     headers.set("Content-Type",expected.type);
     headers.set("Accept-Ranges","bytes");
     // Solo binarios originales públicos de la lista blanca: no contienen
     // sesiones ni datos de D1. Cachear el MP4 también cuando lo entrega
     // el Service Binding evita peticiones repetidas al Worker de login.
     // No permitir cookies del origen multimedia en respuestas cacheables.
     headers.delete("Set-Cookie");
     headers.set("Cache-Control","public,max-age=86400");
     return new Response(request.method==="HEAD"?null:served.body,{status:served.status,headers});
   }catch(error){
     console.error("Media QA:",String(error?.message||"unavailable").slice(0,105));
     return fail(503,"El medio original no está disponible");
   }
 }
 try{
  if(path==="/espejo/"||path==="/espejo/index.html"){
   const html=cachedMirrorHtml??(cachedMirrorHtml=sameDesignHTML(await original("index.html")));
   // Embedded visual editor is available only as public read-only markup
   // in a SAME-ORIGIN frame. Authorization to /editor still needs BF admin
   // session; external framing and cross-site access remain forbidden.
   const embed=url.searchParams.get("admin_embed")==="1";
   return new Response(request.method==="HEAD"?null:html,{headers:{...PROTECTED,
    "X-Frame-Options":embed?"SAMEORIGIN":"DENY",
    "Content-Type":"text/html; charset=utf-8",
    "Content-Security-Policy":"default-src 'self'; script-src 'self' https://challenges.cloudflare.com; script-src-attr 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://challenges.cloudflare.com; frame-src 'self' blob: about: https://challenges.cloudflare.com; media-src 'self' blob: https:; worker-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'; upgrade-insecure-requests"}}); 
  }
  if(path==="/espejo/app.js"){
   const code=cachedMirrorJs??(cachedMirrorJs=sameDesignJS(await original("app.js")));
   return js(code);
  }
  if(path==="/espejo/auth-ui.js"){
   return js(MIRROR_AUTH_UI);
  }
  if(path==="/espejo/suggestions-ui.js"){
   return js(MIRROR_SUGGESTIONS_UI);
  }
  if(path==="/espejo/admin-newtab.js")return js(MIRROR_ADMIN_NEW_TAB);
  // Public mobile account navigation from the SAME pure function as index.html.
  if(path==="/espejo/account-mobile-menu.js"){
   // Cloudflare/esbuild injects __name() calls into function.toString().
   // The source module runs directly in the public site, but in the mirror
   // its isolated function must have this harmless naming helper too.
   // Keep the helper private to this separate script, no globals exposed.
   return js("(()=>{const __name=(fn)=>fn;("+setupMobileAccountMenu.toString()+")(document);})();");
  }
  if(path==="/espejo/locale-fr.js"){
   return js(await original("locale-fr.js"));
  }
  if(path==="/espejo/styles.css"){
   const css=await original("styles.css");
   return new Response(request.method==="HEAD"?null:css,{headers:{...PROTECTED,"Content-Type":"text/css; charset=utf-8"}});
  }
 }catch(error){
  console.warn("Espejo de prueba:",String(error?.message||"unavailable").slice(0,140));
  return fail(503,"No se ha podido cargar la copia segura. La web pública sigue disponible.");
 }
 return fail(404,"Ruta no encontrada");
}
// Script de formulario separado para no rediseñar el renderer original.
const MIRROR_AUTH_UI="/* Bellaquitas Fest: registro, verificación y recuperación Cloudflare\n   sobre el diseño ORIGINAL. Solo se añade el captcha exigido por seguridad.\n   No registrar contraseñas, códigos ni tokens en consola o en HTML público. */\n(()=>{\n\"use strict\";\nconst $=s=>document.querySelector(s);\nconst strings={\n es:{\n  captcha:\"Completa la comprobación de seguridad antes de continuar.\",\n  unavailable:\"La verificación no está disponible. Actualiza la página.\",\n  mismatch:\"Las contraseñas no coinciden.\",\n  short:\"Usa una contraseña de al menos 12 caracteres.\",\n  sent:\"Si es posible continuar, recibirás instrucciones por correo. Revisa también spam.\",\n  sending:\"Enviando solicitud de forma segura…\",\n  verifying:\"Comprobando correo…\",\n  verified:\"Correo confirmado. Ya puedes iniciar sesión.\",\n  verify:\"Confirmar mi correo\",\n  resetOk:\"Contraseña cambiada correctamente. Ya puedes iniciar sesión.\",\n  processing:\"Procesando…\",\n  expired:\"Enlace caducado. Solicita otro correo de recuperación.\",\n  back:\"Volver a iniciar sesión\"\n },\n fr:{\n  captcha:\"Terminez la vérification de sécurité avant de continuer.\",\n  unavailable:\"Vérification indisponible. Actualisez la page.\",\n  mismatch:\"Les mots de passe ne correspondent pas.\",\n  short:\"Utilisez un mot de passe d'au moins 12 caractères.\",\n  sent:\"Si la demande peut être traitée, vous recevrez un e-mail. Vérifiez les spams.\",\n  sending:\"Envoi sécurisé de la demande…\",\n  verifying:\"Vérification de l'adresse e-mail…\",\n  verified:\"Adresse confirmée. Vous pouvez vous connecter.\",\n  verify:\"Confirmer mon e-mail\",\n  resetOk:\"Mot de passe modifié. Vous pouvez vous connecter.\",\n  processing:\"Traitement en cours…\",\n  expired:\"Lien expiré. Demandez un nouveau message.\",\n  back:\"Retour à la connexion\"\n }\n};\nconst tr=()=>strings[document.documentElement.lang===\"fr\"?\"fr\":\"es\"];\nconst params=new URLSearchParams(location.search);\nlet verifyToken=params.get(\"verify\"),resetToken=params.get(\"reset_token\");\nconst tokenOk=x=>typeof x===\"string\"&&/^[A-Za-z0-9_-]{43}$/.test(x);\nif(!tokenOk(verifyToken))verifyToken=null;\nif(!tokenOk(resetToken))resetToken=null;\ntry{\n if(verifyToken)sessionStorage.setItem(\"bq-mirror-verify-token\",verifyToken);\n if(resetToken)sessionStorage.setItem(\"bq-mirror-reset-token\",resetToken);\n verifyToken=verifyToken||sessionStorage.getItem(\"bq-mirror-verify-token\");\n resetToken=resetToken||sessionStorage.getItem(\"bq-mirror-reset-token\");\n if(!tokenOk(verifyToken))verifyToken=null;\n if(!tokenOk(resetToken))resetToken=null;\n}catch{}\nif(params.has(\"verify\")||params.has(\"reset_token\")){\n try{history.replaceState(null,\"\",location.pathname+location.hash);}catch{}\n}\nconst formKind=()=>location.hash.startsWith(\"#/registro\")?\"register\":\n location.hash.startsWith(\"#/recuperar\")?\"forgot\":\n location.hash.startsWith(\"#/restablecer\")?\"reset\":null;\nconst statusPromise=fetch(\"/v1/auth/email/status\",{credentials:\"same-origin\",cache:\"no-store\"})\n .then(r=>r.ok?r.json():null).catch(()=>null);\nlet activeForm=null,widget=null,ready=false;\nfunction notice(text){\n const n=$(\"#auth-feedback\");\n if(n){n.textContent=String(text||\"\");n.hidden=!text;n.setAttribute(\"role\",\"status\");}\n}\nasync function post(path,body){\n const r=await fetch(path,{method:\"POST\",credentials:\"same-origin\",cache:\"no-store\",\n  headers:{\"Content-Type\":\"application/json\"},\n  body:JSON.stringify(body)});\n const value=await r.json().catch(()=>({}));\n if(!r.ok)throw Error(value.error||\"No se pudo completar la solicitud.\");\n return value;\n}\nfunction clearWidget(){\n if(widget!==null&&window.turnstile){\n  try{window.turnstile.remove(widget);}catch{}\n }\n widget=null;activeForm=null;ready=false;\n}\nfunction captchaResponse(){\n if(widget===null||!window.turnstile)return \"\";\n try{return window.turnstile.getResponse(widget)||\"\";}catch{return \"\";}\n}\nasync function ensure(){\n const kind=formKind(),form=$(\"#auth-form\");\n if(!form){\n  if(activeForm&&!document.contains(activeForm))clearWidget();\n  return;\n }\n if(verifyToken&&location.hash.startsWith(\"#/acceso\"))await attachVerify();\n if(!kind){\n  if(activeForm&&!document.contains(activeForm))clearWidget();\n  return;\n }\n if(kind===\"reset\")return;\n const status=await statusPromise;\n if(!document.contains(form)||form!==$(\"#auth-form\"))return;\n if(kind!==\"register\"&&kind!==\"forgot\"){return;}\n if(form===activeForm&&ready)return;\n if(activeForm!==form)clearWidget();\n activeForm=form;\n if(!status?.turnstileSiteKey){\n  notice(tr().unavailable);return;\n }\n // La clase existente del formulario, campos y botones no se modifican.\n if(!$(\"#bq-mirror-turnstile\")){\n  const slot=document.createElement(\"div\");\n  slot.id=\"bq-mirror-turnstile\";\n  slot.style.cssText=\"display:flex;align-items:center;justify-content:center;min-height:70px;margin:12px 0\";\n  form.querySelector('button[type=\"submit\"]')?.before(slot);\n }\n if(!window.turnstile){return;}\n try{\n  widget=window.turnstile.render(\"#bq-mirror-turnstile\",{\n   sitekey:status.turnstileSiteKey,\n   theme:\"dark\",\n   \"expired-callback\":()=>notice(tr().captcha),\n   \"error-callback\":()=>notice(tr().captcha)\n  });\n  ready=true;\n }catch{notice(tr().unavailable);}\n}\nasync function attachVerify(){\n if(!verifyToken)return;\n const panel=$(\".auth-panel\");if(!panel||$(\"#bq-mirror-verify\"))return;\n const box=document.createElement(\"div\");\n box.id=\"bq-mirror-verify\";\n box.style.cssText=\"margin:16px 0;padding:12px;border:1px solid #80632a;border-radius:10px\";\n const b=document.createElement(\"button\");\n b.type=\"button\";b.className=\"btn btn-primary\";b.textContent=tr().verify;\n const p=document.createElement(\"p\");p.setAttribute(\"role\",\"status\");\n p.style.cssText=\"margin-top:10px\";\n b.addEventListener(\"click\",async()=>{\n  b.disabled=true;p.textContent=tr().verifying;\n  try{\n   await post(\"/v1/auth/email/verify\",{token:verifyToken});\n   verifyToken=null;try{sessionStorage.removeItem(\"bq-mirror-verify-token\");}catch{}\n   p.textContent=tr().verified;\n  }catch(e){p.textContent=e.message;b.disabled=false;}\n });\n box.append(b,p);\n panel.querySelector(\"nav.switch-row\")?.after(box);\n if(!box.parentNode)panel.prepend(box);\n}\nasync function submit(form,kind){\n const button=form.querySelector('button[type=\"submit\"]');\n const data=new FormData(form);\n const email=String(data.get(\"email\")||\"\").trim().toLowerCase();\n const password=String(data.get(\"password\")||\"\");\n const confirm=String(data.get(\"confirmPassword\")||\"\");\n if(kind!==\"forgot\"&&password.length<12){notice(tr().short);return;}\n if(kind!==\"forgot\"&&password!==confirm){notice(tr().mismatch);return;}\n const captcha=kind===\"reset\"?null:captchaResponse();\n if(kind!==\"reset\"&&!captcha){notice(tr().captcha);return;}\n if(kind===\"reset\"&&!tokenOk(resetToken)){notice(tr().expired);return;}\n const old=button?.textContent;\n if(button){button.disabled=true;button.textContent=tr().processing;}\n try{\n  if(kind===\"register\"){\n   const name=String(data.get(\"name\")||\"\").trim();\n   if(name.length<2||name.length>80)throw Error(\"Introduce un nombre válido.\");\n   await post(\"/v1/auth/email/register\",{name,email,password,turnstileToken:captcha,return_to:\"espejo\"});\n   notice(tr().sent);\n  }else if(kind===\"forgot\"){\n   await post(\"/v1/auth/email/forgot\",{email,turnstileToken:captcha,return_to:\"espejo\"});\n   notice(tr().sent);\n  }else{\n   await post(\"/v1/auth/email/reset\",{token:resetToken,password});\n   resetToken=null;\n   try{sessionStorage.removeItem(\"bq-mirror-reset-token\");}catch{}\n   notice(tr().resetOk+\" \");\n   const link=document.createElement(\"a\");\n   link.href=\"#/acceso\";link.textContent=tr().back;link.className=\"login-link\";\n   $(\"#auth-feedback\")?.append(link);\n   form.querySelectorAll('input').forEach(el=>el.value=\"\");\n  }\n }catch(error){notice(error.message||tr().unavailable);}\n finally{\n  if(kind!==\"reset\"&&widget!==null&&window.turnstile){\n   try{window.turnstile.reset(widget);}catch{}\n  }\n  if(button){button.disabled=kind===\"reset\"&&!resetToken;button.textContent=old;}\n }\n}\ndocument.addEventListener(\"submit\",event=>{\n if(event.target?.id!==\"auth-form\")return;\n const kind=formKind();\n if(![\"register\",\"forgot\",\"reset\"].includes(kind))return;\n event.preventDefault();event.stopImmediatePropagation();\n void submit(event.target,kind);\n},true);\nasync function init(){\n const root=$(\"#app\");if(!root)return;\n const obs=new MutationObserver(()=>{void ensure();});\n obs.observe(root,{childList:true});\n window.addEventListener(\"hashchange\",()=>{void ensure();});\n void ensure();\n}\nif(document.readyState===\"loading\")document.addEventListener(\"DOMContentLoaded\",init,{once:true});\nelse init();\nwindow.addEventListener(\"load\",()=>{void ensure();});\n})();";
const BRIDGE="// Adaptador Cloudflare para el renderer ORIGINAL de Bellaquitas Fest.\n// La API de edición ya está preparada pero el Worker la bloquea con\n// STAGING_MUTATIONS=disabled. Sin cambios a puntos, visitas o contenido real.\nconst READONLY_ERROR=\"Vista de pruebas: editar, registrar visitas y cambiar puntos está desactivado.\";\nfunction readOnly(){return Promise.resolve({data:null,error:{message:READONLY_ERROR}});}\nfunction requestJson(path,options={}){\n  return fetch(path,{\n    ...options,\n    credentials:\"same-origin\",\n    cache:\"no-store\",\n    headers:{\"Accept\":\"application/json\",...(options.headers||{})}\n  }).then(async r=>{\n    const data=await r.json().catch(()=>({}));\n    if(!r.ok)throw Error(data.error||\"No se pudieron cargar los datos de Cloudflare.\");\n    return data;\n  });\n}\nconst uploadedImages=new Map();\nconst uploadedMoments=new Map();\nconst deletedMoments=new Set();\nfunction asError(error){return {data:null,error:{message:String(error?.message||error||\"Error\")}};}\nasync function postJson(path,body){\n return requestJson(path,{method:\"POST\",\n  headers:{\"Content-Type\":\"application/json\"},body:JSON.stringify(body)});\n}\nfunction resultForAction(data){return {data:data||null,error:null};}\nasync function remoteMutation(table,method,item,filters){\n try{\n  const id=filters.find(x=>x[0]===\"id\")?.[1];\n  let path=\"/v1/mirror/admin/write\",body;\n  if([\"events\",\"rewards\",\"promos\"].includes(table)){\n   const toggle=method===\"update\"&&Object.keys(item||{}).length===1&&\n    typeof item?.active===\"boolean\";\n   body={kind:\"catalog\",table,action:method===\"upsert\"?\"insert\":toggle?\"toggle\":method,\n    id,item,...(toggle?{active:item.active}:{})};\n  }else if(table===\"site_drafts\"&&method===\"upsert\"){\n   body={kind:table,action:\"save\",settings:item.settings};\n  }else if(table===\"site_content\"&&method===\"upsert\"){\n   body=item.page_settings\n    ?{kind:table,action:\"publish\",settings:item.page_settings}\n    :{kind:table,action:\"save_text\",hero_text:item.hero_text,announcement:item.announcement};\n  }else if(table===\"community_suggestions\"&&method===\"update\"){\n   body={kind:table,action:\"status\",id,status:item.status};\n  }else if(table===\"moments_albums\"){\n   if(method===\"insert\"){\n    path=\"/v1/admin/moments/create\";\n    body={title:item.title,event_date:item.event_date};\n   }else if(method===\"update\"){\n    path=\"/v1/admin/moments/publish\";\n    body={album_id:id,published:item.published};\n   }else if(method===\"delete\"){\n    body={kind:table,action:\"delete\",id};\n   }\n  }else if(table===\"moments_photos\"){\n   if(method===\"insert\"){\n    const key=String(item?.storage_path||\"\");\n    if(!uploadedMoments.has(key)||uploadedMoments.get(key)!==item.album_id)\n     throw Error(\"Primero hay que subir la foto.\");\n    uploadedMoments.delete(key);\n    return resultForAction({ok:true});\n   }else if(method===\"delete\"){\n    body={kind:table,action:\"delete\",id};\n   }\n  }\n  if(!body)throw Error(READONLY_ERROR);\n  const result=await postJson(path,body);\n  if(table===\"moments_photos\"&&method===\"delete\"&&id)deletedMoments.add(String(id));\n  return resultForAction(result);\n }catch(error){return asError(error);}\n}\nasync function invokeRpc(name,args={}){\n try{\n  const commands={\n   register_visit:[\"/v1/door/checkin\",{code:args.p_member_code}],\n   request_redemption:[\"/v1/rewards/request\",{reward_id:args.p_reward_id}],\n   validate_redemption:[\"/v1/door/redemptions/validate\",{code:args.p_code}],\n   update_display_name:[\"/v1/account/name\",{name:args.p_name}],\n   admin_update_member:[\"/v1/admin/member\",{\n    member_id:args.p_member_id,name:args.p_name,role:args.p_role,\n    points:args.p_points,lifetime_points:args.p_lifetime_points,\n    visits:args.p_visits,reason:args.p_reason\n   }]\n  };\n  const entry=commands[name];\n  if(!entry)throw Error(READONLY_ERROR);\n  return resultForAction(await postJson(entry[0],entry[1]));\n }catch(error){return asError(error);}\n}\nasync function uploadToR2(path,file){\n try{\n  const filename=String(path||\"\");\n  if(!file||![\"image/jpeg\",\"image/png\",\"image/webp\"].includes(file.type))throw Error(\"Formato de foto no permitido\");\n  if(file.size<=0||file.size>8*1024*1024)throw Error(\"Foto demasiado grande\");\n  let endpoint,result;\n  const moment=filename.match(/^moments\\/([0-9a-f-]{36})\\/([0-9a-f-]{36})\\.(?:jpg|png|webp)$/i);\n  if(moment){\n   endpoint=\"/v1/admin/moments/\"+moment[1]+\"/photo\";\n   result=await requestJson(endpoint,{method:\"POST\",\n    headers:{\"Content-Type\":file.type},body:file});\n   uploadedMoments.set(filename,moment[1]);\n  }else{\n   const category=filename.split(\"/\")[0];\n   if(![\"events\",\"rewards\",\"promos\",\"logos\"].includes(category)||file.size>5*1024*1024)\n    throw Error(\"Ruta o tamaño no autorizado\");\n   endpoint=\"/v1/mirror/admin/media/upload?category=\"+category;\n   result=await requestJson(endpoint,{method:\"PUT\",\n    headers:{\"Content-Type\":file.type},body:file});\n   uploadedImages.set(filename,result.url);\n  }\n  return {data:{path:filename,photo_id:result?.id||null},error:null};\n }catch(error){return asError(error);}\n}\nasync function removeFromR2(paths){\n try{\n  if(!Array.isArray(paths))throw Error(\"Archivos inválidos\");\n  const files=paths.filter(x=>typeof x===\"string\");\n  const mediaKeys=files.filter(x=>/^media\\/(?:events|rewards|promos|logos)\\//.test(x));\n  if(mediaKeys.length)await postJson(\"/v1/mirror/admin/write\",\n   {kind:\"media\",action:\"remove\",keys:mediaKeys});\n  // Las fotos moments ya se eliminan del R2 de forma atómica con su registro\n  // mediante la operación de administración del servidor.\n  if(files.some(x=>!x.startsWith(\"moments/\")&&!/^(?:public-photo|admin-photo):[0-9a-f-]{36}$/i.test(x)&&!mediaKeys.includes(x)))\n   throw Error(\"Ruta no autorizada\");\n  return {data:null,error:null};\n }catch(error){return asError(error);}\n}\nconst cachedAuth={state:null};\nasync function getAuth(){\n  const response=await requestJson(\"/v1/auth/me\");\n  const p=response.authenticated?response.profile:null;\n  cachedAuth.state=p;\n  return p;\n}\nfunction queryBuilder(table){\n  const spec={filters:[],orderBy:null,ascending:true,maximum:1000,one:false,mutation:null};\n  const q={\n    select(){return this;},\n    eq(field,value){spec.filters.push([field,value]);return this;},\n    order(field,options={}){spec.orderBy=field;spec.ascending=options.ascending!==false;return this;},\n    limit(num){if(Number.isInteger(num))spec.maximum=Math.max(0,Math.min(num,1000));return this;},\n    maybeSingle(){spec.one=true;return this;},\n    single(){spec.one=true;return this;},\n    insert(item){spec.mutation={method:\"insert\",item};return this;},\n    update(item){spec.mutation={method:\"update\",item};return this;},\n    upsert(item){spec.mutation={method:\"upsert\",item};return this;},\n    delete(){spec.mutation={method:\"delete\",item:null};return this;},\n    then(resolve,reject){return execute().then(resolve,reject);}\n  };\n  async function execute(){\n    if(spec.mutation)return remoteMutation(table,spec.mutation.method,spec.mutation.item,spec.filters);\n    try{\n      let rows=[];\n      const profile=await getAuth().catch(()=>null);\n      const isAdmin=profile?.role===\"admin\";\n      const isStaff=isAdmin||profile?.role===\"puerta\";\n      const identity=spec.filters.find(x=>x[0]===\"id\")?.[1];\n      if(table===\"profiles\"){\n        if(!profile)rows=[];\n        else if(identity)rows=profile.id===identity?[profile]:[];\n        else if(isAdmin)rows=(await requestJson(\"/v1/admin/members\")).items||[];\n        else if(isStaff)rows=(await requestJson(\"/v1/door/members\")).items||[];\n        else rows=[profile];\n      }else if([\"events\",\"rewards\",\"promos\"].includes(table)){\n        if(isAdmin){\n          rows=(await requestJson(\"/v1/mirror/admin/catalog/\"+table)).items||[];\n        }else{\n          rows=(await requestJson(\"/v1/\"+table)).items||[];\n          rows=rows.map(x=>({...x,active:true}));\n        }\n      }else if(table===\"moments_albums\"){\n        if(isAdmin){\n          rows=(await requestJson(\"/v1/mirror/admin/community\")).albums||[];\n        }else{\n          rows=(await requestJson(\"/v1/moments\")).items||[];\n          rows=rows.map(x=>({...x,published:true}));\n        }\n      }else if(table===\"moments_photos\"){\n        if(isAdmin)rows=(await requestJson(\"/v1/mirror/admin/community\")).photos||[];\n        else rows=(await requestJson(\"/v1/mirror/public/photos\")).items||[];\n      }else if(table===\"community_suggestions\"){\n        if(isAdmin)rows=(await requestJson(\"/v1/mirror/admin/community\")).suggestions||[];\n      }else if(table===\"site_content\"){\n        const result=await requestJson(\"/v1/site\");\n        rows=[{key:\"homepage\",...result.site}];\n      }else if(table===\"site_drafts\"){\n        if(isAdmin)rows=(await requestJson(\"/v1/mirror/admin/site-drafts\")).items||[];\n      }else if(table===\"admin_member_changes\"){\n        if(isAdmin)rows=(await requestJson(\"/v1/mirror/admin/changes\")).items||[];\n      }else if(table===\"redemptions\"){\n        if(profile){\n          const path=isStaff?\"/v1/mirror/door/redemptions\":\"/v1/mirror/me/redemptions\";\n          rows=(await requestJson(path)).items||[];\n        }\n      }else if(table===\"activity\"){\n        if(isAdmin)rows=(await requestJson(\"/v1/mirror/admin/activity\")).items||[];\n        else if(profile)rows=(await requestJson(\"/v1/me/activity\")).items||[];\n      }\n      for(const [field,value] of spec.filters){\n        rows=rows.filter(x=>x[field]===value||x[field]===Number(value));\n      }\n      if(spec.orderBy){\n        const f=spec.orderBy,mult=spec.ascending?1:-1;\n        rows.sort((a,b)=>String(a[f]??\"\").localeCompare(String(b[f]??\"\"))*mult);\n      }\n      rows=rows.slice(0,spec.maximum);\n      return {data:spec.one?(rows[0]||null):rows,error:null};\n    }catch(err){return{data:null,error:{message:String(err?.message||\"Error en Cloudflare\")}};}\n  }\n  return q;\n}\nexport function createClient(){\n  const auth={\n    async getSession(){\n      try{\n        const p=await getAuth();\n        return{data:{session:p?{user:{id:p.id,email:p.email||null}}:null},error:null};\n      }catch(error){return{data:null,error:{message:String(error.message||error)}};}\n    },\n    onAuthStateChange(){return{data:{subscription:{unsubscribe(){}}}};},\n    async signInWithOAuth(){\n      location.assign(\"/v1/auth/google/start?return=mirror\");\n      return {data:null,error:null};\n    },\n    async signInWithPassword({email,password}={}){\n      try{\n        await requestJson(\"/v1/auth/email/login\",{\n          method:\"POST\",headers:{\"Content-Type\":\"application/json\"},\n          body:JSON.stringify({email,password})\n        });\n        cachedAuth.state=null;\n        return{data:{user:null},error:null};\n      }catch(error){return{data:null,error:{message:String(error.message||error)}};}\n    },\n    async signOut(){\n      try{\n        await requestJson(\"/v1/auth/logout\",{\n          method:\"POST\",headers:{\"Content-Type\":\"application/json\"},body:\"{}\"\n        });\n        cachedAuth.state=null;\n        return{error:null};\n      }catch(error){return{error:{message:String(error.message||error)}};}\n    },\n    signUp:readOnly,\n    resetPasswordForEmail:readOnly,\n    updateUser:readOnly\n  };\n  return {\n    auth,\n    from:queryBuilder,\n    rpc:invokeRpc,\n    storage:{from(){return{\n      upload:uploadToR2,remove:removeFromR2,\n      getPublicUrl(key){\n        const source=String(key||\"\");\n        const match=source.match(/^(public-photo|admin-photo):([0-9a-f-]{36})$/i);\n        const href=match\n          ?(match[1]===\"admin-photo\"?\"/v1/mirror/admin/media/\":\"/v1/moments/photos/\")+match[2]\n          :(uploadedImages.get(source)||\"\");\n        return {data:{publicUrl:href}};\n      }\n    };}}\n  };\n}\n";
