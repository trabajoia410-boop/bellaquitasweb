/* Bellaquitas: preview UI, no DB access, no auth and no writes. */
const HOST="bellaquitas-api-staging.bellaquitas-fest-410.workers.dev";
const HEAD={"Cache-Control":"no-store, max-age=0","X-Robots-Tag":"noindex,nofollow","X-Frame-Options":"DENY","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const SCRIPT="(()=>{\n\"use strict\";\nconst data={\n\"/mi-espacio\":[\"Mi cuenta\",\"Tu espacio personal · Bellaquitas Fest\",\"\\n<div class=\\\"dash-grid\\\">\\n <div>\\n  <div class=\\\"points-banner\\\"><div><div class=\\\"eyebrow\\\">TUS PUNTOS DISPONIBLES</div><div class=\\\"points-number\\\">—</div>\\n   <p>Tu saldo aparecerá al iniciar sesión con Clerk y vincular tu perfil.</p>\\n   <a href=\\\"#/tarjeta\\\" class=\\\"btn btn-primary btn-mini\\\">Ver mi tarjeta ↗</a></div><div class=\\\"points-symbol\\\">✦</div></div>\\n  <div class=\\\"metric-row\\\"><div class=\\\"metric\\\"><strong>—</strong><span>Visitas</span></div>\\n   <div class=\\\"metric\\\"><strong>—</strong><span>Tu nivel</span></div>\\n   <div class=\\\"metric\\\"><strong>—</strong><span>Puntos históricos</span></div></div>\\n  <div class=\\\"pane section-gap\\\"><div class=\\\"section-title\\\"><h2>Próximas experiencias</h2><a class=\\\"link-tiny\\\" href=\\\"#/agenda\\\">Ver todas ↗</a></div>\\n   <p class=\\\"muted\\\">La agenda se conectará a los eventos publicados.</p></div>\\n </div>\\n <div><div class=\\\"pane\\\"><div class=\\\"section-title\\\"><h2>Tu tarjeta de fidelidad</h2></div>\\n  <a href=\\\"#/tarjeta\\\"><img src=\\\"/espejo/assets/tarjeta-conejita-frente.webp\\\" alt=\\\"La tarjeta original con la conejita de Bellaquitas\\\" class=\\\"bf-account-original-card\\\" loading=\\\"eager\\\"/></a>\\n  <a class=\\\"btn btn-secondary btn-mini\\\" style=\\\"margin-top:15px\\\" href=\\\"#/tarjeta\\\">Abrir mi tarjeta ↗</a></div>\\n  <div class=\\\"pane section-gap\\\"><h2>Recompensas destacadas</h2><p class=\\\"muted\\\">Catálogo y canjes protegidos hasta verificar tu cuenta.</p>\\n  <a class=\\\"btn btn-secondary btn-mini\\\" href=\\\"#/premios\\\">Ver premios ↗</a></div></div>\\n</div>\"],\n\"/tarjeta\":[\"Mi tarjeta\",\"Tu tarjeta de fidelidad original\",\"\\n<section class=\\\"loyalty-profile\\\" aria-label=\\\"Tarjeta de fidelidad Bellaquitas Fest\\\">\\n <div class=\\\"loyalty-profile-header\\\"><div><div class=\\\"eyebrow\\\">BELLAQUITAS FEST · MEMBER CLUB</div>\\n  <h2>La tarjeta de fidelidad</h2><p>El diseño original de la web, preparado para tu nueva sesión Clerk.</p></div>\\n  <span class=\\\"loyalty-tier\\\">♛ Nivel: —</span></div>\\n <div class=\\\"loyalty-flip-controls\\\" role=\\\"group\\\" aria-label=\\\"Dos caras de la tarjeta\\\">\\n  <button type=\\\"button\\\" class=\\\"loyalty-face-button active\\\" data-action=\\\"loyalty-face\\\" data-face=\\\"front\\\" aria-pressed=\\\"true\\\">✦ Cara delantera</button>\\n  <button type=\\\"button\\\" class=\\\"loyalty-face-button\\\" data-action=\\\"loyalty-face\\\" data-face=\\\"back\\\" aria-pressed=\\\"false\\\">▦ Ver reverso</button>\\n </div>\\n <div class=\\\"loyalty-card-stage\\\">\\n  <div class=\\\"loyalty-card-face loyalty-front\\\" data-loyalty-face=\\\"front\\\">\\n   <img src=\\\"/espejo/assets/tarjeta-conejita-frente.webp\\\" alt=\\\"Tarjeta original con la conejita Bellaquitas\\\" loading=\\\"eager\\\"/>\\n   <button type=\\\"button\\\" class=\\\"loyalty-turn\\\" data-action=\\\"loyalty-face\\\" data-face=\\\"back\\\" aria-label=\\\"Mostrar reverso\\\">↻ Ver reverso</button>\\n  </div>\\n  <div class=\\\"loyalty-card-face loyalty-back\\\" data-loyalty-face=\\\"back\\\" hidden>\\n   <img src=\\\"/espejo/assets/tarjeta-qr-dorso.webp\\\" alt=\\\"Diseño del reverso original de la tarjeta\\\" loading=\\\"lazy\\\"/>\\n   <div class=\\\"loyalty-qr-overlay\\\"><div id=\\\"qr-code\\\"><span class=\\\"loyalty-qr-loading\\\">QR disponible después de iniciar sesión</span></div></div>\\n   <button type=\\\"button\\\" class=\\\"loyalty-turn\\\" data-action=\\\"loyalty-face\\\" data-face=\\\"front\\\" aria-label=\\\"Ver frente\\\">↻ Ver frente</button>\\n  </div>\\n </div>\\n <div class=\\\"loyalty-summary\\\">\\n  <div><span>Puntos disponibles</span><strong>—</strong></div>\\n  <div><span>Visitas registradas</span><strong>—</strong></div>\\n  <div><span>Tu nivel</span><strong>—</strong></div>\\n </div>\\n <p class=\\\"loyalty-note\\\">Los puntos, las visitas y tu código QR aparecerán solo tras verificar tu cuenta real con Clerk. No se crean ni se modifican saldos en esta vista.</p>\\n</section>\"],\n\"/premios\":[\"Recompensas\",\"Vista del catálogo\",\"<div class='cards'><article><h2>Entrada gratis</h2><p>Vista preliminar de recompensa.</p></article><article><h2>2×1 en shots</h2><p>Vista preliminar de recompensa.</p></article><article><h2>Foto profesional</h2><p>Vista preliminar de recompensa.</p></article></div>\"],\n\"/agenda\":[\"Eventos\",\"Experiencias próximas\",\"<article><h2>Próximamente</h2><p>Los eventos reales se consultarán desde la nueva web cuando esté conectada y publicada.</p></article>\"],\n\"/perfil\":[\"Mi perfil\",\"Acceso nuevo mediante Clerk\",\"<article><h2>Correo electrónico y Google</h2><p>Clerk sustituirá al sistema anterior. Esta demo no inicia sesiones ni crea usuarios.</p><em>Clerk real aún no activado en este enlace</em></article>\"],\n\"/panel\":[\"Panel de administrador\",\"Administración de Bellaquitas\",\"<div class='cards'><article><h2>Socios y roles</h2><p>Gestión de usuarios y permisos desde el panel protegido.</p></article><article><h2>Eventos</h2><p>Crear y modificar los eventos.</p></article><article><h2>Fidelidad</h2><p>Gestión de tarjetas y recompensas.</p></article><article><h2>Seguridad</h2><p>El acceso final exige sesión y reverificación administrativa.</p></article></div>\"],\n\"/editor\":[\"Editor web\",\"Personalización de la página\",\"<div class='cards'><article><h2>Plantillas completas</h2><p>Diseños de página agrupados por categorías.</p></article><article><h2>Barra y menú</h2><p>Tipografías, logos, colores e iconos.</p></article><article><h2>Tarjetas y ventanas</h2><p>Configuración visual de componentes.</p></article></div>\"],\n\"/puerta\":[\"Control de puerta\",\"Accesos protegidos\",\"<article><h2>Validación por QR</h2><p>Requiere una cuenta con permiso de puerta. No se hacen validaciones desde esta vista.</p></article>\"]\n};\nconst title=document.getElementById(\"title\"),sub=document.getElementById(\"sub\"),out=document.getElementById(\"content\"),crumb=document.getElementById(\"crumb\");\nfunction render(){\n const path=location.hash.slice(1),d=data[path]||data[\"/mi-espacio\"];\n title.textContent=d[0];sub.textContent=d[1];crumb.textContent=d[0];out.innerHTML=d[2];\n document.querySelectorAll(\".side-link,.mobile-appbar a\").forEach(a=>{\n const active=a.getAttribute(\"href\")===\"#\"+(data[path]?path:\"/mi-espacio\");\n a.classList.toggle(\"active\",active);\n if(active)a.setAttribute(\"aria-current\",\"page\");else a.removeAttribute(\"aria-current\");\n });\n}\ndocument.addEventListener(\"click\",event=>{\n const button=event.target.closest?.('[data-action=\"loyalty-face\"]');\n if(!button)return;\n const selected=button.getAttribute(\"data-face\");\n if(selected!==\"front\"&&selected!==\"back\")return;\n const front=document.querySelector(\".loyalty-front\"),back=document.querySelector(\".loyalty-back\");\n if(!front||!back)return;\n front.hidden=selected!==\"front\";back.hidden=selected!==\"back\";\n document.querySelectorAll(\".loyalty-face-button\").forEach(b=>{\n  const active=b.getAttribute(\"data-face\")===selected;\n  b.classList.toggle(\"active\",active);b.setAttribute(\"aria-pressed\",String(active));\n });\n});\nwindow.addEventListener(\"hashchange\",render);render();\n})();";
const DEMO_HTML="<!doctype html><html lang=\"es\"><head><meta charset=\"utf-8\"/><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"/>\n<meta name=\"robots\" content=\"noindex,nofollow\"/><title>Bellaquitas Fest · Nueva versión de pruebas</title>\n<link rel=\"stylesheet\" href=\"/espejo/styles.css\"/><style>\n.bf-account-original-card{display:block;width:100%;max-width:480px;border-radius:16px;box-shadow:0 8px 30px #0005}\n\n:root{color-scheme:dark;--gold:#eac581}*{box-sizing:border-box}\nbody{margin:0;background:#100a12;color:#fcf5ee;font-family:system-ui,-apple-system,Arial,sans-serif}a{color:inherit;text-decoration:none}button{font:inherit;cursor:pointer}\n#app,.app-shell{min-height:100vh}.app-shell{display:grid;grid-template-columns:260px minmax(0,1fr);background:radial-gradient(circle at 80% 0,#593657,transparent 50%),#100a12}\n.sidebar{position:sticky;top:0;height:100vh;display:flex;flex-direction:column;overflow-y:auto;padding:25px 14px;background:#190d1b;border-right:1px solid #754d67}\n.side-head{display:flex;align-items:center;gap:10px;padding:5px 8px 26px}.brand{font-weight:900;color:var(--gold)}.side-group{display:grid;gap:4px;margin-bottom:15px}\n.side-caption{padding:10px;color:#b397a8;font-weight:900;letter-spacing:.15em;font-size:.65rem;text-transform:uppercase}\n.side-link{display:flex;gap:10px;align-items:center;padding:12px;border-radius:11px;color:#dbbfce;font-weight:700;font-size:.85rem}\n.side-link:hover,.side-link.active{background:#4d3042;color:var(--gold)}\n.side-link .ico{width:24px;text-align:center}.side-bottom{margin-top:auto;border-top:1px solid #65455e;padding:17px 10px;font-size:.77rem;color:#bda8b9}\n.app-main{min-width:0;padding:30px clamp(16px,5vw,65px) 70px}.app-top{display:flex;align-items:center;gap:16px;justify-content:space-between;flex-wrap:wrap;font-size:.77rem;color:#c9a6be}\n.app-top .pill{border:1px solid #917149;background:#32251b;padding:8px 11px;border-radius:20px;color:var(--gold);font-weight:800}\nh1{font-size:clamp(2rem,5vw,3.2rem);letter-spacing:-.05em;margin:30px 0 2px}.lead{color:#c3b0c3;margin:0 0 24px}\n.note,.warning{border:1px solid #8e724d;color:#ebd3a2;background:#34251d;padding:15px;border-radius:14px;line-height:1.6;font-size:.84rem;margin:0 0 25px}\n.cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}article{background:linear-gradient(145deg,#302137,#1e1422);border:1px solid #694d65;border-radius:19px;padding:22px;min-height:155px}\narticle small{color:var(--gold);font-size:.68rem;font-weight:900;letter-spacing:.15em}article h2{margin:7px 0;font-size:1.3rem}\narticle p{color:#c9bac9;font-size:.87rem;line-height:1.65}article a{font-size:.83rem;color:var(--gold);font-weight:800}\narticle em{display:inline-block;font-style:normal;color:#f2cf8e;border:1px solid #795e46;padding:6px 10px;border-radius:25px;font-size:.73rem}\n.member-card{max-width:570px;aspect-ratio:1.65;border:1px solid #d4a564;border-radius:22px;background:radial-gradient(circle at 70% 35%,#7b436f,transparent 58%),linear-gradient(125deg,#251126,#542344,#170d1d);display:flex;flex-direction:column;justify-content:space-between;padding:clamp(17px,4vw,28px);margin-bottom:25px}\n.member-card strong{color:#f4daaa}.member-card h2{font-size:clamp(1.5rem,5vw,2.8rem)}.member-card small{color:#d7c0d2}\n.bf-clerk-entry{margin:16px 0 24px}.bf-clerk-entry a{display:inline-flex;min-height:46px;align-items:center}.bf-clerk-entry p{font-size:.77rem;color:#dbc9cf;line-height:1.5}\n.mobile-appbar{display:none}\n@media(max-width:800px){.app-shell{display:block;padding-bottom:calc(80px + env(safe-area-inset-bottom,0px))}.sidebar{display:none}.app-main{padding:20px 14px 55px}\n.cards{grid-template-columns:1fr}.mobile-appbar{position:fixed;bottom:0;left:0;right:0;z-index:30;display:flex;background:#220e20ed;backdrop-filter:blur(12px);border-top:1px solid #6d4763;padding-bottom:env(safe-area-inset-bottom,0px)}\n.mobile-appbar a{flex:1;min-width:0;text-align:center;padding:11px 4px;color:#c2adbd;font-size:.72rem;font-weight:800}\n.mobile-appbar a.active{color:var(--gold)}.mobile-appbar .ico{display:block;font-size:1.2rem}\n}\n@media(max-width:360px){.mobile-appbar a{font-size:.62rem}}\n@media(prefers-reduced-motion:reduce){*,*:before,*:after{transition:none!important}}\n</style></head>\n<body><div id=\"app\"><div class=\"app-shell\">\n<aside class=\"sidebar\"><div class=\"side-head\"><a class=\"brand\" href=\"#/mi-espacio\">♛ BELLAQUITAS FEST</a></div>\n<div class=\"side-group\"><div class=\"side-caption\">Mi comunidad</div>\n<a class=\"side-link active\" href=\"#/mi-espacio\"><span class=\"ico\">⌂</span>Mi cuenta</a>\n<a class=\"side-link\" href=\"#/tarjeta\"><span class=\"ico\">▣</span>Mi tarjeta</a>\n<a class=\"side-link\" href=\"#/premios\"><span class=\"ico\">✦</span>Recompensas</a>\n<a class=\"side-link\" href=\"#/agenda\"><span class=\"ico\">▦</span>Eventos</a>\n<a class=\"side-link\" href=\"#/perfil\"><span class=\"ico\">◉</span>Perfil y Clerk</a></div>\n<div class=\"side-group\"><div class=\"side-caption\">Administración · Vista previa</div>\n<a class=\"side-link\" href=\"#/panel\"><span class=\"ico\">♛</span>Panel administrador</a>\n<a class=\"side-link\" href=\"#/editor\"><span class=\"ico\">✎</span>Editor web</a>\n<a class=\"side-link\" href=\"#/puerta\"><span class=\"ico\">⊞</span>Control de puerta</a>\n</div><div class=\"side-bottom\">Demo de interfaz. Sin sesiones reales, usuarios ni puntos.</div></aside>\n<main class=\"app-main\">\n<div class=\"app-top\"><div>BELLAQUITAS / <strong id=\"crumb\">Mi cuenta</strong></div><span class=\"pill\">NUEVA VERSIÓN · PRUEBA VISUAL</span></div>\n<h1 id=\"title\">Mi cuenta</h1><p id=\"sub\" class=\"lead\">Tu espacio personal</p>\n<div class=\"note\"><strong>Esta es la nueva interfaz en pruebas.</strong> Puedes probar el menú móvil y las secciones. Ya puedes probar el inicio de sesión con Clerk de desarrollo desde el botón inferior. La vinculación con tu ficha real todavía no está habilitada; no modificamos cuentas, puntos, sellos ni permisos reales.</div>\n<div class=\"bf-clerk-entry\"><a class=\"btn btn-primary\" href=\"/__qa/clerk/\">Iniciar sesión con Clerk · Pruebas</a><p>Acceso Clerk de desarrollo. No modifica tu cuenta ni puntos reales.</p></div>\n<div id=\"content\" aria-live=\"polite\"></div>\n</main><nav class=\"mobile-appbar\" aria-label=\"Mi cuenta\">\n<a href=\"#/mi-espacio\" class=\"active\"><span class=\"ico\">⌂</span>Cuenta</a>\n<a href=\"#/tarjeta\"><span class=\"ico\">▣</span>Tarjeta</a>\n<a href=\"#/agenda\"><span class=\"ico\">▦</span>Eventos</a>\n<a href=\"#/perfil\"><span class=\"ico\">◉</span>Perfil</a>\n</nav></div></div>\n<script src=\"/espejo/account-mobile-menu.js\" defer></script>\n<script src=\"/nueva/demo.js\" defer></script></body></html>";

/* The only full public-site visual source is the immutable Cloudflare
 * mirror. This iframe restores ORIGINAL hero and second MP4, marquees,
 * media, typography and responsive sections without copying any bytes.
 * The new account preview remains explicitly non-authenticated. */
const SITE_CSS=String.raw`
.bf-original-view{display:block;min-height:100dvh;background:#100a12}
.bf-original-toolbar{position:fixed;z-index:40;bottom:calc(15px + env(safe-area-inset-bottom,0px));left:15px;min-height:0;border-radius:17px;background:#150b18ed;display:flex;align-items:center;
 justify-content:space-between;gap:14px;padding:9px clamp(12px,3vw,36px);
 border-bottom:1px solid #a47d53;flex-wrap:wrap}
.bf-original-toolbar strong{display:none}
.bf-original-toolbar span{display:none}
.bf-original-toolbar a{display:inline-flex;align-items:center;justify-content:center;
 min-height:42px;padding:10px 15px;border-radius:12px;background:#b78d56;color:#160b16;
 font-size:.85rem;font-weight:900}
.bf-original-frame{display:block;width:100%;height:100dvh;border:0;background:#0b090c}
body.bf-preview-home #app{display:none!important}
body:not(.bf-preview-home) .bf-original-view{display:none!important}
.bf-return-home{display:inline-flex;align-items:center;margin:0 0 13px;color:#f0c987;
 font-size:.85rem;font-weight:800}
@media(max-width:620px){
 .bf-original-toolbar{gap:4px;min-height:0}
 .bf-original-toolbar strong{font-size:.75rem}
 .bf-original-toolbar span{font-size:.66rem}
 .bf-original-toolbar a{font-size:.75rem;padding:8px 12px}
 .bf-original-frame{height:100dvh}
}`;
const FULL_HTML=DEMO_HTML
 .replace("<style>","<style>\\n"+SITE_CSS)
 .replace('<body><div id="app">',`<body class="bf-preview-home">
<section class="bf-original-view" aria-label="Portada original de Bellaquitas Fest">
 <div class="bf-original-toolbar">
  <div><strong>♛ BELLAQUITAS FEST</strong> <span>· Portada original con vídeos · Pruebas visuales</span></div>
  <a href="#/mi-espacio">Mi cuenta · Nueva interfaz ☰</a>
  <a href="/__qa/clerk/" aria-label="Iniciar sesión con Clerk de desarrollo">Acceso Clerk</a>
 </div>
 <iframe class="bf-original-frame" id="bf-real-web-preview"
  src="/espejo/?admin_embed=1&bf_preview_guest=1#/" title="Portada original con vídeos de Bellaquitas Fest"
  referrerpolicy="same-origin"></iframe>
</section>
<div id="app">`)
 .replace('<h1 id="title">', '<a class="bf-return-home" href="#/">← Ver portada original con vídeos</a><h1 id="title">');
const SITE_SWITCH_JS=String.raw`
(()=>{
 "use strict";
 const frame=document.getElementById("bf-real-web-preview");
 const sync=()=>{
  const p=location.hash.slice(1);
  const home=!p||p==="/"||p==="/inicio";
  document.body.classList.toggle("bf-preview-home",home);
  // Suspend video playback when leaving the full-site preview.
  try{
   const videos=frame?.contentDocument?.querySelectorAll("video")||[];
   for(const video of videos){
    if(home && video.paused)video.play().catch(()=>{});
    if(!home && !video.paused)video.pause();
   }
  }catch{}
  window.scrollTo({top:0,behavior:"auto"});
 };
 function routeFromIframe(event){
  const target=event.target;
  // This frame is a visual reference, never an entry point to legacy auth.
  if(target?.closest?.('[data-action="google-login"],[data-action="logout"],.auth-panel button,.auth-layout button')){
   event.preventDefault();event.stopImmediatePropagation();
   location.assign("/__qa/clerk/");return;
  }
  const link=target?.closest?.("a[href]");
  if(!link)return;
  let dest;
  try{dest=new URL(link.href,location.origin)}catch{return}
  if(dest.origin!==location.origin)return;
  const route=dest.hash.slice(1);
  const access=["/acceso","/registro","/recuperar","/restablecer",
   "/mi-espacio","/tarjeta","/premios","/perfil","/panel","/editor","/puerta"];
  if(access.includes(route)){
   event.preventDefault();event.stopImmediatePropagation();
   if(["/acceso","/registro","/recuperar","/restablecer"].includes(route))location.assign("/__qa/clerk/");
   else location.hash=route==="/editor"?"#/editor":route==="/panel"?"#/panel":"#/mi-espacio";
  }
 }
 frame?.addEventListener("load",()=>{
  try{
   frame.contentDocument?.addEventListener("click",routeFromIframe,true);
   // No access to legacy sign-in or personal data from the full-site facade.
   frame.contentDocument?.addEventListener("submit",event=>{
    const form=event.target;
    if(form?.closest?.(".auth-layout,.auth-panel")){
     event.preventDefault();event.stopImmediatePropagation();
     location.hash="#/mi-espacio";
    }
   },true);
  }catch{}
 });
 window.addEventListener("hashchange",sync);
 sync();
})();`;
const FULL_JS=SCRIPT+"\n"+SITE_SWITCH_JS;
const CSP="default-src 'none'; script-src 'self'; script-src-attr 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; frame-ancestors 'none'; frame-src 'self'; base-uri 'none'; object-src 'none'";
export function newVersionPreviewRoute(request,env){
 const u=new URL(request.url),p=u.pathname;
 if(p!=="/nueva"&&p!=="/nueva/"&&p!=="/nueva/demo.js")return null;
 if(env?.SITE_MODE==="production"||env?.STAGING_MUTATIONS!=="disabled"||env?.ALLOW_NEW_ACCOUNTS!=="no"||u.hostname!==HOST)
  return new Response("Vista no disponible",{status:404,headers:HEAD});
 if(request.method!=="GET"&&request.method!=="HEAD")return new Response("Método no permitido",{status:405,headers:HEAD});
 if(p==="/nueva")return Response.redirect(u.origin+"/nueva/",308);
 const isScript=p.endsWith("/demo.js");
 return new Response(request.method==="HEAD"?null:isScript?FULL_JS:FULL_HTML,{headers:{...HEAD,"Content-Type":isScript?"application/javascript; charset=utf-8":"text/html; charset=utf-8","Content-Security-Policy":CSP}});
}
