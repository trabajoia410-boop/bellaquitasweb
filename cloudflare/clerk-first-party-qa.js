import {publicMirrorBody} from "./web-mirror.js";
/*
 * Bellaquitas Fest / Fase 6
 * Entrada Clerk de PRODUCCIÓN exclusivamente desde un subdominio propio de QA.
 *
 * Este módulo NO modifica DNS, no crea usuarios ni enlaza perfiles por email.
 * No sirve Clerk de producción desde workers.dev.
 */
export const QA_FIRST_PARTY_HOST = "pruebas.bellaquitas.fr";
export const QA_FIRST_PARTY_ORIGIN = "https://" + QA_FIRST_PARTY_HOST;
const CLERK_ISSUER = "https://clerk.bellaquitas.fr";
// La publishable key es pública. No incluir SECRET KEY en código ni GitHub.
const CLERK_PUBLISHABLE_KEY = "pk_live_Y2xlcmsuYmVsbGFxdWl0YXMuZnIk";
const HEADERS = {
  "Cache-Control": "no-store, private",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
  "Cross-Origin-Resource-Policy": "same-origin"
};

function isPreviewHost(request) {
  try {
    const u = new URL(request.url);
    return u.protocol === "https:" && !u.port && u.hostname === QA_FIRST_PARTY_HOST;
  } catch { return false; }
}

function permittedQaEnv(env) {
  return env?.SITE_MODE === "staging" &&
    env.STAGING_MUTATIONS === "disabled" &&
    env.ALLOW_NEW_ACCOUNTS === "no" &&
    env.CLERK_JWT_ENABLED === "yes" &&
    env.CLERK_EXCHANGE_ENABLED === "no" &&
    env.CLERK_NATIVE_LOGIN_ENABLED === "no";
}

function unavailable(status, text) {
  return new Response(text, {
    status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" }
  });
}

/** Este entorno se usa ÚNICAMENTE para la ruta de lectura /v1/auth/clerk/me. */
export function scopedFirstPartyClerkEnv(request, env) {
  if (!isPreviewHost(request) || !permittedQaEnv(env)) return env;
  return {
    ...env,
    CLERK_ISSUER,
    CLERK_ALLOWED_ORIGIN: QA_FIRST_PARTY_ORIGIN,
    CLERK_PUBLISHABLE_KEY,
    CLERK_QA_PREVIEW: "no",
    CLERK_OWNER_LINK_ENABLED: "no",
    CLERK_OWNER_BOOTSTRAP_ENABLED: "no",
    CLERK_OWNER_BOOTSTRAP_LOGIN_ENABLED: /^user_[A-Za-z0-9]{10,128}$/.test(env.CLERK_OWNER_USER_ID || "") ? "yes" : "no",
    CLERK_OWNER_AUTH_CONFIRMED: "no",
    CLERK_ADMIN_STEPUP_ENABLED: "no",
    EMAIL_AUTH_ENABLED: "no",
    EMAIL_REGISTRATION_ENABLED: "no",
    ADMIN_EMAIL_LINK_ENABLED: "no",
    SUGGESTIONS_ENABLED: "no"
  };
}

