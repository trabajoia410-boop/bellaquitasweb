import test from "node:test";
import assert from "node:assert/strict";
import {qaMediaRoute,qaMediaSignature,qaMediaProbe,qaMediaPublishedRoute} from "./qa-media-drafts.js";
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

test("delete: explicit confirmation, owner scope, safe exact path and SHA",async()=>{
 const id="12345678-1234-1234-1234-123456789012",key="fotos/qa-"+id+".png",sha="a".repeat(40);
 const del=(input={id,confirm:true},headers={})=>request("media-delete",{method:"POST",headers:{Origin:"https://pruebas.bellaquitas.fr","Content-Type":"application/json",...headers},body:JSON.stringify(input)});
 const row={id,mime:"image/png",bytes:100};let removed=0,calls=[];
 const DB={prepare(sql){assert.match(sql,/owner_id=\?/);return {bind(...args){assert.equal(args[0],id);assert.equal(args[1],owner.id);return {async first(){return row;},async run(){removed++;return {meta:{changes:1}};}};}};}};
 const fake=async(url,opt)=>{calls.push([url,opt.method]);assert.equal(opt.redirect,"manual");if(opt.method==="GET"){assert.equal(url,"https://api.github.com/repos/trabajoia410-boop/bellaquitas-media/contents/fotos?ref=main");return new Response(JSON.stringify([{path:key,type:"file",size:100,sha},{path:"fotos/README.md",type:"file",size:10,sha}]));}assert.equal(opt.method,"DELETE");assert.equal(url,"https://api.github.com/repos/trabajoia410-boop/bellaquitas-media/contents/"+key);assert.equal(JSON.parse(opt.body).sha,sha);assert.equal(JSON.parse(opt.body).branch,"main");return new Response(null,{status:200});};
 assert.equal((await qaMediaRoute(del({id,confirm:false}),{...env,DB},owner,noFetch)).status,400);
 assert.equal((await qaMediaRoute(del({id:"../README.md",confirm:true}),{...env,DB},owner,noFetch)).status,400);
 assert.equal((await qaMediaRoute(del(undefined,{Origin:"https://evil.test"}),{...env,DB},owner,noFetch)).status,403);
 assert.equal((await qaMediaRoute(del(),{...env,DB},{...owner,role:"socio"},noFetch)).status,403);
 const result=await qaMediaRoute(del(),{...env,DB},owner,fake);
 assert.equal(result.status,200);assert.equal((await result.json()).deleted,true);assert.equal(removed,1);assert.equal(calls.length,2);
 const failed=async(url,opt)=>opt.method==="GET"?new Response(JSON.stringify([{path:key,type:"file",size:100,sha}])):new Response(null,{status:409});
 assert.equal((await qaMediaRoute(del(),{...env,DB},owner,failed)).status,502);assert.equal(removed,1);
 const changed=async()=>new Response(JSON.stringify([{path:key,type:"file",size:101,sha}]));
 assert.equal((await qaMediaRoute(del(),{...env,DB},owner,changed)).status,409);assert.equal(removed,1);
 const absent=async()=>new Response(JSON.stringify([{path:"fotos/README.md",type:"file",size:10,sha}]));
 assert.equal((await qaMediaRoute(del(),{...env,DB},owner,absent)).status,200);assert.equal(removed,2);
});

test("album publication snapshots only ready owner files; withdrawal leaves originals",async()=>{
 const calls=[];const DB={prepare(sql){return {bind(...args){calls.push({sql,args});return {async run(){return {meta:{changes:2}};}};}};}};
 const id="12345678-1234-1234-1234-123456789012";
 const make=(publish,confirm=true,origin="https://pruebas.bellaquitas.fr")=>request("media-publish",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({album:"Fiesta",publish,confirm,...(publish?{ids:[id]}:{})})});
 assert.equal((await qaMediaRoute(make(true,false),{...env,DB},owner,noFetch)).status,400);
 assert.equal((await qaMediaRoute(make(true,true,"https://other.invalid"),{...env,DB},owner,noFetch)).status,403);
 assert.equal((await qaMediaRoute(make(true),{...env,DB},{...owner,role:"socio"},noFetch)).status,403);
 const r=await qaMediaRoute(make(true),{...env,DB},owner,noFetch);assert.equal(r.status,200);assert.equal((await r.json()).changed,2);
 assert.match(calls[0].sql,/INSERT OR IGNORE INTO qa_media_publications/);assert.match(calls[0].sql,/status='ready'/);assert.deepEqual(calls[0].args,[owner.id,"Fiesta",id]);
 const w=await qaMediaRoute(make(false),{...env,DB},owner,noFetch);assert.equal(w.status,200);assert.match(calls[1].sql,/^DELETE FROM qa_media_publications/);
 assert.equal(calls.length,2);
});
test("published gallery never returns drafts or accesses GitHub for unpublished files",async()=>{
 const member={id:"member-qa",role:"socio"},id="12345678-1234-1234-1234-123456789012";
 const req=(s,o)=>new Request("https://pruebas.bellaquitas.fr/v1/qa/member/"+s,o);
 const DB={prepare(sql){assert.match(sql,/JOIN qa_media_drafts/);assert.match(sql,/qa_media_publications/);assert.match(sql,/d.status='ready'/);return {async all(){return {results:[]};},bind(value){assert.equal(value,id);return {async first(){return null;}};}};}};
 assert.equal((await qaMediaPublishedRoute(req("media-items"),{...env,DB},null,noFetch)).status,403);
 assert.equal((await qaMediaPublishedRoute(req("media-items"),{...env,DB,SITE_MODE:"production"},member,noFetch)).status,403);
 const r=await qaMediaPublishedRoute(req("media-items"),{...env,DB},member,noFetch);assert.deepEqual(await r.json(),{items:[]});
 assert.equal((await qaMediaPublishedRoute(req("media-file?id="+id),{...env,DB},member,noFetch)).status,404);
 assert.equal((await qaMediaPublishedRoute(req("media-items",{method:"POST"}),{...env,DB},member,noFetch)).status,405);
});

