import test from "node:test";
import assert from "node:assert/strict";
import {lfsVideoDescriptor,lfsTransferPolicy,LFS_VIDEO_MAX,LFS_STORAGE_CAP,LFS_BANDWIDTH_CAP} from "./qa-lfs-policy.js";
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