function loginBrowser() {
  "use strict";
  // Every visit checks the actual Clerk session; a local hint cannot authorize navigation.
  const $ = id => document.getElementById(id);
  let language = "es";
  try { if (localStorage.getItem("bellaquitas-lang") === "fr") language = "fr"; }
  catch {}
  const t = {
    es: {
      title: "Iniciar sesión", intro: "Accede con Clerk. Tu ficha original permanece protegida.",
      loading: "Preparando inicio de sesión seguro…",
      signedOut: "Inicia sesión con la cuenta que ya tienes en Clerk.",
      linked: "Tu identidad está verificada y tu ficha original se ha encontrado.",
      newAdmin: "Tu cuenta NUEVA Bellaquitas tiene rango administrador. Puedes probar tus propios puntos y visitas desde Mi cuenta o Panel administrador, sin recuperar la cuenta anterior.",
      unlinked: "Has iniciado sesión con Clerk, pero tu ficha Bellaquitas anterior todavía necesita una vinculación de identidad verificada. No hemos creado ni modificado otra ficha.",
      error: "No se ha podido comprobar la vinculación. No se han cambiado tus datos.",
      noSession: "Clerk todavía no ha entregado una sesión válida.",
      changeAccount: "Cerrar sesión y cambiar de cuenta",
      home: "Volver al inicio", qa: "ENTORNO DE PRUEBAS · SOLO LECTURA",
      restricted: "Las pruebas de administración solo permiten cambiar tu cuenta nueva; el resto de socios sigue protegido."
    },
    fr: {
      title: "Se connecter", intro: "Connectez-vous avec Clerk. Votre profil initial reste protégé.",
      loading: "Préparation de la connexion sécurisée…",
      signedOut: "Connectez-vous avec votre compte Clerk existant.",
      linked: "Votre identité est vérifiée et votre profil initial a été retrouvé.",
      newAdmin: "Votre NOUVEAU compte Bellaquitas est administrateur. Vous pouvez essayer vos points et visites depuis Mon compte ou le panneau admin, sans récupérer le compte précédent.",
      unlinked: "Vous êtes connecté à Clerk, mais votre profil Bellaquitas initial nécessite encore une association d'identité vérifiée. Aucun autre profil n'a été créé ou modifié.",
      error: "Impossible de vérifier l'association. Vos données n'ont pas été modifiées.",
      noSession: "Clerk n'a pas encore fourni une session valide.",
      changeAccount: "Se déconnecter et changer de compte",
      home: "Retour à l'accueil", qa: "ENVIRONNEMENT DE TEST · LECTURE SEULE",
      restricted: "Seul votre nouveau compte de test peut être modifié. Les autres membres restent protégés."
    }
  };
  const status = $("status"), sign = $("sign-in"), account = $("account");
  const translate = () => {
    document.documentElement.lang = language;
    document.title = "Bellaquitas Fest · " + t[language].title;
    for (const node of document.querySelectorAll("[data-i18n]")) {
      const key = node.getAttribute("data-i18n");
      node.textContent = t[language][key] || "";
    }
  };
  for (const value of ["es", "fr"]) {
    $("lang-" + value).addEventListener("click", () => {
      language = value; translate();
      try { localStorage.setItem("bellaquitas-lang", language); } catch {}
    });
  }
  translate();
  const say = key => { status.textContent = t[language][key]; };
  async function startLogin(){
    try {
      const clerk = window.Clerk;
      if (!clerk) throw Error("SDK unavailable");
      if(window.__internal_ClerkUICtor)await clerk.load({ ui: { ClerkUI: window.__internal_ClerkUICtor } });
      else await clerk.load();
      if (!clerk.isSignedIn) {
        try{localStorage.removeItem("bellaquitas-qa-signed-ui-v1");}catch{}
        say("signedOut");
        clerk.mountSignIn(sign);
        if (typeof clerk.addListener === "function") {
          clerk.addListener(payload => {
            if (payload?.user && payload?.session) location.replace("/acceso/");
          });
        }
        return;
      }
      const switchAccount=document.createElement("button");switchAccount.type="button";switchAccount.dataset.i18n="changeAccount";switchAccount.textContent=t[language].changeAccount;account.append(switchAccount);
      switchAccount.addEventListener("click",async()=>{switchAccount.disabled=true;try{await clerk.signOut();try{localStorage.removeItem("bellaquitas-qa-signed-ui-v1");}catch{}location.replace("/acceso/");}catch{switchAccount.disabled=false;say("error");}});
      const check=async path=>{
        const run=async fresh=>{const token=await clerk.session?.getToken(fresh?{skipCache:true}:undefined);return token?fetch(path,{method:"GET",cache:"no-store",credentials:"omit",headers:{Authorization:"Bearer "+token,Accept:"application/json"}}):null;};
        let response=await run(false);if(!response||response.status===401)response=await run(true);return response;
      };
      const ownerResponse=await check("/v1/qa/owner/me");
      if(!ownerResponse||ownerResponse.status===401){say("noSession");return;}
      if(ownerResponse.ok){
        const owner=await ownerResponse.json();
        if(owner?.profile?.role!=="admin"){say("error");return;}
        try{localStorage.setItem("bellaquitas-qa-signed-ui-v1",String(Date.now()));}catch{}
        location.replace("/mi-cuenta/");return;
      }
      if(ownerResponse.status!==403){say("error");return;}
      const memberResponse=await check("/v1/qa/member/me");
      if(!memberResponse||memberResponse.status===401){say("noSession");return;}
      if(memberResponse.status===403){say("unlinked");return;}
      if(!memberResponse.ok){say("error");return;}
      const member=await memberResponse.json();
      if(member?.authenticated!==true||member?.adminSessionAuthorized!==false||!["socio","puerta","admin"].includes(member?.profile?.role)){say("unlinked");return;}
      try{localStorage.setItem("bellaquitas-qa-signed-ui-v1",String(Date.now()));}catch{}
      location.replace("/mi-espacio/");return;
    } catch {
      say("error");
    }
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{void startLogin();},{once:true});
  else void startLogin();
}

