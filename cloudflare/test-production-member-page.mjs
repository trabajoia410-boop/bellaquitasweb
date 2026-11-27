import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {productionMemberPage} from "./production-member-page.js";
import {clerkLoginPage} from "./clerk-login-page.js";
import {adminConsoleRoute} from "./admin-console.js";
import worker from "./bellaquitas-api-staging.js";
const ORIGIN="https://bellaquitas.fr";
const pages=["/mi-espacio/","/mi-cuenta/","/eventos/","/moments/","/entradas/","/premios/","/mi-espacio/administracion/"];
const req=(p,o={})=>new Request(ORIGIN+p,o);
const env={SITE_MODE:"production",PUBLISH_APPROVED:"yes",FINAL_ORIGIN_RECONCILED:"yes",BACKUP_KEY_CUSTODIED:"yes",FREE_TIER_BILLING_VERIFIED:"yes",FREE_TIER_CPU_VERIFIED:"yes",PUBLIC_ORIGIN:ORIGIN,STAGING_MUTATIONS:"enabled",ALLOW_NEW_ACCOUNTS:"yes",EMAIL_AUTH_ENABLED:"no",EMAIL_REGISTRATION_ENABLED:"no",ADMIN_EMAIL_LINK_ENABLED:"no",SUGGESTIONS_ENABLED:"yes",CLERK_UI_ENABLED:"yes",CLERK_JWT_ENABLED:"yes",CLERK_EXCHANGE_ENABLED:"yes",CLERK_ADMIN_STEPUP_ENABLED:"yes",CLERK_ISSUER:"https://clerk.bellaquitas.fr",CLERK_ALLOWED_ORIGIN:ORIGIN,CLERK_PUBLISHABLE_KEY:"pk_live_"+Buffer.from("clerk.bellaquitas.fr$").toString("base64"),GOOGLE_CLIENT_ID:"fixture-google-client",GOOGLE_CLIENT_SECRET:"fixture-google-secret",RESEND_API_KEY:"fixture-resend",EMAIL_RATE_KEY:"x".repeat(48),TURNSTILE_SECRET:"fixture-turnstile",TURNSTILE_SITE_KEY:"fixture-site",RESEND_FROM:"no-reply@bellaquitas.fr",DB:{prepare(){throw Error("HTML must not access D1");}},ASSETS:{fetch(){}},PRODUCTION_MEMBER_API_ENABLED:"yes"};
test("member shell is isolated, closed by default and has no private data in HTML",async()=>{
 for(const p of pages){
  assert.equal(productionMemberPage(req(p),{...env,SITE_MODE:"staging"}),null);
  assert.equal(productionMemberPage(req(p),{...env,PRODUCTION_MEMBER_API_ENABLED:"no"}).status,503);
  assert.equal((await worker.fetch(req(p),{...env,PUBLISH_APPROVED:"no"})).status,503);
  assert.equal(productionMemberPage(new Request("https://pruebas.bellaquitas.fr"+p),env).status,403);
  assert.equal(productionMemberPage(req(p,{method:"POST"}),env).status,405);
  assert.equal(productionMemberPage(req(p+"?user=other"),env).status,400);
  const r=await worker.fetch(req(p),env),html=await r.text();
  assert.equal(r.status,200);assert.match(r.headers.get("cache-control"),/no-store/);assert.match(r.headers.get("content-security-policy"),/frame-ancestors 'none'/);
  assert.match(html,/id="content" hidden/);assert.match(html,/id="member-nav" hidden/);
  assert.doesNotMatch(html,/v1\/qa\/|GITHUB_MEDIA_TOKEN|sk_live_|innerHTML|localStorage.setItem\("token/);
  const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];new vm.Script(script);
  assert.equal(await (await worker.fetch(req(p,{method:"HEAD"}),env)).text(),"");
 }
});
test("login and existing administrator retain old default and opt in to fixed new routes",async()=>{
 const enabled=await clerkLoginPage(req("/acceso/"),env).text();
 const disabled=await clerkLoginPage(req("/acceso/"),{...env,PRODUCTION_MEMBER_API_ENABLED:"no"}).text();
 assert.match(enabled,/data-member-portal="yes"/);assert.match(disabled,/data-member-portal="no"/);
 assert.match(enabled,/dataset.memberPortal==="yes"\?"\/mi-espacio\//);
 const a=await adminConsoleRoute(req("/administracion/"),env).text();
 const b=await adminConsoleRoute(req("/administracion/"),{...env,PRODUCTION_MEMBER_API_ENABLED:"no"}).text();
 assert.match(a,/href="\/mi-espacio\/administracion\/"/);assert.doesNotMatch(b,/href="\/mi-espacio\/administracion\/"/);
});
test("client only renders authorized response and uses textContent for data",async()=>{
 const html=await productionMemberPage(req("/eventos/"),env).text();
 const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const make=()=>({hidden:false,textContent:"",children:[],dataset:{},setAttribute(){},addEventListener(){},replaceChildren(){this.children=[];},append(...x){this.children.push(...x);}});
 for(const code of [401,200]){
  const nodes={};for(const id of ["status","content","login","member-nav","admin-link","es","fr"])nodes[id]=make();
  let start;const calls=[];
  const document={body:{dataset:{page:"events"}},documentElement:{},getElementById:id=>nodes[id],querySelectorAll:()=>[],createElement:make,addEventListener(n,fn){if(n==="DOMContentLoaded")start=fn;}};
  vm.runInNewContext(script,{document,window:{addEventListener(){}},localStorage:{getItem(){return "fr";}},fetch:async(path,opts)=>{calls.push({path,opts});return {status:code,ok:code===200,json:async()=>({events:[{name:"<img src=x onerror=bad>",description:"text"}]})};}});
  start();await new Promise(r=>setImmediate(r));
  assert.equal(calls[0].path,"/v1/member/events");assert.equal(calls[0].opts.credentials,"same-origin");assert.equal(calls[0].opts.cache,"no-store");
  assert.equal(nodes.content.hidden,code!==200);assert.equal(nodes.login.hidden,code===200);
  if(code===200)assert.equal(nodes.content.children[0].children[0].textContent,"<img src=x onerror=bad>");
 }
});

test("language switches and paired visibility/pageshow events do not duplicate authenticated reads",async()=>{
 const html=await productionMemberPage(req("/mi-espacio/"),env).text();
 const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const handlers={},events={},docEvents={},calls=[],pending=[];
 const make=id=>({hidden:true,textContent:"",children:[],dataset:{},setAttribute(){},addEventListener(n,fn){handlers[id+":"+n]=fn;},replaceChildren(){this.children=[];},append(...x){this.children.push(...x);}});
 const nodes=Object.fromEntries(["status","content","login","member-nav","admin-link","es","fr"].map(id=>[id,make(id)]));
 const document={visibilityState:"visible",body:{dataset:{page:"overview"}},documentElement:{},getElementById:id=>nodes[id],querySelectorAll:()=>[],createElement:()=>make("element"),addEventListener(n,fn){docEvents[n]=fn;}};
 vm.runInNewContext(script,{document,window:{addEventListener(n,fn){events[n]=fn;}},localStorage:{getItem(){return "es";},setItem(){}},fetch:async(path,opts)=>{calls.push({path,opts});return new Promise(r=>pending.push(r));}});
 const tick=()=>new Promise(r=>setImmediate(r));
 const response=(role,name)=>({status:200,ok:true,json:async()=>({profile:{role,name}})});
 docEvents.DOMContentLoaded();assert.equal(calls.length,1);
 handlers["fr:click"]();handlers["es:click"]();assert.equal(calls.length,1);
 pending.shift()(response("admin","First fixture"));await tick();
 assert.equal(nodes["admin-link"].hidden,false);
 handlers["fr:click"]();assert.equal(calls.length,1);
 assert.equal(nodes.content.children[0].children[1].textContent,"Rôle : Administrateur");
 document.visibilityState="hidden";docEvents.visibilitychange();events.pagehide();
 assert.equal(nodes.content.hidden,true);assert.equal(nodes.content.children.length,0);assert.equal(nodes["admin-link"].hidden,true);
 document.visibilityState="visible";docEvents.visibilitychange();events.pageshow({persisted:true});
 assert.equal(calls.length,2);
 document.visibilityState="hidden";docEvents.visibilitychange();document.visibilityState="visible";docEvents.visibilitychange();
 assert.equal(calls.length,3);
 pending.shift()(response("admin","Stale fixture"));await tick();assert.equal(nodes.content.hidden,true);
 pending.shift()({status:403,ok:false});await tick();assert.equal(nodes.content.hidden,true);assert.equal(nodes.login.hidden,false);
 handlers["es:click"]();assert.equal(calls.length,3);assert.equal(nodes.status.textContent,"Conéctate con una cuenta autorizada.");
 assert.ok(calls.every(c=>c.opts.cache==="no-store"&&c.opts.credentials==="same-origin"));
});
