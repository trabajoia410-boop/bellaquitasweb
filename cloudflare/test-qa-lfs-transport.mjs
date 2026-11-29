import test from "node:test";
import assert from "node:assert/strict";
import {lfsBatchMetadata,lfsValidateUploadAction,lfsCorsAllows} from "./qa-lfs-transport.js";
const now=Date.parse("2026-11-26T15:00:00Z");
const input={id:"12345678-1234-1234-1234-123456789012",oid:"a".repeat(64),size:300000000,mime:"video/mp4"};
const href="https://github-cloud.s3.amazonaws.com/fixture?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=fixture&X-Amz-Date=20261126T150000Z&X-Amz-Expires=900&X-Amz-Signature="+"b".repeat(64);
const batch=(action={href,header:{"Content-Type":"application/octet-stream"}})=>({transfer:"basic",objects:[{oid:input.oid,size:input.size,actions:{upload:action}}]});
test("LFS batch describes only the fixed MP4, no file transfer",()=>{
 assert.deepEqual(lfsBatchMetadata(input).objects,[{oid:input.oid,size:300000000}]);
 assert.equal(lfsBatchMetadata({...input,size:300000001}),null);
});
test("candidate validation returns only sanitized metadata, never signed URLs",()=>{
 const r=lfsValidateUploadAction(input,batch(),now);
 assert.equal(r.ok,true);assert.deepEqual(r.requiredHeaders,["content-type"]);assert.equal(r.verificationRequired,true);
 assert.doesNotMatch(JSON.stringify(r),/amazonaws|fixture|Signature/);
 for(const bad of [href.replace("github-cloud.s3.amazonaws.com","example.com"),href.replace("https:","http:"),href.replace("github-cloud.s3.amazonaws.com","github-cloud.s3.amazonaws.com.evil.example"),href.replace("X-Amz-Expires=900","X-Amz-Expires=99999")])assert.equal(lfsValidateUploadAction(input,batch({href:bad}),now).ok,false);
 assert.equal(lfsValidateUploadAction(input,batch({href,header:{Authorization:"test-token"}}),now).ok,false);
 assert.equal(lfsValidateUploadAction(input,batch({href,header:{Cookie:"test-cookie"}}),now).ok,false);
 assert.equal(lfsValidateUploadAction(input,batch(),now+901000).ok,false);
 assert.equal(lfsValidateUploadAction({...input,size:299999999},batch(),now).ok,false);
});
test("browser CORS must permit PUT and all required headers",()=>{
 const h=new Headers({"Access-Control-Allow-Origin":"https://pruebas.bellaquitas.fr","Access-Control-Allow-Methods":"PUT","Access-Control-Allow-Headers":"content-type"});
 assert.equal(lfsCorsAllows(h,["content-type"]),true);
 assert.equal(lfsCorsAllows(h,["content-type","x-amz-checksum-sha256"]),false);
 h.set("Access-Control-Allow-Origin","https://example.com");assert.equal(lfsCorsAllows(h,["content-type"]),false);
});
