#!/usr/bin/env node
/** Solo prepara y verifica deployment Cloudflare Staging.
 * Nunca usar en bellaquitas.fr ni en main; no incluye secretos ni usuarios.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const cfg=JSON.parse(readFileSync('cloudflare/wrangler-api-staging.jsonc','utf8'));
assert.equal(cfg.name,'bellaquitas-api-staging');
assert.equal(cfg.main,'./bellaquitas-api-staging.js');
assert.equal(cfg.compatibility_date,'2026-11-10','Conservar versión de runtime');
assert.equal(cfg.workers_dev,true);
assert.equal(cfg.keep_vars,true,'No sobrescribir variables existentes');
assert.equal(cfg.vars.ADMIN_EMAIL_LINK_ENABLED,'yes');
assert.equal(cfg.vars.SITE_MODE,'staging','Clerk QA must never set production');
assert.equal(cfg.vars.CLERK_QA_PREVIEW,'yes','The development Clerk login is enabled only for staging');
assert.equal(cfg.vars.CLERK_JWT_ENABLED,'yes','Read-only JWT verification is enabled only for staging');
assert.equal(cfg.vars.CLERK_ALLOWED_ORIGIN,'https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev');
assert.match(cfg.vars.CLERK_ISSUER,/^https:\/\/[a-z0-9-]+\.clerk\.accounts\.dev$/);
assert.match(cfg.vars.CLERK_PUBLISHABLE_KEY,/^pk_test_[A-Za-z0-9_-]{25,300}$/);
for(const flag of ['CLERK_EXCHANGE_ENABLED','CLERK_ADMIN_STEPUP_ENABLED',
 'CLERK_OWNER_BOOTSTRAP_ENABLED','CLERK_NATIVE_LOGIN_ENABLED']){
 assert.equal(cfg.vars[flag],'no','Never open member/admin access in isolated Clerk QA: '+flag);
}
assert.equal(cfg.vars.CLERK_PUBLISHABLE_KEY.startsWith('pk_live_'),false,
 'Never use the real production Clerk app in staging');
assert.ok(!Object.hasOwn(cfg,'routes')&&!Object.hasOwn(cfg,'route'),'No cambiar DNS ni rutas de producción');
assert.deepEqual(cfg.assets,{directory:'./dist-static',binding:'ASSETS',
 run_worker_first:['/*','!/assets/*']},
 'Solo los originales /assets/* pueden omitir CPU de staging; Auth/QR/admin/SEO y espejo siguen protegidos por Worker');
assert.ok(!Object.hasOwn(cfg.assets,'not_found_handling'),
 'Una nueva SPA fallback puede omitir las rutas API/administrador al producir 200 sin Worker');
assert.ok(!Object.hasOwn(cfg,'r2_buckets'),'No volver a R2');
assert.equal(cfg.d1_databases.length,1);
assert.deepEqual(cfg.d1_databases[0],{
 binding:'DB',database_name:'bellaquitas-staging',
 database_id:'c7ada9c9-d397-4e22-b5b8-3fbd8d13e550'
});
assert.deepEqual(cfg.services,[{
 binding:'VIDEO_QA_PROXY',service:'bellaquitas-media-qa',environment:'production'
}]);
for(const k of ['GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','EMAIL_RATE_KEY','RESEND_API_KEY','TURNSTILE_SECRET']){
 assert.ok(!JSON.stringify(cfg).includes(k),'Nunca copiar secretos del Worker al repositorio');
}
const api=readFileSync('cloudflare/bellaquitas-api-staging.js','utf8');
assert.ok(api.includes("from \"./admin-console.js\""),'Bilingüismo administrativo debe formar parte del bundle');
const admin=readFileSync('cloudflare/admin-console.js','utf8');
assert.ok(admin.includes('bq-admin-language'),'Selector ES/FR ausente del código a desplegar');
await import('./test-new-version-preview.mjs');
console.log('OK: Worker STAGING, 1 D1, Static Assets directos, servicio QA solo fallback, keep_vars, 0 R2, 0 rutas DNS, admin ES/FR y secretos no versionados.');
