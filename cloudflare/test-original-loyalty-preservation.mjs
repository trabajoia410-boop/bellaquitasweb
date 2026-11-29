#!/usr/bin/env node
/**
 * Bellaquitas Fest — contrato mínimo de la fidelidad ORIGINAL, tras
 * revertir Wallet (21/11/2026).
 *
 * Únicamente lee archivos de la rama. No conecta a Cloudflare, no consulta
 * perfiles, ni cambia puntos, usuarios, sellos, QR o despliegues.
 *
 * Complementar con test-loyalty-door-integration.mjs (SQLite en RAM).
 */
import assert from "node:assert/strict";
import {existsSync, readFileSync} from "node:fs";

const read=path=>readFileSync(path,"utf8");
const removed=[
  "wallet",
  "cloudflare/migrations/0010-wallet-digital-loyalty.sql",
  ".github/workflows/qa-wallet-digital.yml"
];
for(const path of removed){
  assert.equal(existsSync(path),false,
    "No reintroducir el sistema retirado: "+path);
}

const runtime=[
  "cloudflare/protected-routes.js",
  "cloudflare/admin-console.js",
  "cloudflare/bellaquitas-api-staging.js",
  "cloudflare/production-site-route.js",
  "cloudflare/wrangler-api-preproduccion.jsonc",
  "app.js",
  "locale-fr.js",
  "index.html"
];
for(const path of runtime){
  assert.doesNotMatch(read(path),
    /WALLET_[A-Z_]+|["']\.\.\/wallet\/|\/v1\/wallet\/|\/administracion\/fidelidad\//,
    "No reactivar rutas ni variables Wallet en "+path);
}

const api=read("cloudflare/protected-routes.js");
for(const path of [
  "/v1/door/checkin",
  "/v1/door/redemptions/validate",
  "/v1/rewards/request",
  "/v1/admin/members",
  "/v1/admin/member"
]){
  assert.ok(api.includes(path),"Ruta original de fidelidad ausente: "+path);
}
assert.ok(api.includes("points=points+10,lifetime_points=lifetime_points+10,visits=visits+1"),
  "La visita original debe sumar 10 puntos y una visita");
assert.ok(api.includes("points_awarded:10"),
  "El escáner debe comunicar 10 puntos por visita válida");
assert.ok(api.includes("INSERT INTO redemptions"),
  "El canje de premios original debe seguir disponible");
assert.ok(api.includes("FROM profiles ORDER BY created_at DESC"),
  "El panel de socios debe conservar sus puntos y visitas");
const panel=read("cloudflare/admin-console.js");
assert.ok(panel.includes("memberPoints")&&panel.includes("memberLifetime")&&panel.includes("rewardCost"),
  "El panel original debe conservar saldo, histórico y coste en puntos");
assert.ok(read("app.js").includes("Tu tarjeta de fidelidad"),
  "La tarjeta de fidelidad original debe continuar en la interfaz");
assert.ok(read("index.html").includes("Tu tarjeta, tus puntos"),
  "El mensaje original de puntos no debe desaparecer");
assert.ok(read("locale-fr.js").includes("Cumulez des points"),
  "Conservar traducción de puntos en francés");
console.log("OK: fidelidad original ES/FR, QR, puntos, visitas, premios, panel y configuración sin Wallet; ninguna lectura ni escritura de datos reales.");
