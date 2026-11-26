import test from "node:test";
import assert from "node:assert/strict";
import {qaMediaRoute,qaMediaSignature,qaMediaProbe} from "./qa-media-drafts.js";
const root="https://pruebas.bellaquitas.fr/v1/qa/owner/";
const png=new Uint8Array([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1]);
const owner={id:"owner-qa",role:"admin"};
const env={SITE_MODE:"staging",STAGING_MUTATIONS:"disabled",ALLOW_NEW_ACCOUNTS:"no",GITHUB_MEDIA_TOKEN:"synthetic-test-only"};
const request=(endpoint,options={})=>new Request(root+endpoint,options);
const noFetch=()=>{throw Error("unexpected upstream call")};
const upload=(headers={},body=png)=>request("media-upload",{method:"POST",headers:{Origin:"https://pruebas.bellaquitas.fr","Content-Type":"image/png","X-Bellaquitas-Album":"Test",...headers},body});
test("media signatures reject mismatched content, HTML and SVG",()=>{
 assert.equal(qaMediaSignature(png,"image/png"),true);
 assert.equal(qaMediaSignature(png,"image/jpeg"),false);
 assert.equal(qaMediaSignature(new TextEncoder().encode("<script>alert(1)</script>"),"image/png"),false);
 assert.equal(qaMediaSignature(png,"image/svg+xml"),false);
});
test("media is staging owner only, same origin writes, exact MIME and bounded body",async()=>{
 assert.equal((await qaMediaRoute(request("media-items"),{...env,SITE_MODE:"production"},owner,noFetch)).status,403);
 assert.equal((await qaMediaRoute(request("media-items"),env,{...owner,role:"socio"},noFetch)).status,403);
 assert.equal((await qaMediaRoute(upload({Origin:"https://evil.test"}),env,owner,noFetch)).status,403);
 assert.equal((await qaMediaRoute(upload({"Content-Type":"image/svg+xml"}),env,owner,noFetch)).status,415);
 assert.equal((await qaMediaRoute(upload({"Content-Length":"1048577"}),env,owner,noFetch)).status,413);
 assert.equal((await qaMediaRoute(upload({},new Uint8Array(1048577)),env,owner,noFetch)).status,413);
 assert.equal((await qaMediaRoute(upload({},new Uint8Array(20)),env,owner,noFetch)).status,415);
 assert.equal((await qaMediaRoute(request("media-file?id=../../private"),env,owner,noFetch)).status,400);
});
test("upload reserves quota then writes only fixed private path; never returns token",async()=>{
 if(typeof png.toBase64!=="function"){assert.equal((await qaMediaRoute(upload(),env,owner,noFetch)).status,503);return;}
 const statements=[];
 const db={prepare(sql){return {bind(...args){statements.push({sql,args});return {async run(){return {meta:{changes:1}};}};}};}};
 let called=0;
 const good=()=>new Response(JSON.stringify({version:1,albums:[]}));
 const fake=async(url,opt)=>{if(opt.method==="GET"){assert.match(url,/albums\/index\.json\?ref=main$/);return good();}called++;assert.match(url,/^https:\/\/api\.github\.com\/repos\/trabajoia410-boop\/bellaquitas-media\/contents\/fotos\/qa-[a-f0-9-]+\.png$/);assert.equal(opt.method,"PUT");assert.equal(opt.redirect,"manual");assert.equal(JSON.parse(opt.body).branch,"main");return new Response(null,{status:201});};
 const res=await qaMediaRoute(upload(),{...env,DB:db},owner,fake);
 assert.equal(res.status,201);assert.equal(called,1);assert.equal(statements.length,2);
 assert.match(statements[0].sql,/COUNT\(\*\).*<20/);assert.match(statements[1].sql,/status='ready'/);
 assert.doesNotMatch(await res.text(),/synthetic-test-only/);
 const capDB={prepare(){return {bind(){return {async run(){return {meta:{changes:0}};}};}};}};
 assert.equal((await qaMediaRoute(upload(),{...env,DB:capDB},owner,(url,opt)=>{assert.equal(opt.method,"GET");return good();})).status,429);
});
test("file lookup scopes owner and rejects unregistered files without GitHub access",async()=>{
 const DB={prepare(sql){assert.match(sql,/owner_id=\?/);return {bind(id,who){assert.equal(who,owner.id);return {async first(){return null;}};}};}};
 assert.equal((await qaMediaRoute(request("media-file?id=12345678-1234-1234-1234-123456789012"),{...env,DB},owner,noFetch)).status,404);
});

test("connection identifies permission and token failures before database reservations",async()=>{
 for(const [status,reason] of [[401,"invalid_token"],[403,"access_denied"],[404,"not_found"],[429,"rate_limited"]]){
  const mock=async(url,opt)=>{assert.match(url,/albums\/index\.json\?ref=main$/);assert.equal(opt.method,"GET");assert.equal(opt.headers.Authorization,"Bearer synthetic-test-only");return new Response(null,{status});};
  const data=await qaMediaProbe({...env,GITHUB_MEDIA_TOKEN:"  synthetic-test-only  "},mock);assert.equal(data.reason,reason);assert.equal(data.upstreamStatus,status);assert.doesNotMatch(JSON.stringify(data),/synthetic-test-only/);
  if(typeof png.toBase64==="function"){const res=await qaMediaRoute(upload(),{...env,DB:{prepare(){assert.fail("must not reserve");}}},owner,mock);assert.equal(res.status,502);assert.equal((await res.json()).reason,reason);}
 }
 assert.equal((await qaMediaProbe({...env,GITHUB_MEDIA_TOKEN:" "},noFetch)).reason,"missing_token");
 assert.equal((await qaMediaProbe(env,noFetch)).reason,"network");
});

test("Workers-compatible manual redirects never follow redirects or disclose credentials",async()=>{
 const result=await qaMediaProbe(env,async(url,opt)=>{assert.equal(opt.redirect,"manual");return new Response(null,{status:302,headers:{Location:"https://example.invalid"}});});
 assert.equal(result.connected,false);assert.equal(result.upstreamStatus,302);
 assert.doesNotMatch(JSON.stringify(result),/example.invalid|synthetic-test-only/);
});
