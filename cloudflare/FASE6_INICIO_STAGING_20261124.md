# Fase 6 — Corrección de Inicio en staging (24/11/2026)

## Publicación confirmada

- Worker modificado: `bellaquitas-api-staging` (**solo staging**).
- Despliegue: `fd487dde-5af4-442d-bad9-631149a66b9c`.
- Versión nueva: `d171bccb-415e-4df4-a728-b970a3a69672`.
- Versión anterior para reversión: `3531ed44-7c75-4a64-97b0-580c57d97019`.
- Entrada: `https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev/`.

Se ha cambiado únicamente el **bundle desplegado en Cloudflare**, no los archivos originales del GitHub ni la producción. Es importante reconciliar este parche con el código fuente del Worker antes de cualquier futuro despliegue automatizado que pueda sobrescribirlo.

## Cambios

1. Solo cuando `SITE_MODE=staging`, el host es exactamente el de QA y se realiza `GET`/`HEAD /`, redirigir `302` a `/nueva/`. El resto de rutas y entornos no cambian.
2. En la barra de la nueva portada visual aparece un enlace `Inicio` que vuelve a `/nueva/#/`.
3. Se ha preservado el conjunto de assets con `keep_assets=true` y las 29 conexiones mediante `keep_bindings` (`plain_text`, `secret_text`, `d1`, `service`, `assets`). La lectura de metadatos de la nueva versión comparó los 29 nombres y tipos: no faltó ninguno.

## Verificaciones no invasivas

- Browser Rendering de Cloudflare: la URL raíz muestra la nueva portada con `bf-original-view`.
- Vista `/espejo/?admin_embed=1&bf_preview_guest=1`, tras evento `load`: contiene los dos elementos `video`, el menú móvil y `Inicio`, y ya no conserva la clase `auth-booting`. No prueba que se reproduzcan fluidamente ambos archivos en iOS.
- D1 (solo SQL de lectura): `bellaquitas-staging` y la base preparada tienen 7 perfiles, 2 admins, suma de 1.999.998 puntos y 0 visitas, `PRAGMA quick_check=ok`. Origen recuperado: 6 perfiles, mismos puntos, visitas y admins.
- `auth_clerk_links` sin registros en las dos bases de preparación. No se ha vinculado ninguna cuenta ni se han cambiado puntos, visitas o roles.
- Clerk (revisión 24/11): desarrollo, 0 usuarios; producción, 1 usuario. La conexión con ChatGPT no demuestra que la cuenta existente pueda acceder a los perfiles antiguos.
- Persisten las barreras `CLERK_EXCHANGE_ENABLED=no`, `CLERK_NATIVE_LOGIN_ENABLED=no`, `STAGING_MUTATIONS=disabled`, `ALLOW_NEW_ACCOUNTS=no` en staging.

## Pendiente antes del corte definitivo

- Conciliar de forma criptográficamente segura las identidades Clerk con cada perfil antiguo, sin enlazar solo por correo.
- Verificar backup cifrado recuperable con su clave custodiada y compararlo con el origen más reciente.
- Validar consumo y coste (facturación, CPU, peticiones); no asumir gasto cero sin comprobación.
- Confirmar vídeo real en iPhone/Android, duración, calidad, menú y QR, sin alterar visitas.
- Crear un código fuente reproducible que corresponda exactamente al último bundle de Cloudflare y ejecutar QA completo.
- No modificar `main`, DNS o `bellaquitas.fr` ni activar escrituras hasta superar los criterios de seguridad.

## Rollback disponible

El despliegue anterior se puede reactivar en este mismo Worker de staging con la versión `3531ed44-7c75-4a64-97b0-580c57d97019`, a través de la API de despliegues. No hace falta reescribir Git, borrar versiones o tocar D1 para deshacer el cambio de navegación.