test("real SQLite lifecycle: only reviewed ready files become visible, withdrawal hides without deleting, delete cascades",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const {readFileSync}=await import("node:fs");
 const sqlite=new DatabaseSync(":memory:");sqlite.exec("PRAGMA foreign_keys=ON");
 for(const name of ["qa-media-drafts.sql","qa-media-publications.sql"])sqlite.exec(readFileSync(new URL("./"+name,import.meta.url),"utf8"));
 const db={prepare(sql){const stmt=sqlite.prepare(sql);const bound=(...args)=>({async first(){return stmt.get(...args)||null;},async all(){return {results:stmt.all(...args)};},async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}});return {...bound(),bind:bound};}};
 const cfg={...env,DB:db},member={id:"verified-socio",role:"socio"};
 const id=n=>"12345678-1234-1234-1234-"+String(n).padStart(12,"0");
 const insert=sqlite.prepare("INSERT INTO qa_media_drafts(id,owner_id,album,mime,bytes,status) VALUES(?,?,?,?,?,?)");
 const add=(n,who=owner.id,album="Fiesta",status="ready")=>insert.run(id(n),who,album,"image/png",png.length,status);
 const publish=(ids,flag=true)=>request("media-publish",{method:"POST",headers:{Origin:"https://pruebas.bellaquitas.fr","Content-Type":"application/json"},body:JSON.stringify({album:"Fiesta",publish:flag,confirm:true,...(flag?{ids}:{})})});
 const memberReq=(suffix)=>new Request("https://pruebas.bellaquitas.fr/v1/qa/member/"+suffix);
 const listed=async()=>(await (await qaMediaPublishedRoute(memberReq("media-items"),cfg,member,noFetch)).json()).items.map(x=>x.id).sort();
 try{
  add(1);add(2);add(3,owner.id,"Fiesta","pending");add(4,"other-owner");add(5,owner.id,"Otro álbum");
  assert.deepEqual(await listed(),[]);
  assert.equal((await qaMediaRoute(publish([]),cfg,owner,noFetch)).status,400);
  assert.equal((await qaMediaRoute(publish([id(1),id(1)]),cfg,owner,noFetch)).status,400);
  const first=await qaMediaRoute(publish([id(1),id(3),id(4),id(5)]),cfg,owner,noFetch);assert.equal(first.status,200);assert.equal((await first.json()).changed,1);
  assert.deepEqual(await listed(),[id(1)]);
  add(6);assert.deepEqual(await listed(),[id(1)]);
  let fetches=0;const remote=async(url,opt)=>{fetches++;assert.match(url,/fotos\/qa-12345678-1234-1234-1234-000000000001\.png\?ref=main$/);return new Response(png);};
  const visible=await qaMediaPublishedRoute(memberReq("media-file?id="+id(1)),cfg,member,remote);assert.equal(visible.status,200);assert.deepEqual(new Uint8Array(await visible.arrayBuffer()),png);assert.match(visible.headers.get("cache-control"),/no-store/);
  assert.equal((await qaMediaPublishedRoute(memberReq("media-file?id="+id(2)),cfg,member,noFetch)).status,404);assert.equal(fetches,1);
  const withdraw=await qaMediaRoute(publish([],false),cfg,owner,noFetch);assert.equal(withdraw.status,200);assert.deepEqual(await listed(),[]);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM qa_media_drafts").get().n,6);
  await qaMediaRoute(publish([id(1),id(2)]),cfg,owner,noFetch);assert.deepEqual(await listed(),[id(1),id(2)]);
  sqlite.prepare("DELETE FROM qa_media_drafts WHERE id=?").run(id(1));assert.deepEqual(await listed(),[id(2)]);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM qa_media_publications WHERE media_id=?").get(id(1)).n,0);
 }finally{sqlite.close();}
});
