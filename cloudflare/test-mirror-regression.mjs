/**
 * Bellaquitas Fest — pruebas locales de seguridad de la migración.
 * node cloudflare/test-mirror-regression.mjs
 *
 * No realiza peticiones de red ni accede a D1/R2: utiliza roles y DB ficticios.
 * Verifica que el espejo respeta el diseño original y que el administrador
 * no puede efectuar cambios mientras staging esté bloqueado.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";

const here=dirname(fileURLToPath(import.meta.url));
const file=path=>readFileSync(join(here,path),"utf8");
function loadModule(path,name,injections){
 const code=file(path).replace(/^import[^\n]*\n/gm,"")
  .replace(/^export /gm,"");
 const keys=Object.keys(injections);
 return new Function(...keys,code+"\nreturn "+name+";")(...Object.values(injections));
}
const base="https://staging.example";
const database={
 calls:0,
 prepare(){
  this.calls++;
  return {
   bind(){return this;},
   async all(){return {results:[]};},
   async first(){return null;},
   async run(){throw Error("No debe escribir en DB");}
  };
 },
 async batch(){this.calls++;return [{results:[]},{results:[]},{results:[]}]}
};
let profile=null,stepUpGranted=false;
const authenticatedProfile=async()=>profile;
const authenticatedAdminAccess=async()=>stepUpGranted&&profile?.role==="admin"?profile:null;
const checkOrigin=request=>request.headers.get("Origin")===base;
const injections={authenticatedProfile,authenticatedAdminAccess,checkOrigin,Response,URL};
const read=loadModule("mirror-data-routes.js","mirrorDataRoute",injections);
const write=loadModule("mirror-write-routes.js","mirrorWriteRoute",injections);
const env={DB:database,MEDIA:{},STAGING_MUTATIONS:"disabled"};

async function expect(path,method,role,origin,status,reauth=role==="admin"){
 stepUpGranted=reauth;
 profile=role?{
  id:"11111111-1111-4111-8111-111111111111",
  member_code:"MBR-QAFAKE123",name:"Ficticio",role,points:0,visits:0
 }:null;
 const request=new Request(base+path,{
  method,headers:{"Origin":origin,"Content-Type":"application/json"},
  ...(method==="POST"?{body:JSON.stringify({
   kind:"catalog",table:"events",action:"insert",
   item:{name:"Evento ficticio",date_label:"2026-11-20",location:"París"}
  })}:{})
 });
 const result=await (method==="POST"?write(request,env):read(request,env));
 assert.equal(result?.status,status,path+" / "+method+" / "+role);
}
for(const [role,origin,status] of [
 [null,base,401],["socio",base,403],["puerta",base,403],
 ["admin","https://attacker.example",403],["admin",base,423]
]){
 await expect("/v1/mirror/admin/write","POST",role,origin,status);
}
for(const [role,status] of [
 [null,401],["socio",403],["puerta",403],["admin",200]
]){
 await expect("/v1/mirror/admin/catalog/events","GET",role,base,status);
}
await expect("/v1/mirror/admin/write","POST","admin",base,403,false);
await expect("/v1/mirror/admin/catalog/events","GET","admin",base,403,false);
await expect("/v1/mirror/public/photos","GET",null,base,200);

// Paridad exacta entre el diseño del sitio en la rama y la copia congelada.
const snapshot=loadModule("mirror-snapshot.js","MIRROR_SNAPSHOT",{});
for(const path of ["index.html","app.js","styles.css",
 "locale-fr.js","assets/qr-local.js","assets/jsqr-local.js"]){
 const actual=readFileSync(join(here,"..",path),"utf8");
 // ÚNICA excepción intencional: script aislado para el menú de Mi cuenta
 // en móvil. La copia visual histórica permanece inmutable en Git, y el
 // espejo carga el mismo módulo mediante /espejo/account-mobile-menu.js.
 const allowed=path==="index.html"
  ?actual.replace('  <script type="module" src="account-mobile-menu.js"></script>'+String.fromCharCode(10),"")
  :actual;
 if(path==="index.html"){
  assert.equal(actual.split('src="account-mobile-menu.js"').length,2,
   "No permitir otras inclusiones ni duplicaciones del nuevo script móvil");
  assert.ok(file("web-mirror.js").includes('/espejo/account-mobile-menu.js'),
   "El espejo también debe cargar el menú móvil de Mi cuenta");
 }
 assert.equal(snapshot[path],allowed,
  path+" debe conservar el diseño original, salvo el menú móvil autorizado");
}
// La copia congelada no depende de solicitudes dinámicas a Supabase.
const mirror=file("web-mirror.js");
assert.ok(mirror.includes("MIRROR_SNAPSHOT"));
assert.ok(mirror.includes("sameDesignHTML"));
assert.ok(mirror.includes("sameDesignJS"));
assert.ok(mirror.includes("STAGING")===false || mirror.includes("PRUEBAS"));
assert.ok(mirror.includes("https://challenges.cloudflare.com"));
const bridge=file("web-mirror-bridge.js");
assert.ok(bridge.includes('requestJson("/v1/auth/me")'));
assert.ok(bridge.includes('"/v1/mirror/admin/write"'));
assert.ok(!bridge.includes("createClient(cfg.supabaseUrl"));
console.log("✓ Roles y permisos del espejo: 12 casos, todas las mutaciones protegidas.");
console.log("✓ Paridad de 6 archivos originales HTML/CSS/JS/FR/QR.");
console.log("✓ Datos conectados solo a Cloudflare en el espejo.");
// Los avisos de validación del acceso deben estar localizados en ES y FR.
const authUi=file("mirror-auth-ui.js");
for(const phrase of [
 'invalidName:"Introduce un nombre válido."',
 'invalidName:"Saisissez un nom valide."',
 'requestFailed:"No se pudo completar la solicitud."',
 'requestFailed:"Impossible de terminer la demande."',
 'throw Error(tr().invalidName)',
 'value.error||tr().requestFailed'
]){
 assert.ok(authUi.includes(phrase),"Falta localización de registro: "+phrase);
}
console.log("✓ Validación y error local de acceso traducidos ES/FR.");
console.log("Pruebas terminadas. No se modificó ningún dato real.");


// Concurrent catalog reads and session checks share only in-flight requests.
const servedBridge=JSON.parse(file("web-mirror.js").match(/^const BRIDGE=(.*);$/m)[1]);
assert.equal(servedBridge,file("web-mirror-bridge.js"),"Served bridge must match source");
const pending=[],calls=[];
const requestJson=loadModule("web-mirror-bridge.js","requestJson",{fetch:(path,options)=>{
 calls.push({path,options});return new Promise(resolve=>pending.push(resolve));
}});
const ok=value=>new Response(JSON.stringify(value));
const first=Array.from({length:6},()=>requestJson("/v1/auth/me"));
assert.equal(calls.length,1);
pending.shift()(ok({authenticated:true,profile:{role:"admin"}}));
const answers=await Promise.all(first);
answers[0].profile.role="socio";
assert.equal(answers[1].profile.role,"admin","No shared mutable data");
const second=requestJson("/v1/auth/me");
assert.equal(calls.length,2,"No completed session caching");
const logout=requestJson("/v1/auth/logout",{method:"POST"});
pending.shift()(ok({authenticated:true,profile:{role:"admin"}}));
assert.deepEqual(await second,{authenticated:false,profile:null},"Stale read invalidated at mutation");
pending.shift()(ok({ok:true}));await logout;
const after=requestJson("/v1/auth/me");
assert.equal(calls.length,4);
pending.shift()(ok({authenticated:false,profile:null}));await after;
const publicReads=Array.from({length:5},()=>requestJson("/v1/events"));
assert.equal(calls.length,5);
pending.shift()(ok({items:[{id:"fixture"}]}));
await Promise.all(publicReads);
const next=requestJson("/v1/events");
assert.equal(calls.length,6,"No public response retained");
pending.shift()(new Response(JSON.stringify({error:"fixture error"}),{status:503}));
await assert.rejects(next,/fixture error/);
const retry=requestJson("/v1/events");assert.equal(calls.length,7);
pending.shift()(ok({items:[]}));await retry;
const privateReads=[requestJson("/v1/admin/members"),requestJson("/v1/admin/members")];
assert.equal(calls.length,9,"Admin reads independently authorized");
pending.shift()(ok({items:[]}));pending.shift()(ok({items:[]}));await Promise.all(privateReads);
assert.ok(calls.every(c=>c.options.cache==="no-store"&&c.options.credentials==="same-origin"));
console.log("OK: 6 concurrent session reads -> 1 fetch, 5 concurrent public reads -> 1 fetch; no retained response, mutation invalidation, independent admin access, retry after failure.");
