// Offline protocol validation. No fetch, no authentication, no active upload route.
// An actual transfer must still pass billing, reservation, and provider CORS checks.
import {lfsVideoDescriptor} from "./qa-lfs-policy.js";
const HOSTS=new Set(["github-cloud.s3.amazonaws.com","github-cloud.s3.us-east-1.amazonaws.com","github-cloud.s3.us-west-2.amazonaws.com"]);
const HEADERS=new Set(["content-type","x-amz-content-sha256","x-amz-checksum-sha256"]);
export function lfsBatchMetadata(input){
 const d=lfsVideoDescriptor(input);if(!d)return null;
 return {operation:"upload",transfers:["basic"],ref:{name:"refs/heads/main"},objects:[{oid:d.oid,size:d.size}],hash_algo:"sha256"};
}
export function lfsValidateUploadAction(input,response,now=Date.now()){
 const descriptor=lfsVideoDescriptor(input);if(!descriptor)return {ok:false,reason:"invalid_descriptor"};
 if(!response||typeof response!=="object"||response.transfer&&response.transfer!=="basic"||response.hash_algo&&response.hash_algo!=="sha256"||!Array.isArray(response.objects)||response.objects.length!==1)return {ok:false,reason:"invalid_batch"};
 const item=response.objects[0];if(item?.oid!==descriptor.oid||item?.size!==descriptor.size||item.error)return {ok:false,reason:"object_mismatch"};
 // Do not assume an absent upload action proves that the object is safe to publish.
 const action=item.actions?.upload;if(!action||typeof action.href!=="string"||action.href.length>8192)return {ok:false,reason:"action_missing"};
 let url;try{url=new URL(action.href);}catch{return {ok:false,reason:"invalid_destination"};}
 if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash||!HOSTS.has(url.hostname))return {ok:false,reason:"invalid_destination"};
 const q=url.searchParams;
 if(q.get("X-Amz-Algorithm")!=="AWS4-HMAC-SHA256"||!q.get("X-Amz-Credential")||!q.get("X-Amz-Security-Token")&&q.has("X-Amz-Security-Token")||!/^[a-fA-F0-9]{64}$/.test(q.get("X-Amz-Signature")||""))return {ok:false,reason:"invalid_signature"};
 const date=q.get("X-Amz-Date")||"",ttl=Number(q.get("X-Amz-Expires"));
 if(!/^\d{8}T\d{6}Z$/.test(date)||!Number.isSafeInteger(ttl)||ttl<1||ttl>3600)return {ok:false,reason:"invalid_expiry"};
 const issued=Date.parse(date.slice(0,4)+"-"+date.slice(4,6)+"-"+date.slice(6,8)+"T"+date.slice(9,11)+":"+date.slice(11,13)+":"+date.slice(13,15)+"Z");
 const expiry=issued+ttl*1000;
 if(!Number.isFinite(expiry)||issued>now+60000||expiry<=now+30000||expiry-now>3600000)return {ok:false,reason:"invalid_expiry"};
 const headers={};if(action.header!==undefined&&(action.header===null||typeof action.header!=="object"||Array.isArray(action.header)))return {ok:false,reason:"unsafe_header"};
 for(const [key,value] of Object.entries(action.header||{})){
  const k=key.toLowerCase();if(!HEADERS.has(k)||Object.hasOwn(headers,k)||typeof value!=="string"||value.length>256||/[\r\n]/.test(value))return {ok:false,reason:"unsafe_header"};
  if(k==="content-type"&&value!=="application/octet-stream"&&value!=="video/mp4")return {ok:false,reason:"unsafe_header"};
  if(k==="x-amz-content-sha256"&&value!==descriptor.oid&&value!=="UNSIGNED-PAYLOAD")return {ok:false,reason:"unsafe_header"};
  if(k==="x-amz-checksum-sha256"&&!/^[A-Za-z0-9+/]{43}=$/.test(value))return {ok:false,reason:"unsafe_header"};
  headers[k]=value;
 }
 // Keep the signed action server-side until transport is proven. Return only
 // sanitized readiness metadata; never return credentials or presigned URLs.
 return {ok:true,reason:"candidate",expiry,requiredHeaders:[...new Set(["content-type",...Object.keys(headers)])].sort(),verificationRequired:true};
}
export function lfsCorsAllows(headers,requiredHeaders,origin="https://pruebas.bellaquitas.fr"){
 if(!(headers instanceof Headers)||!Array.isArray(requiredHeaders)||origin!=="https://pruebas.bellaquitas.fr")return false;
 const allowedOrigin=headers.get("Access-Control-Allow-Origin");
 const methods=(headers.get("Access-Control-Allow-Methods")||"").toUpperCase().split(/[,\s]+/);
 const names=(headers.get("Access-Control-Allow-Headers")||"").toLowerCase().split(/[,\s]+/);
 return (allowedOrigin===origin||allowedOrigin==="*")&&(methods.includes("PUT")||methods.includes("*"))&&requiredHeaders.every(k=>HEADERS.has(k)&&(names.includes(k)||names.includes("*")));
}
