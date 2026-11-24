/**
 * QA de navegación Bellaquitas Fest — SOLO GET públicos.
 *
 * Ejecutar con Node 20+:
 *   node cloudflare/test-fase6-staging-home.mjs
 *
 * No utiliza credenciales, cookies, datos privados ni mutaciones en D1.
 */
import assert from "node:assert/strict";

const ORIGIN = process.env.BELLAQUITAS_STAGING_ORIGIN
  || "https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev";
const base = new URL(ORIGIN);
assert.equal(base.protocol, "https:", "Solo se permite HTTPS");
assert.equal(base.hostname, "bellaquitas-api-staging.bellaquitas-fest-410.workers.dev",
  "Este smoke test solo se ejecuta sobre el Worker de staging");
const request = async (path, options = {}) => {
  const response = await fetch(new URL(path, base), {
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    ...options
  });
  assert.notEqual(response.status, 429,
    "Cloudflare limita las peticiones. Detener QA, no reintentar en bucle");
  return response;
};

const home = await request("/");
assert.equal(home.status, 302, "La raíz debe redirigir a /nueva/");
assert.equal(new URL(home.headers.get("location"), base).pathname, "/nueva/");
console.log("OK: / redirige a Inicio");

const landing = await request("/nueva/");
assert.equal(landing.status, 200);
const html = await landing.text();
assert.match(html, /bf-original-view/, "Falta la portada visual original");
assert.match(html, /href="\/nueva\/#\/"[^>]*>Inicio<\/a>/,
  "Falta el enlace Inicio");
assert.match(html, /\/espejo\/\?admin_embed=1/, "Falta el espejo visual");
assert.match(landing.headers.get("x-robots-tag") || "", /noindex/i);
console.log("OK: Inicio visible, espejo y noindex");

const mirror = await request("/espejo/?admin_embed=1&bf_preview_guest=1");
assert.equal(mirror.status, 200, "La portada original de solo lectura no carga");
const original = await mirror.text();
assert.match(original, /site-menu|main-nav/, "Falta el menú original");
assert.match(original, /app\.js/, "Falta el JS original del espejo");
assert.match(original, /SOLO LECTURA/, "Falta el aviso de pruebas");
console.log("OK: portada original accesible sin inicio de sesión");

const health = await request("/health");
assert.equal(health.status, 200, "Backend de staging sin salud");
const json = await health.json();
assert.equal(json.database, "connected");
console.log("OK: Cloudflare D1 conectado (sin mutaciones)");

console.log("QA de navegación finalizada; no prueba reproducción de vídeo ni login real.");
