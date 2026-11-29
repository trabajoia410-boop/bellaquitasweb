/**
 * Production-only read-only member UI, independent from the staging portal.
 * Reuses the staging member-space design language and existing BF session.
 * No private user data in HTML, no automatic signup, no payment or reward actions.
 */
import {productionConfigurationReady} from "./production-auth-readiness.js";
const ORIGIN="https://bellaquitas.fr";
const PAGES=Object.freeze({"/mi-espacio/":"overview","/mi-cuenta/":"overview","/eventos/":"events","/moments/":"moments","/entradas/":"entries","/premios/":"rewards","/mi-espacio/administracion/":"admin"});
const HEAD={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Cross-Origin-Resource-Policy":"same-origin","X-Frame-Options":"DENY"};
function portal(){
 const $=id=>document.getElementById(id),status=$("status"),content=$("content"),login=$("login"),nav=$("member-nav");
 const page=document.body.dataset.page;
 const endpoints={overview:"/v1/member/overview",events:"/v1/member/events",moments:"/v1/member/moments",entries:"/v1/member/entries",rewards:"/v1/member/rewards",admin:"/v1/admin/feature-readiness"};
 let fr=false,epoch=0,suspended=document.visibilityState==="hidden",state="loading",data=null;
 try{fr=localStorage.getItem("bellaquitas-lang")==="fr";}catch{}
 const l=(es,f)=>fr?f:es;
 function labels(){
  document.documentElement.lang=fr?"fr":"es";
  for(const node of document.querySelectorAll("[data-es][data-fr]"))node.textContent=fr?node.dataset.fr:node.dataset.es;
  $("es").setAttribute("aria-pressed",String(!fr));$("fr").setAttribute("aria-pressed",String(fr));
 }
 function message(text){const p=document.createElement("p");p.textContent=text;content.append(p);}
 function card(title,details){const a=document.createElement("article"),h=document.createElement("h2");h.textContent=title;a.append(h);for(const value of details){if(!value)continue;const p=document.createElement("p");p.textContent=value;a.append(p);}content.append(a);}
 function clear(){content.replaceChildren();content.hidden=true;nav.hidden=true;login.hidden=true;$("admin-link").hidden=true;}
 function render(){
  clear();labels();
  if(suspended){status.textContent="";return;}
  if(state==="loading"){status.textContent=l("Comprobando acceso…","Vérification de l’accès…");return;}
  if(state==="denied"){status.textContent=l("Conéctate con una cuenta autorizada.","Connectez-vous avec un compte autorisé.");login.hidden=false;return;}
  if(state==="error"){status.textContent=l("Servicio no disponible. Vuelve a intentarlo.","Service indisponible. Réessayez.");return;}
  try{
   if(page==="overview"){
    if(!["admin","socio","puerta"].includes(data.profile?.role))throw Error("role");
    card(data.profile.name||l("Mi espacio","Mon espace"),[l("Rango: ","Rôle : ")+({admin:l("Administrador","Administrateur"),socio:l("Socio","Membre"),puerta:l("Puerta","Accueil")})[data.profile.role]]);
    $("admin-link").hidden=data.profile.role!=="admin";
   }else if(page==="events"){
    if(!Array.isArray(data.events))throw Error("events");
    for(const e of data.events)card(e.name,[e.date_label,e.start_time,e.location,e.description]);
    if(!data.events.length)message(l("Todavía no hay eventos disponibles.","Aucun événement disponible pour le moment."));
   }else if(page==="moments"){
    if(!Array.isArray(data.albums))throw Error("albums");
    for(const a of data.albums)card(a.title,[a.event_date]);
    if(!data.albums.length)message(l("Todavía no hay álbumes publicados.","Aucun album publié pour le moment."));
    if(data.mediaAvailable!==true)message(l("La visualización de fotografías y vídeos aún no está habilitada.","L’affichage des photos et vidéos n’est pas encore activé."));
   }else if(page==="entries"){
    card("Shotgun",[l("Conexión y venta de entradas pendientes de activación.","Connexion et vente de billets en attente d’activation."),l("Historial todavía no disponible.","Historique indisponible pour le moment.")]);
   }else if(page==="rewards"){
    card(l("Ruleta de premios","Roue des récompenses"),[l("Los giros y canjes reales no están habilitados.","Les tours et échanges réels ne sont pas activés.")]);
   }else if(page==="admin"){
    if(!data.features||data.configurationWritable!==false)throw Error("admin");
    card("Bellaquitas Moments",[l("Subida de archivos pendiente.","Envoi de fichiers en attente.")]);
    card("Shotgun",[l("Conexión pendiente.","Connexion en attente.")]);
    card(l("Ruleta de premios","Roue des récompenses"),[l("Premios reales desactivados.","Récompenses réelles désactivées.")]);
   }
   content.hidden=false;nav.hidden=false;status.textContent="";
  }catch{state="error";data=null;clear();status.textContent=l("Servicio no disponible. Vuelve a intentarlo.","Service indisponible. Réessayez.");}
 }
 async function refresh(){
  if(suspended)return;
  const ticket=++epoch;data=null;state="loading";render();
  try{
   const r=await fetch(endpoints[page],{credentials:"same-origin",cache:"no-store",headers:{Accept:"application/json"}});
   if(ticket!==epoch||suspended)return;
   if(r.status===401||r.status===403){state="denied";render();return;}
   if(!r.ok)throw Error("read");
   const result=await r.json();if(ticket!==epoch||suspended)return;
   data=result;state="ready";render();
  }catch{if(ticket===epoch&&!suspended){data=null;state="error";render();}}
 }
 // Language changes translate the current visible view only. No storage of
 // user data, no reusable auth decision, no additional server request.
 for(const id of ["es","fr"])$(id).addEventListener("click",()=>{fr=id==="fr";try{localStorage.setItem("bellaquitas-lang",id);}catch{}render();});
 function suspend(){++epoch;suspended=true;data=null;state="loading";render();}
 function restore(){if(!suspended||document.visibilityState==="hidden")return;suspended=false;void refresh();}
 window.addEventListener("pagehide",suspend);
 window.addEventListener("pageshow",e=>{if(e.persisted)restore();});
 document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")suspend();else restore();});
 if(suspended)render();else void refresh();
}
export function productionMemberPage(request,env){
 const url=new URL(request.url),page=Object.hasOwn(PAGES,url.pathname)?PAGES[url.pathname]:null;
 if(!page||env?.SITE_MODE!=="production")return null;
 const fail=(status)=>new Response("No disponible",{status,headers:{...HEAD,"Content-Type":"text/plain; charset=utf-8"}});
 if(url.origin!==ORIGIN)return fail(403);
 if(!productionConfigurationReady(env)||env.PRODUCTION_MEMBER_API_ENABLED!=="yes")return fail(503);
 if(!["GET","HEAD"].includes(request.method))return fail(405);
 if(url.search)return fail(400);
 const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
 const titles={overview:["Mi espacio","Mon espace"],events:["Eventos","Événements"],moments:["Bellaquitas Moments","Bellaquitas Moments"],entries:["Entradas","Billetterie"],rewards:["Premios","Récompenses"],admin:["Estado de funciones","État des fonctionnalités"]};
 const [es,fr]=titles[page];
 const html='<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+es+' · Bellaquitas Fest</title><style>body{margin:0;background:#130b15;color:#f8eadd;font:16px/1.5 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:32px 20px}h1{font-size:clamp(2rem,7vw,3.5rem);color:#e8c68e}a{color:#e8c68e}article{background:#251727;border:1px solid #694c48;border-radius:20px;padding:24px;margin:20px 0}button,.member-action{display:inline-block;background:#e8c68e;color:#19121f;padding:12px 18px;border:0;border-radius:12px;font:inherit;font-weight:700;text-decoration:none;margin:8px 8px 0 0}[hidden]{display:none!important}.languages{display:flex;justify-content:flex-end}nav{display:flex;flex-wrap:wrap;gap:8px}article{overflow-wrap:anywhere}button:focus-visible,a:focus-visible{outline:3px solid white;outline-offset:3px}</style></head><body data-page="'+page+'"><main><div class="languages"><button id="es" type="button" aria-pressed="true">ES</button><button id="fr" type="button" aria-pressed="false">FR</button></div><a href="/" data-es="Volver a Bellaquitas" data-fr="Retour à Bellaquitas">Volver a Bellaquitas</a><h1 data-es="'+es+'" data-fr="'+fr+'">'+es+'</h1><p id="status" role="status" aria-live="polite">…</p><a id="login" hidden href="'+(page==="admin"?"/acceso/?return=administracion":"/acceso/")+'" data-es="Iniciar sesión" data-fr="Se connecter">Iniciar sesión</a><nav id="member-nav" hidden aria-label="Bellaquitas"><a class="member-action" href="/mi-espacio/" data-es="Mi espacio" data-fr="Mon espace">Mi espacio</a><a class="member-action" href="/eventos/" data-es="Eventos" data-fr="Événements">Eventos</a><a class="member-action" href="/moments/">Moments</a><a class="member-action" href="/entradas/" data-es="Entradas" data-fr="Billetterie">Entradas</a><a class="member-action" href="/premios/" data-es="Premios" data-fr="Récompenses">Premios</a><a class="member-action" id="admin-link" hidden href="/administracion/" target="_blank" rel="noopener noreferrer" data-es="Panel administrador" data-fr="Administration">Panel administrador</a></nav><section id="content" hidden></section></main><script nonce="'+nonce+'">document.addEventListener("DOMContentLoaded",'+portal.toString()+');</script></body></html>';
 return new Response(request.method==="HEAD"?null:html,{headers:{...HEAD,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"}});
}
