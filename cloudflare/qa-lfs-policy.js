// Policy helpers only. Do not enable transfers until billing and browser transport are verified.
export const LFS_VIDEO_MAX=300000000;
export const LFS_STORAGE_CAP=8*1024**3;
export const LFS_BANDWIDTH_CAP=8*1024**3;
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const OID=/^[a-f0-9]{64}$/;
export function lfsVideoDescriptor(input){
 if(!input||typeof input!=="object"||Object.keys(input).some(k=>!["id","oid","size","mime"].includes(k)))return null;
 const {id,oid,size,mime}=input;
 if(typeof id!=="string"||!ID.test(id)||typeof oid!=="string"||!OID.test(oid)||mime!=="video/mp4"||!Number.isSafeInteger(size)||size<1||size>LFS_VIDEO_MAX)return null;
 return {path:"videos/lfs-"+id+".mp4",oid,size,mime,pointer:"version https://git-lfs.github.com/spec/v1\noid sha256:"+oid+"\nsize "+size+"\n"};
}
export function lfsTransferPolicy(env,usage,requested,operation){
 if(env?.SITE_MODE!=="staging"||env.STAGING_MUTATIONS!=="disabled"||env.ALLOW_NEW_ACCOUNTS!=="no")return {allowed:false,reason:"environment"};
 if(env.GITHUB_LFS_BUDGET_CONFIRMED!=="yes")return {allowed:false,reason:"billing_unverified"};
 if(env.GITHUB_LFS_TRANSPORT_VERIFIED!=="yes")return {allowed:false,reason:"transport_unverified"};
 if(!["upload","download"].includes(operation)||!Number.isSafeInteger(requested)||requested<1||requested>LFS_VIDEO_MAX)return {allowed:false,reason:"invalid_request"};
 // Counters must be obtained from an atomic reservation ledger, not the browser.
 if(!usage||!Number.isSafeInteger(usage.storage)||usage.storage<0||!Number.isSafeInteger(usage.bandwidth)||usage.bandwidth<0)return {allowed:false,reason:"usage_unverified"};
 if(usage.storage>LFS_STORAGE_CAP||usage.bandwidth>LFS_BANDWIDTH_CAP)return {allowed:false,reason:"quota"};
 if(operation==="upload"&&usage.storage+requested>LFS_STORAGE_CAP||operation==="download"&&usage.bandwidth+requested>LFS_BANDWIDTH_CAP)return {allowed:false,reason:"quota"};
 return {allowed:true};
}
