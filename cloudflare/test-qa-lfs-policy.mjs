import test from "node:test";
import assert from "node:assert/strict";
import {lfsVideoDescriptor,lfsTransferPolicy,LFS_VIDEO_MAX,LFS_STORAGE_CAP,LFS_BANDWIDTH_CAP,lfsReserve,lfsReadUsage,lfsStatus} from "./qa-lfs-policy.js";
const env={SITE_MODE:"staging",STAGING_MUTATIONS:"disabled",ALLOW_NEW_ACCOUNTS:"no",GITHUB_LFS_BUDGET_CONFIRMED:"yes",GITHUB_LFS_TRANSPORT_VERIFIED:"yes"};
const usage={storage:0,bandwidth:0};
const input={id:"12345678-1234-1234-1234-123456789012",oid:"a".repeat(64),size:LFS_VIDEO_MAX,mime:"video/mp4"};
test("only bounded MP4 descriptors produce a fixed path and standard LFS pointer",()=>{
 const value=lfsVideoDescriptor(input);
 assert.equal(value.path,"videos/lfs-"+input.id+".mp4");
 assert.equal(value.pointer,"version https://git-lfs.github.com/spec/v1\noid sha256:"+input.oid+"\nsize 300000000\n");
 for(const bad of [{size:300000001},{id:"../README.md"},{oid:"not-a-hash"},{mime:"text/html"},{path:"README.md"}])assert.equal(lfsVideoDescriptor({...input,...bad}),null);
});
test("no transfers before verified budget, transport and quota",()=>{
 assert.equal(lfsTransferPolicy({...env,GITHUB_LFS_BUDGET_CONFIRMED:"no"},usage,1,"upload").reason,"billing_unverified");
 assert.equal(lfsTransferPolicy({...env,GITHUB_LFS_TRANSPORT_VERIFIED:"no"},usage,1,"upload").reason,"transport_unverified");
 assert.equal(lfsTransferPolicy({...env,SITE_MODE:"production"},usage,1,"upload").allowed,false);
 assert.equal(lfsTransferPolicy(env,null,1,"upload").allowed,false);
 assert.equal(lfsTransferPolicy(env,usage,LFS_VIDEO_MAX,"upload").allowed,true);
 assert.equal(lfsTransferPolicy(env,usage,LFS_VIDEO_MAX+1,"upload").allowed,false);
 assert.equal(lfsTransferPolicy(env,{storage:LFS_STORAGE_CAP,bandwidth:0},1,"upload").reason,"quota");
 assert.equal(lfsTransferPolicy(env,{storage:0,bandwidth:LFS_BANDWIDTH_CAP},1,"download").reason,"quota");
});

test("real SQLite quota reservations are atomic, cumulative, duplicate-safe and fail closed",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const {readFileSync}=await import("node:fs");
 const sqlite=new DatabaseSync(":memory:");sqlite.exec(readFileSync(new URL("./qa-lfs-reservations.sql",import.meta.url),"utf8"));
 const db={prepare(sql){const stmt=sqlite.prepare(sql);return {first:async()=>stmt.get(),bind(...args){return {async run(){return {meta:{changes:Number(stmt.run(...args).changes)}};}};}};}};
 const owner={id:"test-owner",role:"admin"},cfg={...env,DB:db};
 const id=i=>"12345678-1234-1234-1234-"+String(i).padStart(12,"0");
 try{
  assert.equal((await lfsReserve({...cfg,GITHUB_LFS_BUDGET_CONFIRMED:"no"},owner,id(1),"upload",100)).allowed,false);
  assert.deepEqual(await lfsReadUsage(db),{storage:0,bandwidth:0});
  assert.equal((await lfsStatus({...cfg,GITHUB_LFS_BUDGET_CONFIRMED:"no"})).enabled,false);
  assert.equal((await lfsStatus({...cfg,GITHUB_LFS_BUDGET_CONFIRMED:"no"})).reason,"billing_unverified");
  assert.equal((await lfsReserve(cfg,{...owner,role:"socio"},id(1),"upload",100)).allowed,false);
  for(let i=1;i<=28;i++)assert.equal((await lfsReserve(cfg,owner,id(i),"upload",300000000)).allowed,true);
  assert.equal((await lfsReserve(cfg,owner,id(1),"upload",300000000)).allowed,false);
  assert.equal((await lfsReserve(cfg,owner,id(29),"upload",300000000)).allowed,false);
  assert.equal((await lfsReadUsage(db)).storage,8400000000);
  for(let i=101;i<=128;i++)assert.equal((await lfsReserve(cfg,owner,id(i),"download",300000000)).allowed,true);
  assert.equal((await lfsReserve(cfg,owner,id(129),"download",300000000)).allowed,false);
  assert.equal((await lfsReadUsage(db)).bandwidth,8400000000);
  sqlite.exec("UPDATE qa_lfs_reservations SET created_at=datetime('now','-33 days') WHERE operation='download'");
  assert.equal((await lfsReadUsage(db)).bandwidth,0);
  assert.equal((await lfsReadUsage(db)).storage,8400000000);
  assert.equal((await lfsStatus(cfg)).enabled,false);
 }finally{sqlite.close();}
});
