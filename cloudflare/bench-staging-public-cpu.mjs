#!/usr/bin/env node
/**
 * Bellaquitas Fest: perfil CPU orientativo de rutas publicas INMUTABLES.
 * Node.js cpuUsage NO es CPU de Workers: no certifica el limite Free de 10ms.
 * Nunca solicita a Cloudflare, usa usuarios, D1, claves, email, cookies ni DNS.
 * Se limita a la portada estatica y al espejo de staging en memoria.
 */
import assert from "node:assert/strict";
import {mirrorRoute} from "./web-mirror.js";
import {productionSiteRoute} from "./production-site-route.js";

const stage="https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev";
const prod="https://bellaquitas.fr";
const run=async(label,invoke,repetitions=20)=>{
 const measurements=[];
 for(let i=0;i<repetitions;i++){
  const start=process.cpuUsage();
  const response=await invoke();
  const diff=process.cpuUsage(start);
  assert.equal(response?.status,200,label+" should serve static snapshot");
  assert.equal(response.headers.get("Set-Cookie"),null,"Nunca capturar sesiones");
  measurements.push((diff.user+diff.system)/1000);
  // No guardar ni imprimir HTML, scripts, perfiles ni datos sensibles.
 }
 const sorted=[...measurements].sort((a,b)=>a-b);
 return {route:label,samples:measurements.length,coldCpuMs:+measurements[0].toFixed(3),
  warmedMedianCpuMs:+sorted[Math.floor(sorted.length/2)].toFixed(3),
  observedNodeMaxCpuMs:+Math.max(...measurements).toFixed(3)};
};
// El primer new Request/Response de Node dispara inicialización de plataforma
// ajena a las sustituciones del espejo; calentar estas primitivas permite
// distinguir el coste de la ruta del bootstrap general del proceso Node.
for(let i=0;i<8;i++){
 const request=new Request(stage+"/health",{method:"GET"});
 const response=new Response("ok",{status:200,headers:{"Content-Type":"text/plain"}});
 assert.equal(new URL(request.url).pathname,"/health");
 assert.equal(await response.text(),"ok");
}
const output=[];
output.push(await run("/espejo/ (staging HTML)",()=>mirrorRoute(
 new Request(stage+"/espejo/"),{SITE_MODE:"staging"})));
output.push(await run("/espejo/app.js (staging JS)",()=>mirrorRoute(
 new Request(stage+"/espejo/app.js"),{SITE_MODE:"staging"})));
output.push(await run("/ (production HTML synthetic)",()=>productionSiteRoute(
 new Request(prod+"/"),{SITE_MODE:"production"})));
assert.equal(output.length,3);
console.log("CPU_NODE_ADVISORY_NO_WORKERS_CERTIFICATION "+JSON.stringify(output));
console.log("El CPU real sigue bloqueado: Cloudflare Analytics por ruta y pruebas en Worker Free son imprescindibles.");
