/**
 * Bellaquitas Fest — menú lateral móvil dentro de Mi cuenta.
 * Mejora visual independiente de la autenticación y de los datos reales.
 * El mismo código sirve en la web y en el espejo aislado de Cloudflare.
 */
export function setupMobileAccountMenu(doc) {
 "use strict";
 if(!doc?.createElement||!doc?.querySelector)return;
 if(doc.getElementById("bf-account-mobile-styles"))return;
 const sheet=doc.createElement("style");
 sheet.id="bf-account-mobile-styles";
 sheet.textContent=`
 .bf-account-menu-tab,.bf-account-drawer-overlay,.bf-account-drawer-close{display:none}
 @media(max-width:800px){
  .app-shell .sidebar{
   display:flex!important;position:fixed!important;
   top:0!important;right:0!important;bottom:0!important;left:auto!important;
   z-index:1102!important;width:min(326px,88vw)!important;max-width:100vw!important;
   height:100dvh!important;min-height:0!important;
   padding:20px 15px calc(18px + env(safe-area-inset-bottom,0px))!important;
   box-shadow:-14px 0 45px #0009!important;border-left:1px solid #6a4253!important;
   border-right:0!important;overflow-y:auto!important;overscroll-behavior:contain;
   transform:translateX(103%);visibility:hidden;
   transition:transform .23s ease,visibility .23s;
   -webkit-overflow-scrolling:touch;
  }
  .app-shell.bf-account-drawer-open .sidebar{
   transform:translateX(0);visibility:visible;
  }
  .app-shell .bf-account-drawer-overlay{
   display:block;position:fixed;inset:0;
   width:100%;height:100%;border:0;border-radius:0;
   background:rgba(3,2,8,.72);z-index:1101;
   opacity:0;visibility:hidden;pointer-events:none;
   transition:opacity .23s ease,visibility .23s;
  }
  .app-shell.bf-account-drawer-open .bf-account-drawer-overlay{
   opacity:1;visibility:visible;pointer-events:auto;
  }
  .app-shell .bf-account-drawer-close{
   display:inline-flex;align-items:center;justify-content:center;
   min-width:44px;min-height:44px;border:1px solid #795160;
   color:#f8dfd1;background:#2c1927;border-radius:12px;
   margin:0 3px 0 auto;font-size:1.25rem;
  }
  .app-shell .sidebar .side-head{
   display:flex;align-items:center;gap:6px;padding-bottom:12px;
  }
  .app-shell .sidebar .side-head .brand{min-width:0;flex:1}
  .app-shell .mobile-appbar .bf-account-menu-tab{
   display:flex!important;align-items:center;justify-content:center;
   flex-direction:column;gap:2px;flex:1 1 0!important;
   min-width:0!important;min-height:59px!important;
   padding:9px 2px!important;margin:0;border:0;border-radius:0;
   background:transparent;color:#f6c989;font-size:clamp(.55rem,2.2vw,.72rem);
   font-weight:800;white-space:nowrap;
  }
  .app-shell .mobile-appbar .bf-account-menu-tab .ico{
   display:block;font-size:1.24rem;line-height:1.1;
  }
  .app-shell .mobile-appbar .bf-account-menu-tab[aria-expanded="true"]{
   color:#fff;background:#4b2738;
  }
  .app-shell .sidebar .side-link{min-height:46px}
  .app-shell .sidebar .side-bottom{padding-bottom:8px}
 }
 @media(min-width:801px){
  .app-shell .bf-account-drawer-overlay,.app-shell .bf-account-drawer-close,
  .app-shell .bf-account-menu-tab{display:none!important}
 }
 @media(prefers-reduced-motion:reduce){
  .app-shell .sidebar,.app-shell .bf-account-drawer-overlay{transition:none!important}
 }`;
 (doc.head||doc.documentElement).appendChild(sheet);
 const isMobile=()=>doc.defaultView?.matchMedia?.("(max-width:800px)")?.matches??false;
 let currentShell=null;
 let lastFocused=null;
 const mobileLabel=()=>{
  const fr=doc.documentElement.lang==="fr";
  return fr?{menu:"Menu",open:"Ouvrir le menu de mon compte",
   close:"Fermer le menu de mon compte"}:
   {menu:"Menú",open:"Abrir menú de Mi cuenta",close:"Cerrar menú de Mi cuenta"};
 };
 function setOpen(open,restoreFocus=true){
  const shell=currentShell;
  if(!shell?.isConnected)return;
  const side=shell.querySelector(".sidebar");
  const toggle=shell.querySelector(".bf-account-menu-tab");
  const overlay=shell.querySelector(".bf-account-drawer-overlay");
  if(!side||!toggle||!overlay)return;
  const actual=!!open&&isMobile();
  const previouslyOpen=shell.classList.contains("bf-account-drawer-open");
  if(actual&&!previouslyOpen)lastFocused=doc.activeElement;
  shell.classList.toggle("bf-account-drawer-open",actual);
  const tr=mobileLabel();
  toggle.setAttribute("aria-expanded",String(actual));
  toggle.setAttribute("aria-label",actual?tr.close:tr.open);
  side.toggleAttribute("inert",isMobile()&&!actual);
  side.setAttribute("aria-hidden",String(isMobile()&&!actual));
  overlay.setAttribute("aria-hidden",String(!actual));
  if(actual){
   shell.querySelector(".bf-account-drawer-close")?.focus({preventScroll:true});
  }else if(previouslyOpen&&restoreFocus){
   const target=lastFocused?.isConnected?lastFocused:toggle;
   target?.focus?.({preventScroll:true});
  }
 }
 function ensure(){
  const shell=doc.querySelector("#app > .app-shell");
  if(!shell){
   currentShell=null;lastFocused=null;
   return;
  }
  if(currentShell===shell&&shell.querySelector(".bf-account-menu-tab")){
   // La anchura puede cambiar de desktop a móvil sin regenerar la página.
   const side=shell.querySelector(".sidebar");
   if(side){
    side.toggleAttribute("inert",isMobile()&&!shell.classList.contains("bf-account-drawer-open"));
    side.setAttribute("aria-hidden",String(isMobile()&&!shell.classList.contains("bf-account-drawer-open")));
   }
   return;
  }
  currentShell=shell;
  const side=shell.querySelector(".sidebar");
  const head=side?.querySelector(".side-head");
  const mobileBar=shell.querySelector(".mobile-appbar");
  if(!side||!head||!mobileBar)return;
  const toggle=doc.createElement("button");
  toggle.type="button";
  toggle.className="bf-account-menu-tab";
  toggle.setAttribute("aria-controls","bf-account-drawer");
  toggle.setAttribute("aria-expanded","false");
  toggle.setAttribute("aria-label",mobileLabel().open);
  const icon=doc.createElement("span");
  icon.className="ico";icon.setAttribute("aria-hidden","true");
  icon.textContent="☰";
  const text=doc.createElement("span");
  text.textContent=mobileLabel().menu;
  toggle.append(icon,text);
  mobileBar.append(toggle);
  const close=doc.createElement("button");
  close.type="button";close.className="bf-account-drawer-close";
  close.textContent="×";close.setAttribute("aria-label",mobileLabel().close);
  head.append(close);
  const overlay=doc.createElement("button");
  overlay.className="bf-account-drawer-overlay";overlay.type="button";
  overlay.setAttribute("aria-label",mobileLabel().close);
  overlay.setAttribute("aria-hidden","true");
  shell.append(overlay);
  side.id="bf-account-drawer";
  side.setAttribute("role","navigation");
  side.setAttribute("aria-label",doc.documentElement.lang==="fr"?
   "Rubriques de mon compte":"Secciones de Mi cuenta");
  setOpen(false,false);
 }
 function click(event){
  const target=event.target;
  if(!(target instanceof doc.defaultView.Element))return;
  if(target.closest(".bf-account-menu-tab")){
   event.preventDefault();setOpen(!currentShell?.classList.contains("bf-account-drawer-open"));
  }else if(target.closest(".bf-account-drawer-close,.bf-account-drawer-overlay")){
   event.preventDefault();setOpen(false);
  }else if(target.closest(".app-shell .sidebar a[href],.app-shell .sidebar [data-action='logout']")){
   setOpen(false,false);
  }
 }
 let start=null;
 function touchStart(event){
  if(!isMobile()||!currentShell?.isConnected||event.touches.length!==1)return;
  const el=event.target;
  if(el?.closest?.("input,textarea,select,video,dialog,.loyalty-card-stage,.editor-preview-wrap"))return;
  const touch=event.touches[0];
  const open=currentShell.classList.contains("bf-account-drawer-open");
  if(!open&&touch.clientX<doc.documentElement.clientWidth-54)return;
  if(open&&!el?.closest?.(".sidebar,.bf-account-drawer-overlay"))return;
  start={x:touch.clientX,y:touch.clientY,open};
 }
 function touchEnd(event){
  if(!start||!isMobile()||!event.changedTouches?.length){start=null;return;}
  const touch=event.changedTouches[0],dx=touch.clientX-start.x,dy=touch.clientY-start.y;
  if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.7){
   if(!start.open&&dx<0)setOpen(true);
   else if(start.open&&dx>0)setOpen(false);
  }
  start=null;
 }
 doc.addEventListener("click",click);
 doc.addEventListener("keydown",event=>{
  if(event.key==="Escape"&&currentShell?.classList.contains("bf-account-drawer-open")){
   event.preventDefault();setOpen(false);
  }
 });
 doc.addEventListener("touchstart",touchStart,{passive:true});
 doc.addEventListener("touchend",touchEnd,{passive:true});
 doc.defaultView?.addEventListener("resize",()=>{
  if(!isMobile())setOpen(false,false);
  ensure();
 });
 const root=doc.getElementById("app");
 if(root){
  const observer=new MutationObserver(()=>ensure());
  observer.observe(root,{childList:true});
 }
 ensure();
}
if(typeof document!=="undefined")setupMobileAccountMenu(document);
