import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {evaluateQaBudget,loadQaBudget} from "./qa-monthly-budget.mjs";
const now=new Date("2026-11-27T14:30:00.000Z");
const good={source:"Cloudflare Analytics SQL events.workersInvocations",scope:"all-account-workers",sampling:"adaptive-estimate",dayUtc:"2026-11-27",observedAt:"2026-11-27T14:25:52.193Z",estimatedRequests:89999};
test("only fresh account-wide evidence below reserve permits remote QA",()=>{
 assert.equal(evaluateQaBudget(good,now).allowOnline,true);
 for(const n of [90000,99999,100000,413509])assert.equal(evaluateQaBudget({...good,estimatedRequests:n},now).allowOnline,false);
 assert.equal(evaluateQaBudget({...good,estimatedRequests:413509},now).reason,"daily-target-reached");
});
test("missing, invalid, future, stale or wrong day evidence fails closed",()=>{
 for(const s of [null,{}, {...good,estimatedRequests:-1},{...good,estimatedRequests:1.5},{...good,estimatedRequests:"3"},{...good,scope:"one-worker"},{...good,sampling:"exact"},{...good,observedAt:"bad"},{...good,observedAt:"2026-11-27T14:31:00.000Z"},{...good,observedAt:"2026-11-27T08:29:59.000Z"},{...good,dayUtc:"2026-11-26"}]){
  assert.equal(evaluateQaBudget(s,now).allowOnline,false);
 }
 assert.equal(evaluateQaBudget(good,new Date("2026-11-28T00:00:00.000Z")).allowOnline,false);
});
test("committed account estimate contains valid nonsecret aggregate evidence",()=>{
 const s=loadQaBudget();
 assert.ok(s&&Number.isSafeInteger(s.estimatedRequests)&&s.estimatedRequests>=0);
 assert.equal(s.scope,"all-account-workers");
 assert.ok(Number.isFinite(Date.parse(s.observedAt)));
 assert.equal(s.dayUtc,new Date(s.observedAt).toISOString().slice(0,10));
});
test("all five selected workflows preserve tests and use the local budget gate",()=>{
 const read=f=>readFileSync(new URL("../.github/workflows/"+f,import.meta.url),"utf8");
 const pre=read("bellaquitas-phase5-preflight.yml");
 assert.match(pre,/allow_online: \$\{\{ steps\.qa-budget\.outputs\.allow_online \}\}/);
 assert.match(pre,/staging-http-security:\s+if: github\.event_name == 'workflow_dispatch' && needs\.offline-security\.outputs\.allow_online == 'true'/);
 assert.match(pre,/browser-esfr-parity:\s+if: github\.event_name == 'workflow_dispatch' && needs\.offline-security\.outputs\.allow_online == 'true'/);
 const qa=read("qa-cloudflare-migration.yml");
 assert.equal((qa.match(/if: github\.event_name == 'workflow_dispatch' && steps\.qa-budget\.outputs\.allow_online == 'true'/g)||[]).length,7);
 for(const f of ["qa-mobile-mirror-browser.yml","qa-admin-visual-preview.yml","test-media-proxy-online.yml"]){
  const s=read(f);assert.match(s,/id: qa-budget/);assert.match(s,/if: github\.event_name == 'workflow_dispatch' && steps\.qa-budget\.outputs\.allow_online == 'true'/);
 }
 for(const s of [pre,qa])assert.match(s,/node --test cloudflare\/test-qa-monthly-budget\.mjs/);
});

test("deployment workflows cannot be triggered by push and require budget before remote operations",()=>{
 const read=f=>readFileSync(new URL("../.github/workflows/"+f,import.meta.url),"utf8");
 const guard="steps.qa-budget.outputs.allow_online == 'true'";
 for(const f of ["deploy-bellaquitas-api-staging-safe.yml","deploy-bellaquitas-media-qa.yml"]){
  const s=read(f);
  assert.match(s,/^on:\s*\n\s+workflow_dispatch:/m);
  assert.doesNotMatch(s,/^  push:/m);
  assert.match(s,/if: github\.event_name == 'workflow_dispatch' && github\.repository/);
  assert.match(s,/id: qa-budget/);
  assert.ok(s.indexOf("id: qa-budget")<s.indexOf("CLOUDFLARE_API_TOKEN:"));
  assert.ok(s.includes("if: "+guard));
 }
 const api=read("deploy-bellaquitas-api-staging-safe.yml");
 assert.ok(api.includes("if: "+guard+" && env.DEPLOY_QA == 'true'\n        id: upload"));
 assert.match(api,/if: failure\(\) && steps\.upload\.outcome == 'success'/);
 const media=read("deploy-bellaquitas-media-qa.yml");
 assert.ok(media.includes("Subir solo si ya hay credencial Cloudflare privada en GitHub\n        if: "+guard));
 assert.ok(media.includes("if: "+guard+" && env.MEDIA_QA_DEPLOYED == 'true'"));
});

test("daily UTC reset accepts fresh new-day evidence, never a monthly counter",()=>{
 const next=new Date("2026-11-28T00:05:00.000Z");
 assert.equal(evaluateQaBudget({...good,dayUtc:"2026-11-28",observedAt:"2026-11-28T00:04:00.000Z",estimatedRequests:0},next).allowOnline,true);
 assert.equal(evaluateQaBudget(good,next).reason,"wrong-day");
 assert.equal(evaluateQaBudget({...good,dayUtc:undefined,monthUtc:"2026-11"},now).allowOnline,false);
});

test("retired legacy QA endpoints are never called unless explicitly reopened and daily budget allows",()=>{
 const read=f=>readFileSync(new URL("../.github/workflows/"+f,import.meta.url),"utf8");
 const retired="if: github.event_name == 'workflow_dispatch' && steps.qa-budget.outputs.allow_online == 'true' && vars.BELLAQUITAS_LEGACY_QA_REOPENED == 'yes'";
 const qa=read("qa-cloudflare-migration.yml");
 for(const s of ["test-qa-worker-http.mjs","test-admin-visual-preview.mjs","test-device-qa-live.mjs"])assert.ok(qa.includes(retired+"\n        run: node cloudflare/"+s));
 assert.ok(read("qa-admin-visual-preview.yml").includes(retired));
 assert.ok(read("test-media-proxy-online.yml").includes(retired));
});