/**
 * Sincroniza la cabecera del renderer PUBLICADO con una sesión Clerk
 * autenticada en el dominio QA. No guarda JWT ni concede acceso a datos.
 * El menú sólo se modifica tras confirmar la cuenta admin en el Worker.
 */
function syncClerkMirrorMenu(){
 "use strict";
 const root=document.getElementById("app");
 if(!root||!window.MutationObserver)return;
 const HINT_KEY="bellaquitas-qa-signed-ui-v1";
 const hintValid=()=>{try{
  const timestamp=Number(localStorage.getItem(HINT_KEY));
  return timestamp>0&&Date.now()-timestamp<48*60*60*1000&&timestamp<Date.now()+60000;
 }catch{return false;}};
 let approved=false,signedIn=hintValid(),clerk=null,checking=false,initialized=false;
 let epoch=0,activeEpoch=-1,rerun=false;
 const language=()=>document.documentElement.lang==="fr"?
  {account:"Mon compte",admin:"Administration",exit:"Déconnexion"}:
  {account:"Mi cuenta",admin:"Panel administrador",exit:"Cerrar sesión"};
 function patch(){
  if(!signedIn)return;
  const header=root.querySelector(":scope > .site-header");
  if(!header)return;
  const words=language();
  const top=header.querySelector(".nav-actions");
  const menu=header.querySelector("#site-menu .bf-community-account-actions");
  function replace(container,unique){
   if(!container)return;
   const all=Array.from(container.querySelectorAll("a"));
   for(const link of all){
    const href=link.getAttribute("href")||"";
    // No se debe presentar registro cuando una sesión Clerk está activa.
    // Eliminar el nodo y no limitarse a hidden: los estilos originales
    // pueden forzar display:flex!important dentro del menú móvil.
    if(href==="#/registro"||href==="/registro/"||
       (/crear cuenta|créer un compte|s'inscrire/i.test(link.textContent||"")&&
       href!=="/administracion/")){
     link.remove();
     continue;
    }
    if(href==="#/acceso"){
     link.href="/mi-cuenta/";
     link.textContent=words.account;
    }
   }
   // El panel es una acción NUEVA, no una cuenta de registro renombrada.
   const existing=container.querySelector('[data-clerk-qa-admin="'+unique+'"]');
   if(!approved){
    if(existing)existing.remove();
    return;
   }
   const panel=existing||document.createElement("a");
   panel.setAttribute("data-clerk-qa-admin",unique);
   panel.href="/administracion/";
   panel.target="_blank";
   panel.rel="noopener noreferrer";
   panel.className=unique==="mobile"?"btn btn-secondary":"btn btn-secondary btn-mini";
   if(panel.textContent!==words.admin)panel.textContent=words.admin;
   if(!existing){
    panel.addEventListener("click",event=>{
     if(event.defaultPrevented||event.button!==0||
        event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
     event.preventDefault(); // No reutilizar la portada en ningún fallback.
     let opened=null;
     try{opened=window.open(panel.href,"_blank");}catch{}
     if(opened){try{opened.opener=null;}catch{}}
     else {
      const warning=header.querySelector("#bf-qa-admin-new-tab-warning")||
       document.createElement("p");
      warning.id="bf-qa-admin-new-tab-warning";
      warning.setAttribute("role","status");
      warning.textContent="Tu navegador ha bloqueado otra pestaña. Mantén pulsado Panel administrador y elige Abrir en una pestaña nueva, o utiliza Chrome.";
      if(!warning.isConnected)container.appendChild(warning);
     }
    });
    const account=container.querySelector('a[href="/mi-cuenta/"]');
    if(account)account.insertAdjacentElement("afterend",panel);
    else container.appendChild(panel);
   }
  }
  replace(top,"desktop");
  replace(menu,"mobile");
  for(const oldEditor of header.querySelectorAll('a[href="#/editor"],a.admin-edit-top')){
   oldEditor.remove();
  }
  if(menu&&!menu.querySelector("#bf-qa-sign-out")){
   const signout=document.createElement("button");
   signout.id="bf-qa-sign-out";signout.type="button";
   signout.className="btn btn-secondary";
   signout.textContent=words.exit;
   signout.addEventListener("click",async()=>{
    signout.disabled=true;
    try{await clerk?.signOut();}catch{}
    try{localStorage.removeItem(HINT_KEY);}catch{}
    location.replace("/espejo/");
   });
   menu.appendChild(signout);
  }
  // Otras tarjetas/CTA también proceden del renderer invitado.
  // Dejarlas dirigidas a la cuenta, nunca a una segunda inscripción.
  for(const a of Array.from(root.querySelectorAll('a[href="#/acceso"],a[href="#/registro"]'))){
   a.href="/mi-cuenta/";
   if(/iniciar sesi[oó]n|se connecter|crear cuenta|créer un compte|registrarse|s'inscrire|ver en mi cuenta/i.test(a.textContent||""))
    a.textContent=words.account;
  }
 }
 const observer=new MutationObserver(()=>patch());
 // El SPA reescribe tanto el header completo como enlaces dentro de él.
 // Los cambios idempotentes anteriores evitan loops del MutationObserver.
 observer.observe(root,{childList:true,subtree:true});
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",patch,{once:true});
 else patch();
 async function check(){
  if(checking)return;
  checking=true;const ticket=epoch;activeEpoch=ticket;
  const current=()=>ticket===epoch&&!document.hidden;
  try{
   clerk=window.Clerk;
   if(!clerk)return; // La pista visual mantiene Mi cuenta, sin privilegios.
   if(!initialized&&typeof clerk.load==="function"){
    try{
     if(window.__internal_ClerkUICtor)await clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
     else await clerk.load();
    }catch{await clerk.load();}
    initialized=true;
   }
   if(!current())return;
   if(!clerk.isSignedIn){
    approved=false;
    if(signedIn){
     try{localStorage.removeItem(HINT_KEY);}catch{}
     signedIn=false;location.replace("/espejo/");return;
    }
    signedIn=false;return;
   }
   signedIn=true;
   try{localStorage.setItem(HINT_KEY,String(Date.now()));}catch{}
   patch(); // Solo navegación visual. Admin requiere JWT y rol validado.
   let token=await clerk.session?.getToken();
   if(!current())return;
   if(!token)token=await clerk.session?.getToken({skipCache:true});
   if(!current())return;
   if(!token){approved=false;patch();return;}
   const test=jwt=>fetch("/v1/qa/owner/me",{
    cache:"no-store",credentials:"omit",
    headers:{"Authorization":"Bearer "+jwt,"Accept":"application/json"}
   });
   let reply=await test(token);
   if(!current())return;
   if(reply.status===401){
    const fresh=await clerk.session?.getToken({skipCache:true});
    if(!current())return;
    if(fresh)reply=await test(fresh);
   }
   if(!current())return;
   if(!reply.ok){approved=false;patch();return;}
   const data=await reply.json();
   if(!current())return;
   approved=data?.profile?.role==="admin";
   patch();
  }catch{if(current()){approved=false;patch();}}
  finally{checking=false;if(rerun){rerun=false;scheduleCheck();}}
 }
 // Agrupar eventos del mismo regreso a la pestaña; nunca guardar JWT ni
 // reutilizar una autorización para llamadas al servidor. Cada acceso real
 // sigue validando identidad y rol en el servidor.
 let scheduled=null;
 function scheduleCheck(){
  if(document.hidden||scheduled!==null)return;
  if(checking){if(activeEpoch!==epoch)rerun=true;return;}
  scheduled=setTimeout(()=>{scheduled=null;if(!document.hidden)void check();},100);
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",scheduleCheck,{once:true});
 else scheduleCheck();
 window.addEventListener("load",scheduleCheck);
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden){
   ++epoch;rerun=false;
   if(scheduled!==null){clearTimeout(scheduled);scheduled=null;}
   approved=false;patch();
  }else scheduleCheck();
 });
 window.addEventListener("pageshow",scheduleCheck);
 window.addEventListener("focus",scheduleCheck);
 window.addEventListener("hashchange",()=>{if(signedIn)patch();});
 // Esperar al SDK, no sondear el API de permisos periódicamente.
 let tries=0;
 const probe=()=>{
  if(initialized||tries++>=8){clearInterval(interval);return;}
  scheduleCheck();
 };
 const interval=setInterval(probe,900);
}

