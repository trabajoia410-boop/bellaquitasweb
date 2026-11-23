#!/usr/bin/env node
/**
 * E2E Mi cuenta, móvil real (Chromium/WebKit) sobre staging.
 * Perfiles FICTICIOS interceptados en el navegador; no se abre una sesión
 * real ni se escribe en D1, usuarios, puntos, visitantes o Clerk.
 */
import assert from "node:assert/strict";
import {chromium,webkit} from "playwright";

const BASE="https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev";
const EXAMPLE_USER={
 id:"11111111-1111-4111-8111-111111111111",
 name:"Socio de prueba",role:"socio",member_code:"MBR-QAONLY12345",
 points:0,lifetime_points:0,visits:0,
 created_at:"2026-01-01T12:00:00Z"
};
const BROWSERS=[
 ["Chromium Android",chromium,{width:390,height:844}, "socio"],
 ["WebKit iPhone",webkit,{width:390,height:844}, "socio"],
 ["Chromium admin",chromium,{width:360,height:780}, "admin"]
];
for(const [label,engine,viewport,role] of BROWSERS){
 const browser=await engine.launch({headless:true});
 try{
  const context=await browser.newContext({
   viewport,locale:"es-ES",reducedMotion:"reduce",
   serviceWorkers:"block",isMobile:true,hasTouch:true
  });
  const profile={...EXAMPLE_USER,role};
  const writes=[],errors=[];
  await context.route(url=>url.origin===BASE&&url.pathname.startsWith("/v1/"),
   async route=>{
    const req=route.request(),pathname=new URL(req.url()).pathname;
    if(!["GET","HEAD"].includes(req.method())){
     writes.push(req.method()+" "+pathname);
     return route.fulfill({status:403,body:"Staging: test does not write"});
    }
    let data;
    if(pathname==="/v1/auth/me")data={authenticated:true,profile};
    else if(pathname==="/v1/site")data={
     site:{hero_text:"Bellaquitas Fest",announcement:"Vive el momento",
      page_settings:{},updated_at:"2026-01-01T12:00:00Z"}
    };
    else if(pathname==="/v1/admin/members"||pathname==="/v1/door/members")
     data={items:[profile]};
    else if(pathname==="/v1/auth/email/status")
     data={login:false,registration:false,adminLink:false};
    else data={items:[]};
    await route.fulfill({status:200,contentType:"application/json",body:JSON.stringify(data)});
   });
  const page=await context.newPage();
  page.on("pageerror",e=>errors.push(e.message));
  const r=await page.goto(BASE+"/espejo/#/mi-espacio",{
   waitUntil:"domcontentloaded",timeout:60000
  });
  assert.equal(r.status(),200,label+" mirror site must be reachable");
  const toggle=page.locator("#app > .app-shell .bf-account-menu-tab");
  await toggle.waitFor({state:"visible",timeout:20000});
  const sidebar=page.locator("#app > .app-shell .sidebar");
  assert.equal(await toggle.getAttribute("aria-expanded"),"false",label);
  assert.equal(await sidebar.getAttribute("aria-hidden"),"true",label);
  await toggle.click();
  assert.equal(await toggle.getAttribute("aria-expanded"),"true",label);
  assert.equal(await sidebar.getAttribute("aria-hidden"),"false",label);
  assert.equal(await sidebar.locator(".side-link[href='#/mi-espacio']").count(),1);
  assert.equal(await sidebar.locator(".side-link[href='#/perfil']").count(),1);
  assert.equal(await sidebar.locator(".side-link[href='#/tarjeta']").count(),1);
  assert.equal(await sidebar.locator(".side-link[href='#/panel']").count(),role==="admin"?1:0,
   label+" must not reveal admin section to ordinary members");
  // Tap outside closes without navigation or any privileged request.
  await page.locator(".bf-account-drawer-overlay").click({position:{x:20,y:200}});
  assert.equal(await toggle.getAttribute("aria-expanded"),"false",label);
  await toggle.click();
  await page.keyboard.press("Escape");
  assert.equal(await toggle.getAttribute("aria-expanded"),"false",label);
  await toggle.click();
  await sidebar.locator(".side-link[href='#/perfil']").click();
  await page.waitForURL(/#\/perfil$/, {timeout:15000});
  const nextToggle=page.locator("#app > .app-shell .bf-account-menu-tab");
  await nextToggle.waitFor({state:"visible",timeout:15000});
  assert.equal(await nextToggle.getAttribute("aria-expanded"),"false",label+
   " new page must leave drawer closed and rebuild it");
  // Responsive desktop navigation remains left-hand sidebar; bottom toggle hidden.
  await page.setViewportSize({width:1060,height:840});
  assert.equal(await nextToggle.isVisible(),false,label);
  assert.equal(await page.locator("#app > .app-shell .sidebar").isVisible(),true,label);
  await page.waitForFunction(()=>
   document.querySelector("#app > .app-shell .sidebar")?.getAttribute("aria-hidden")==="false",
   null,{timeout:4000});
  assert.deepEqual(writes,[],label+" navigation should never write real data");
  assert.deepEqual(errors,[],label+" JavaScript console errors");
  await context.close();
  console.log("OK: "+label+" Mi cuenta menu, sidebar, tabs, keyboard and responsive desktop, no writes.");
 }finally{await browser.close();}
}
