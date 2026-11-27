import {readFileSync,appendFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export const MONTHLY_TARGET=100000;
export const QA_RESERVE=10000;
export const MAX_SNAPSHOT_AGE_MS=6*60*60*1000;
export function evaluateQaBudget(snapshot,now=new Date()){
 const deny=reason=>({allowOnline:false,reason});
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return deny("invalid-clock");
 if(!snapshot||snapshot.source!=="Cloudflare Analytics SQL events.workersInvocations"||
    snapshot.scope!=="all-account-workers"||snapshot.sampling!=="adaptive-estimate"||
    !Number.isSafeInteger(snapshot.estimatedRequests)||snapshot.estimatedRequests<0||
    typeof snapshot.observedAt!=="string"||typeof snapshot.monthUtc!=="string")return deny("missing-or-invalid-evidence");
 const measured=Date.parse(snapshot.observedAt);
 const currentMonth=now.toISOString().slice(0,7);
 if(!Number.isFinite(measured)||new Date(measured).toISOString()!==snapshot.observedAt||
    snapshot.monthUtc!==new Date(measured).toISOString().slice(0,7)||
    snapshot.monthUtc!==currentMonth)return deny("wrong-month");
 if(measured>now.getTime())return deny("future-evidence");
 if(snapshot.estimatedRequests>=MONTHLY_TARGET)return deny("monthly-target-reached");
 if(now.getTime()-measured>MAX_SNAPSHOT_AGE_MS)return deny("stale-evidence");
 if(snapshot.estimatedRequests>=MONTHLY_TARGET-QA_RESERVE)return deny("reserve-reached");
 return {allowOnline:true,reason:"fresh-sampled-estimate-below-reserve"};
}
export function loadQaBudget(){
 try{return JSON.parse(readFileSync(new URL("./qa-monthly-budget-snapshot.json",import.meta.url),"utf8"))}
 catch{return null}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const snapshot=loadQaBudget();
 const result=evaluateQaBudget(snapshot);
 console.log("QA ONLINE: "+(result.allowOnline?"PERMITTED":"BLOCKED")+" ("+result.reason+"). Estimate only; NOT a Cloudflare hard quota or release attestation.");
 if(process.argv.includes("--github-output")){
  if(!process.env.GITHUB_OUTPUT)throw Error("Missing GITHUB_OUTPUT");
  appendFileSync(process.env.GITHUB_OUTPUT,"allow_online="+String(result.allowOnline)+"\nreason="+result.reason+"\n");
 }
}
