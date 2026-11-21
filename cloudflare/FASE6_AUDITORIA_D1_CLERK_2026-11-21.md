# Bellaquitas Fest — Fase 6 · conciliación D1 + preparación Clerk (21/11/2026)

**Ámbito:** rama de migración y comprobaciones de solo lectura sobre Cloudflare D1/Clerk. No despliegue público, ni DNS, ni cambios a `main`, perfiles, roles, puntos, visitas, credenciales o instancias de Clerk. **No habilitar producción.**

## Conciliación ejecutada

Consulta directa Cloudflare D1, 21/11/2026 22:45 UTC, mediante SQL `SELECT` y `PRAGMA foreign_key_check`. Se compararon filas completas de 14 tablas con serialización canónica (claves JSON ordenadas), sin transferir IDs personales, correos ni contenidos de filas al informe:

- `profiles`, `auth_identity_links`, `auth_email_credentials`, `events`, `activity`, `admin_member_changes`, `site_content`, `site_drafts`, `rewards`, `promos`, `redemptions`, `community_suggestions`, `moments_albums`, `moments_photos`.
- **Preproducción vs staging: 14/14 tablas idénticas (filas completas).** En ambas: 7 perfiles, 2 administradores, 1.999.998 puntos históricos, 0 visitas, 23 tablas de aplicación, 18 índices y 9 triggers. `PRAGMA foreign_key_check`: 0 errores.
- **Recuperación histórica:** 6 perfiles y 6 vínculos de identidad; las filas de todos los registros históricos de esas 14 tablas están presentes en preproducción (0 filas históricas ausentes). La séptima cuenta de identidad email permanece, sin borrarla ni fusionarla.
- `auth_clerk_links`: 0 filas en staging y preproducción. Sin vinculaciones confirmadas ni escrituras.
- La recuperación histórica es un **snapshot**, no una lectura en vivo del proveedor antiguo. Este ensayo no certifica altas/modificaciones posteriores del origen ni el delta final de corte.

## Clerk consultado en vivo

La aplicación existente Bellaquitas posee instancias `development` y `production`, ambas con **0 usuarios** en el momento de la consulta. Google OAuth para producción figura `configured: true`. **No crear usuarios, no asociar por correo, no solicitar ni volver a configurar secretos existentes.**

## Endurecimiento solo en código de rama

La consulta `/v1/auth/clerk/me` y el intercambio `/v1/auth/clerk/exchange`/step-up ahora requieren **en tiempo de lectura** simultáneamente:

1. `l.link_method='migration_confirmed'`;
2. `l.verified_at IS NOT NULL`;
3. correspondencia vigente `auth_identity_links` mediante `profile_id`, `provider` y `provider_subject`.

La verificación JWT RS256 y el segundo paso de administrador existentes no se sustituyen. Pruebas sintéticas ampliadas en `test-clerk-auth-bridge.mjs`. Esta mejora no crea vínculos, sesiones reales ni altera la puntuación histórica.

## Bloqueos que NO se dan por resueltos

- Conciliación del **delta final del proveedor original activo** durante el corte (sin pedir repetir importaciones históricas).
- Prueba de posesión de cada identidad por el usuario en Clerk y enlace 6 Google + 1 email sin duplicar perfiles. El hecho de tener `configured: true` no es una prueba de autenticación real.
- QA real del acceso de administradores con su reautenticación y el rendimiento CPU del Worker definitivo dentro de límites gratuitos.
- Permanecen cerrados `CLERK_JWT_ENABLED`, `CLERK_EXCHANGE_ENABLED`, `PUBLISH_APPROVED` y demás gates de producción.

Las verificaciones de gastos del propietario y las copias de seguridad/restauraciones anteriores **se conservan como trabajo realizado** y no se repiten por defecto. Cualquier condición adicional de release pendiente se valida sin invalidar estas pruebas históricas.

**No fusionar PR #3, no cambiar DNS, no publicar ni activar cuentas reales hasta superar los bloqueos y autorización de corte.**