function redirectLegacyLoginLinks() {
  "use strict";
  const access = new Set([
    "/acceso", "/registro", "/recuperar", "/restablecer",
    "/mi-espacio", "/tarjeta", "/perfil", "/panel", "/editor", "/puerta"
  ]);
  function guard() {
    const current = location.hash.startsWith("#") ? location.hash.slice(1) : "";
    if (access.has(current)) location.replace("/acceso/");
  }
  document.addEventListener("click", event => {
    const node = event.target;
    const link = node?.closest?.("a[href]");
    if (!link) return;
    let target;
    try { target = new URL(link.href, location.origin); } catch { return; }
    if (target.origin !== location.origin) return;
    if (!access.has(target.hash.slice(1))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    location.assign("/acceso/");
  }, true);
  document.addEventListener("submit", event => {
    if (!event.target?.closest?.(".auth-layout,.auth-panel")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    location.assign("/acceso/");
  }, true);
  window.addEventListener("hashchange", guard);
  guard();
}

let cachedClerkPublicInput=null;
let cachedClerkPublicOutput=null;
export async function decorateFirstPartyMirror(request, response) {
  if (!isPreviewHost(request) || request.method !== "GET" || !response ||
      response.status !== 200 || !["/espejo/", "/espejo/index.html"].includes(new URL(request.url).pathname))
    return response;
  const publicBody=publicMirrorBody(response);
  const html=publicBody??await response.text();
  const headers = new Headers(response.headers);
  headers.delete("Content-Length");
  if(publicBody!==undefined&&cachedClerkPublicInput===publicBody&&cachedClerkPublicOutput!==null)
    return new Response(cachedClerkPublicOutput,{status:200,headers});
  if (!html.includes("</body>")) return unavailable(503, "Espejo original no verificado");
  // El HTML contiene el CSP original del espejo: ampliar SOLO en QA
  // para comprobar Clerk dentro de la portada como en producción.
  const safeHtml = html
    .replace("script-src 'self' https://challenges.cloudflare.com",
      "script-src 'self' https://challenges.cloudflare.com https://clerk.bellaquitas.fr")
    .replace("connect-src 'self'",
      "connect-src 'self' https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr")
    .replace("frame-src 'self'",
      "frame-src 'self' https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr")
    .replace("form-action 'self'",
      "form-action 'self' https://accounts.bellaquitas.fr");
  const withGuard = safeHtml.replace("</body>", [
    '<script defer src="/espejo/clerk-entry-guard.js"></script>',
    '<script defer crossorigin="anonymous" src="https://clerk.bellaquitas.fr/npm/@clerk/ui@1/dist/ui.browser.js"></script>',
    '<script defer crossorigin="anonymous" data-clerk-publishable-key="' + CLERK_PUBLISHABLE_KEY + '" src="https://clerk.bellaquitas.fr/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script>',
    '<script defer src="/espejo/clerk-menu-sync.js"></script>',
    '</body>'
  ].join(""));
  if(publicBody!==undefined){cachedClerkPublicInput=publicBody;cachedClerkPublicOutput=withGuard;}
  return new Response(withGuard, {status: 200, headers});
}

function pageHtml(nonce) {
  const client = "(" + loginBrowser.toString() + ")();";
  return [
    '<!doctype html><html lang="es"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">',
    '<meta name="robots" content="noindex,nofollow">',
    '<title>Bellaquitas Fest · Iniciar sesión</title>',
    '<style> :root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at top,#35202d,#100b12 68%);font:16px/1.5 system-ui;color:#fff5ee}main{width:min(700px,calc(100% - 32px));margin:0 auto;padding:34px 0}header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}h1{font-size:clamp(27px,5vw,38px);color:#f1c981;margin:24px 0 8px}.panel{padding:clamp(18px,3vw,28px);background:#211820;border:1px solid #ab8662;border-radius:16px;box-shadow:0 16px 35px #0006}.muted{color:#d6c6d1}.brand{font-weight:900;letter-spacing:.08em;color:#f1c981}a{color:#f1c981}button{cursor:pointer;border:1px solid #86658a;border-radius:9px;color:#fff;background:#34263c;padding:8px 12px}#status{min-height:3em;line-height:1.6}.badge{font-size:12px;letter-spacing:.04em;color:#f1c981;margin:24px 0}#account{display:flex;justify-content:flex-end;min-height:12px}a:focus-visible,button:focus-visible{outline:2px solid #f1c981;outline-offset:3px}</style>',
    '</head><body><main><header><a class="brand" href="/espejo/">BELLAQUITAS FEST</a>',
    '<div><button id="lang-es" type="button">ES</button> <button id="lang-fr" type="button">FR</button></div></header>',
    '<p class="badge" data-i18n="qa">ENTORNO DE PRUEBAS · SOLO LECTURA</p>',
    '<section class="panel"><h1 data-i18n="title">Iniciar sesión</h1>',
    '<p class="muted" data-i18n="intro">Accede con Clerk. Tu ficha original permanece protegida.</p>',
    '<div id="account"></div><div id="sign-in"></div>',
    '<p id="status" role="status" aria-live="polite"></p>',
    '<nav id="owner-nav" hidden><p><a href="/mi-cuenta/">Mi cuenta</a> · <a href="/administracion/">Panel administrador</a></p></nav>',
    '<p class="muted" data-i18n="restricted">El panel de administración permanece bloqueado durante las pruebas.</p>',
    '<p><a href="/espejo/" data-i18n="home">Volver al inicio</a></p></section></main>',
    '<script defer crossorigin="anonymous" src="https://clerk.bellaquitas.fr/npm/@clerk/ui@1/dist/ui.browser.js"></script>',
    '<script defer crossorigin="anonymous" data-clerk-publishable-key="' + CLERK_PUBLISHABLE_KEY + '" src="https://clerk.bellaquitas.fr/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script>',
    '<script nonce="' + nonce + '">' + client + '</script></body></html>'
  ].join("\n");
}

/**
 * Devuelve null cuando la petición NO es del subdominio de QA.
 * En el subdominio bloquea accesos legacy / escrituras.
 */
export function firstPartyClerkPreviewRoute(request, env) {
  if (!isPreviewHost(request)) return null;
  if (!permittedQaEnv(env)) return unavailable(503, "Entorno de pruebas no habilitado");
  const url = new URL(request.url), path = url.pathname;
  if (request.method !== "GET" && request.method !== "HEAD")
    return unavailable(405, "Las operaciones están desactivadas en este entorno");
  if (path === "/" || path === "/inicio" || path === "/nueva" || path === "/nueva/")
    return Response.redirect(QA_FIRST_PARTY_ORIGIN + "/espejo/", 302);
  if (path === "/acceso")
    return Response.redirect(QA_FIRST_PARTY_ORIGIN + "/acceso/", 308);
  if (path === "/espejo/clerk-menu-sync.js") {
    return new Response("(" + syncClerkMirrorMenu.toString() + ")();", {
      headers: {...HEADERS, "Content-Type": "application/javascript; charset=utf-8"}
    });
  }
  if (path === "/espejo/clerk-entry-guard.js") {
    return new Response("(" + redirectLegacyLoginLinks.toString() + ")();", {
      headers: {...HEADERS, "Content-Type": "application/javascript; charset=utf-8"}
    });
  }
  if (path === "/acceso/") {
    const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
    const csp = [
      "default-src 'none'",
      "script-src 'nonce-" + nonce + "' https://clerk.bellaquitas.fr",
      "style-src 'self' 'unsafe-inline' https://clerk.bellaquitas.fr",
      "connect-src 'self' https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr",
      "frame-src https://accounts.bellaquitas.fr https://clerk.bellaquitas.fr",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data: https:",
      "form-action 'self' https://accounts.bellaquitas.fr",
      "base-uri 'none'", "object-src 'none'", "frame-ancestors 'none'"
    ].join("; ");
    return new Response(request.method === "HEAD" ? null : pageHtml(nonce), {
      status: 200, headers: {
        ...HEADERS, "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": csp
      }
    });
  }
  // El renderer histórico consulta esta ruta al arrancar. En QA Clerk
  // todavía NO hay vínculo firmado con perfiles legados: tratar el espejo
  // como visitante sin sesión BF, sin cookies ni acceso a puntos privados.
  // La ruta /v1/auth/clerk/me sí verifica Clerk por separado.
  if (path === "/v1/auth/me") {
    return new Response(JSON.stringify({authenticated: false, profile: null}), {
      status: 200, headers: {...HEADERS, "Content-Type": "application/json; charset=utf-8"}
    });
  }
  if (path === "/v1/auth/clerk/me" || path === "/health" ||
      path === "/v1/events" || path === "/v1/site" ||
      path === "/v1/rewards" || path === "/v1/promos" || path === "/v1/moments" ||
      path.startsWith("/espejo/") ||
      path === "/laboratorio/" || path === "/laboratorio") return null;
  return unavailable(404, "No disponible en la vista segura de pruebas");
}
