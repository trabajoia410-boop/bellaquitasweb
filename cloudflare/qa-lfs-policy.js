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

// Count all reserved upload bytes, even after deleting a pointer: Git LFS may
// retain old objects. Count downloads over a rolling 32 days so a month boundary
// or a short-lived URL cannot undercount the current calendar month.
export async function lfsReadUsage(db){
 const row=await db.prepare("SELECT COALESCE(SUM(CASE WHEN operation='upload' THEN bytes ELSE 0 END),0) AS storage,COALESCE(SUM(CASE WHEN operation='download' AND created_at>=datetime('now','-32 days') THEN bytes ELSE 0 END),0) AS bandwidth FROM qa_lfs_reservations").first();
 if(!row||!Number.isSafeInteger(row.storage)||row.storage<0||!Number.isSafeInteger(row.bandwidth)||row.bandwidth<0)throw Error("usage unavailable");
 return {storage:row.storage,bandwidth:row.bandwidth};
}
export async function lfsReserve(env,owner,id,operation,bytes){
 if(!owner?.id||owner.role!=="admin"||typeof id!=="string"||!ID.test(id))return {allowed:false,reason:"identity"};
 // Configuration gates precede all writes. Never infer zero spend from a local counter.
 const gate=lfsTransferPolicy(env,{storage:0,bandwidth:0},bytes,operation);
 if(!gate.allowed)return gate;
 try{
  const result=await env.DB.prepare("INSERT OR IGNORE INTO qa_lfs_reservations(id,owner_id,operation,bytes) SELECT ?,?,?,? WHERE (SELECT COALESCE(SUM(bytes),0) FROM qa_lfs_reservations WHERE operation='upload')+?<=? AND (SELECT COALESCE(SUM(bytes),0) FROM qa_lfs_reservations WHERE operation='download' AND created_at>=datetime('now','-32 days'))+?<=?").bind(id,owner.id,operation,bytes,operation==="upload"?bytes:0,LFS_STORAGE_CAP,operation==="download"?bytes:0,LFS_BANDWIDTH_CAP).run();
  return result.meta?.changes===1?{allowed:true}:{allowed:false,reason:"quota_or_duplicate"};
 }catch{return {allowed:false,reason:"usage_unverified"};}
}
// A read-only admin status. The transport is deliberately not exposed yet.
export async function lfsStatus(env){
 let usage=null;try{usage=await lfsReadUsage(env.DB);}catch{}
 return {enabled:false,target_video_bytes:LFS_VIDEO_MAX,storage_cap:LFS_STORAGE_CAP,bandwidth_cap:LFS_BANDWIDTH_CAP,local_reserved_storage:usage?.storage??null,local_reserved_bandwidth:usage?.bandwidth??null,billing_confirmed:env.GITHUB_LFS_BUDGET_CONFIRMED==="yes",transport_verified:env.GITHUB_LFS_TRANSPORT_VERIFIED==="yes",reason:!usage?"usage_unverified":env.GITHUB_LFS_BUDGET_CONFIRMED!=="yes"?"billing_unverified":env.GITHUB_LFS_TRANSPORT_VERIFIED!=="yes"?"transport_unverified":"integration_pending"};
}
