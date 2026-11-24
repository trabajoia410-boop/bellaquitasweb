# Bellaquitas Fest — Estado único y decisiones consolidadas
**Última comprobación:** 24/11/2026

> Esta hoja reúne el contexto recuperado de «Continuar migración web 1–11», las decisiones y las verificaciones **en las herramientas reales**. No sustituye la evidencia de una prueba de login con usuario humano; no se debe presentar la migración como completada.

## Rama oficial y reversión previa

- **Rama definitiva de migración**: `migracion/fase5-segura-20261114`, **PR #3 (borrador abierto)**. No fusionar hasta pruebas finales. El PR alternativo #5, asociado a la rama `fase6-clerk-enlace-seguro-20261120`, se cerró antes por incompatibilidades de esquema; no volver a usar esa rama como fuente para la migración final.
- Historial Wallet: el trabajo Apple/Google Wallet se revirtió con un commit adicional según la auditoría anterior; **no reintroducir Wallet** ni eliminar datos cuyo origen sea incierto. Conservar Clerk anterior, laboratorio, vídeos, usuarios y saldos.
- Fidelidad nueva: **sellos**, no puntos visibles ni conversión 1:1 de saldos históricos. Los puntos siguen guardados como historial/contabilidad hasta completar la migración; este cambio no significa que el sistema de sellos se encuentre ya publicado.
- La web pública `bellaquitas.fr`, su DNS, `main` y los datos reales no se deben modificar durante QA.

## Verificaciones de infraestructura y autenticación

- Clerk: aplicación `Bellaquitas` **conectada**, instancia development (0 usuarios registrados en la comprobación) e instancia production (1 usuario registrado). No confundir ambas tablas. Google OAuth de producción ya configurado. Dominio `bellaquitas.fr` en Clerk: DNS, mail y SSL `complete`; no pedir de nuevo esas conexiones.
- El error «We couldn't complete this request / For your security» se produjo al utilizar la página de Clerk de **desarrollo** desde `workers.dev`. No se ha podido comprobar el motivo exacto del rechazo de ese intento, ya que los logs de Clerk no estaban accesibles; no atribuirlo sin pruebas a una sola causa.
- Clerk indica oficialmente que las **claves de producción** deben utilizarse bajo el dominio principal o sus subdominios. No instalar `pk_live` indiscriminadamente en `workers.dev`. El proyecto no necesita un dominio satélite **de otro dominio** de pago: `pruebas.bellaquitas.fr` es subdominio del dominio principal.
- Cloudflare: zona `bellaquitas.fr` en plan `Free Website`, estado **pending**, sin Workers Custom Domains registrados. DNS públicos gestionados por Hostinger en la última comprobación. No cambiar los nameservers generales ni romper la web pública para activar pruebas; la nueva ruta de subdominio aún **no es accesible públicamente**.
- Actual Worker QA: `bellaquitas-api-staging` con 29 bindings preservados, incluyendo `DB` D1, `VIDEO_QA_PROXY`, `ASSETS`, Clerk/Google/Resend. `SITE_MODE=staging`, `STAGING_MUTATIONS=disabled`, `ALLOW_NEW_ACCOUNTS=no`, `CLERK_EXCHANGE_ENABLED=no`, `CLERK_NATIVE_LOGIN_ENABLED=no`. Protecciones vigentes.
- La zona Cloudflare y la página web real NO están migradas al Worker nuevo, no afirmar lo contrario. No activar pagos ni servicios con coste por defecto.

## Trabajo realizado el 24/11

1. Revisión del historial del proyecto y del **PR #3**; eliminadas de la rama alternativa las duplicaciones nuevas de este día, sin reescribir historial.
2. Portada de QA: raíz del Worker redirige a `/nueva/`, con enlace Inicio, espejo del diseño original, dos elementos de vídeo y menú móvil. El navegador Cloudflare comprobó el HTML y los elementos, no la reproducción física en iPhone.
3. Preparada **en PR #3** la ruta exacta de `pruebas.bellaquitas.fr/acceso/` con `cloudflare/clerk-first-party-qa.js`; utiliza solo el publishable key de Clerk producción, verifica el usuario con `GET /v1/auth/clerk/me` y **NO** crea/vincula perfiles por correo ni habilita sesiones de administración. Los links heredados del espejo se redirigen a la entrada nueva en ese host, una vez activado su DNS.
4. Código conectado en `cloudflare/bellaquitas-api-staging.js` existente y extensión controlada del proxy de vídeo en `cloudflare/web-mirror.js`. Tests en `cloudflare/test-clerk-first-party-qa.mjs` y workflow `.github/workflows/qa-clerk-first-party.yml`; **12/12 comprobaciones lógicas directas aprobadas**. No afirmar que el workflow completo de GitHub Actions está en verde sin ejecución confirmada.
5. Worker staging desplegado 100 % con versión `d8bcb8db-14bc-4ee6-a890-65811d30d8ed` (deployment `60f94984-b788-4092-b968-879527ca63d4`). Todos los 29 bindings/Static Assets conservados. Anterior disponible para rollback: `d171bccb-415e-4df4-a728-b970a3a69672`. La ruta prod-Clerk exige el hostname exacto del subdominio previsto; queda inaccesible desde `workers.dev` hasta que el DNS/ruteo estén activados. No se ha validado un login real de Clerk.
6. Cloudflare Browser Rendering confirmó que `https://bellaquitas-api-staging.bellaquitas-fest-410.workers.dev/` sigue cargando la vista nueva de Inicio y el espejo original después del despliegue.

## Datos protegidos — lecturas verificadas

- D1 staging y producción preparada: 7 perfiles, 2 administradores, **1.999.998 puntos históricos**, 0 visitas, `PRAGMA quick_check=ok`.
- Base de recuperación anterior: 6 perfiles, mismos puntos y administradores; diferencia del séptimo perfil ya auditada, conservarlo.
- `auth_clerk_links`: **0 vínculos confirmados** en las dos bases de preparación verificadas, por tanto no se autoriza trasladar automáticamente saldos o rol admin al único usuario Clerk producción. Solo se admite vínculo con prueba de identidad `sub`/proveedor que coincida criptográficamente con la ficha original, control adicional para admin.
- Copia D1 cifrada/restaurada del 18/11 documentada y confirmada previamente. No rehacerla ni pedir credenciales de forma repetida. La custodia externa de la clave antigua/final no pudo verificarse de manera independiente con los permisos disponibles; conservar reversión y no eliminar datos.
- Cloudflare Billing no accesible en la revisión previa de la API (403). El usuario ya indicó el requisito de cuota cero; no crear recursos facturables ni aseverar garantía absoluta de gasto cero sin evidencia.

## Pendiente sin repetir trabajo

1. Activar de forma controlada **solo** `pruebas.bellaquitas.fr` en DNS/ruta (Hostinger aún es autoridad; zona Cloudflare pendiente). Posponer cualquier cambio de DNS/producción hasta el momento compatible con los acuerdos. La integración de Clerk producción ya está preparada, pero no funciona públicamente aún.
2. Comprobar un **inicio real** en ese subdominio, Google y correo, cookies y sesión persistente en Android/iPhone. No probar credenciales reales en development/Workers.dev, pues son instancias separadas.
3. Vincular usuario y administradores antiguos mediante verificación de Google subject/origen y los flujos existentes, sin duplicar fichas ni convertir puntos.
4. QA de fidelidad por sellos, navegación ES/FR, vídeo iOS/Android, QR/puerta y editor admin, seguridad, CPU y costes (sin alterar registros reales).
5. Reconciliación final de datos y rollback antes de cambiar web pública.

### Reglas de continuidad

- Revisar **este documento, PR #3, sus tests y los despliegues de Cloudflare** antes de sugerir un paso nuevo.
- **No pedir de nuevo** conexiones Clerk/Google/Resend ya verificadas ni confundir «conector de ChatGPT conectado» con «sesión web válida».
- Mantener las pruebas físicas/validaciones manuales del usuario para la última etapa.
- Nunca afirmar que un error de seguridad de Clerk está resuelto o que se migró la web pública sin un login real demostrado y una publicación confirmada.

## Resultado de CI de la integración QA (24/11)

El workflow `QA Clerk en dominio propio (sin despliegue)` ha finalizado con **success** en la ejecución [45375453746](https://github.com/trabajoia410-boop/bellaquitasweb/actions/runs/45375453746). El primer intento detectó un fallo de sintaxis exclusivamente en el test del enlace del espejo; corregido en commit `79e27a1d83f2e5ab35e46615f9795904148a5414`, sin cambiar la lógica de autenticación desplegada. Los workflows de fase 6, menú móvil y Cloudflare safe QA del mismo commit terminaron también con éxito. Esta evidencia **no certifica un login real de Clerk**, dado que `pruebas.bellaquitas.fr` aún no tiene DNS/ruteo habilitados.


## Actualización 24/11/2026 — DNS activo, hostname QA y reparación de arranque

- Zona Cloudflare `bellaquitas.fr` **active** desde el 24/11/2026 14:35:30 UTC; nameservers Cloudflare `donald.ns.cloudflare.com` y `tricia.ns.cloudflare.com`. Hostinger ya no debe gestionar los registros autoritativos. La web pública `bellaquitas.fr` sigue con los cuatro A de GitHub Pages y `www` con CNAME GitHub; no se cambió el sitio de producción.
- Custom Domain de Workers `pruebas.bellaquitas.fr` creado, habilitado y apuntando exclusivamente a `bellaquitas-api-staging` mediante DNS AAAA proxied gestionado por Cloudflare, con certificado asignado. Clerk production en dominio principal con DNS, SSL y mail complete.
- Primera captura móvil tras la activación: la portada del espejo mostraba «Conectando con tu cuenta… No hemos podido recuperar tus datos». Causa confirmada en fuente: el renderer legado `loadLive()` pide `sb.auth.getSession()` / `/v1/auth/me`; la lista de rutas seguras del host QA bloqueaba el endpoint (404) y el renderer trataba el fallo como error de red. **No prueba que se haya enlazado identidad ni que existan puntos en la sesión Clerk.**
- Reparación limitada a QA en `cloudflare/clerk-first-party-qa.js`: `GET /v1/auth/me` devuelve `{authenticated:false,profile:null}` como sesión BF anónima para mostrar el diseño público; no se accede a cookies ni perfiles privados, no se vinculan cuentas, no se permite editar. `GET /v1/auth/clerk/me` mantiene validación JWT y vínculo firmado independiente; no se habilita admin. Prueba automatizada incorporada en `cloudflare/test-clerk-first-party-qa.mjs`, commits `c1e4672e8d6fb3e023c7b81c742bd6f5e183c58e` y `ebf93036bee76a944fd3c21fb103ca69e9251ac0`.
- Publicada exclusivamente en staging la versión Worker `b30fb606-f176-45d4-a86c-b0454a3044e4` con deployment `85aff5cd-0bf7-48ef-9911-07ba50c05a03`, mediante versión primero y despliegue tras validar **29/29 bindings** y `keep_assets:true`; flags `STAGING_MUTATIONS=disabled`, `ALLOW_NEW_ACCOUNTS=no`, `CLERK_EXCHANGE_ENABLED=no`, `CLERK_NATIVE_LOGIN_ENABLED=no`. Rollback inmediato posible a `d8bcb8db-14bc-4ee6-a890-65811d30d8ed`.
- Verificación Cloudflare Browser Rendering de `https://pruebas.bellaquitas.fr/espejo/` tras deploy: HTML renderizado, barra principal y secciones visibles, sin pantalla de error. **Pendiente**: test real autenticado de Clerk con cuenta del usuario y asociación verificada a D1. Hasta entonces no mostrar puntos/roles privados como si la sesión antigua estuviera migrada.


## Cuenta Clerk nueva con rol admin y saldo cero (24/11/2026)

- **Nueva decisión explícita del propietario**: NO recuperar ni vincular la ficha anterior; crear **otra ficha nueva con rol admin y 0 puntos, 0 puntos acumulados y 0 visitas**. Conservar todo el historial de perfiles y saldos antiguos sin conversión ni eliminación.
- Clerk production: cuenta actual única, con correo principal verificado, proveedor Google verificado y último inicio de sesión real posterior a su fecha de creación. El ID concreto se mantiene como binding privado del Worker, no en GitHub ni en la web. No pedir conectar Clerk.
- Creada por operación administrativa aislada en D1 **staging** una nueva fila en \`profiles\` con rol \`admin\`, puntos/lifetime/visitas = 0 y su vínculo inmutable en \`auth_clerk_owner_admins\`; **no** se insertó en \`auth_clerk_links\` ni se ligó con ficha antigua. Los disparadores de D1 exigen nueva ficha admin sin saldo, impiden reasignación, alta duplicada y recuperación histórica para esa cuenta.
- Comprobación posterior: **8 perfiles (7 anteriores + 1 nueva cuenta admin), 3 admins (2 anteriores + 1 nuevo), puntos totales históricos = 1.999.998 sin cambios, un único bootstrap admin, cero vínculos legacy Clerk**.
- Actualizada \`cloudflare/clerk-first-party-qa.js\` (commit \`40fd06351f86ff4efc14b45b883b060f8189ef75\`): \`/v1/auth/clerk/me\` reconoce SOLO dentro del subdominio QA al titular fijado mediante el binding privado \`CLERK_OWNER_USER_ID\`, sesión JWT Clerk firmada y \`CLERK_OWNER_BOOTSTRAP_LOGIN_ENABLED=yes\` limitado al QA. UI ES/FR muestra «cuenta NUEVA de administrador, 0 puntos / 0 visitas», sin recuperar cuenta anterior. Tests ampliados en commit \`cdfa19a2e3c1740369ffe01d4163ded6b3a456e6\`.
- Worker staging nueva versión \`f6eecf31-3c7a-4a54-89dc-a21f18eff18f\`, despliegue \`df9753c6-70fd-4465-acef-d2185fcb7976\`, con **30 bindings (29 originales preservados + 1 secret_text de titular Clerk)**. Protecciones siguen: \`SITE_MODE=staging\`, \`STAGING_MUTATIONS=disabled\`, \`ALLOW_NEW_ACCOUNTS=no\`, \`CLERK_EXCHANGE_ENABLED=no\`, \`CLERK_NATIVE_LOGIN_ENABLED=no\`. Worker antiguo para rollback \`b30fb606-f176-45d4-a86c-b0454a3044e4\`.
- Verificado por navegador sin sesión: página \`/acceso/\` carga formulario Clerk y rama de texto para nuevo admin. **Pendiente de comprobación con sesión real del usuario**, porque la prueba automatizada no tiene su JWT: debe aparecer la nueva ficha después de refrescar el acceso con su cuenta Clerk. El **panel de administración sigue deliberadamente bloqueado en QA**, por tanto tener rol en D1 aún NO otorga sesiones administrativas ni escrituras. No afirmar que producción esté migrada.


## Activación limitada de Mi cuenta y panel QA para nueva cuenta Clerk (24/11/2026)

- El propietario pidió probar funciones reales de la cuenta nueva con rol administrador, cambiar sus propios puntos y visitas y acceder a un panel después de entrar con Clerk, sin recuperar la ficha histórica. **No se activan globalmente los cambios sobre los otros socios**, eventos reales ni producción.
- Nuevo módulo \`cloudflare/clerk-qa-owner-portal.js\`, integrado en \`cloudflare/bellaquitas-api-staging.js\` antes de la guardia QA: rutas \`/mi-cuenta/\` y \`/administracion/\` (portal privado Clerk), y API \`GET /v1/qa/owner/me\` y \`POST /v1/qa/owner/adjust\`.
- Seguridad: SOLO en host exacto \`https://pruebas.bellaquitas.fr\`; flags \`SITE_MODE=staging\`, \`STAGING_MUTATIONS=disabled\`, \`ALLOW_NEW_ACCOUNTS=no\`, \`CLERK_EXCHANGE_ENABLED=no\`, \`CLERK_NATIVE_LOGIN_ENABLED=no\`. JWT firmado y emisor/audiencia Clerk producción, subject exactamente fijado en binding privado \`CLERK_OWNER_USER_ID\`, lookup contra \`auth_clerk_owner_admins\` + rol \`admin\`. Nada depende de correo ni IDs de usuario del cliente. Otros hosts caen al ruteo original, sin interceptar \`/administracion/\` de producción. GET y POST con encabezados de no-cache, sin credenciales en cookies; POST exige origen propio y JSON estricto.
- Ajuste de tarjeta: SOLO actualiza su propia fila mediante INSERT en \`admin_member_changes\`, cuyo trigger D1 valida permisos, concurrencia, límites, actualiza puntos/visitas y audita actividad; máximo 12 cambios/min, máximo 100.000 puntos y 10.000 visitas en esta interfaz. Botón de reset a cero. El resto de fichas y puntos históricos están bloqueados.
- Portal móvil muestra nombre, rango admin, código socio, saldos y QR generado localmente mediante el módulo original \`/espejo/assets/qr-local.js\` (\`BellaQR.render\`, no servicio externo). Contiene enlace a laboratorio visual local y navegación de eventos en el espejo. \`/acceso/\` enseña «Mi cuenta» y «Panel administrador» al titular verificado.
- Workflow \`QA Clerk en dominio propio (sin despliegue)\` ampliado para ejecutar \`test-clerk-qa-owner-portal.mjs\`. **Success** run \`45424763380\` junto a Cloudflare safe QA \`45424763353\` y fase 6 \`45424763531\`. 15 tests entre ambos módulos al cierre de la actualización.
- Worker publicado versión \`1fbf2e53-771f-4b55-95f9-393161d22c60\`, deployment \`b788198c-6504-4d53-8004-4c5cc55bca98\`. **30/30 bindings preservados**, incluyendo D1, ASSETS, VIDEO_QA_PROXY y binding privado titular; conservar versión anterior \`62d5d1d1-dfc6-45ca-833a-3208b43c363a\` para rollback.
- Previa a prueba interactiva del usuario: D1 con **8 perfiles, 1 propietario nuevo, rol admin, saldo nuevo 0, 1.999.998 puntos históricos totales sin cambios y 0 modificaciones del propietario**. No afirmar que el POST ha sido ejecutado por un usuario real hasta que el propietario lo pruebe.
- Pendiente antes del corte: pruebas con JWT Clerk del propietario y verificación de puntos/QR desde móvil; sistema de panel **completo** (editar otros socios, crear eventos y recompensas, publicación de editor visual) NO se ha activado, ya que la BD staging contiene perfiles históricos y la ejecución general aún exige controles separados. No elevar \`STAGING_MUTATIONS\` global por conveniencia. No fusionar PR #3 ni cambiar dominio público.


## Corrección de menú y redirección Clerk después de login (24/11/2026)

- Usuario comprobó que tras iniciar sesión en Clerk la portada del subdominio seguía mostrando **«Iniciar sesión»** en barra móvil/hamburguesa. Causa corroborada al comparar \`main/app.js\` con \`cloudflare/mirror-snapshot.js\`: la web pública genera \`authActions\` y \`menuAccount\` a partir de \`current\`; en QA \`GET /v1/auth/me\` se fuerza a invitado por protección (no existe sesión BF legada para Clerk). Es un defecto de integración, no una decisión visual.
- Corregido \`cloudflare/clerk-first-party-qa.js\`: \`/acceso/\` ahora redirige automáticamente a \`/mi-cuenta/\` tras verificación exitosa con Clerk del rol admin. En \`/espejo/\` se cargan Clerk SDK + \`/espejo/clerk-menu-sync.js\`; este script solicita JWT Clerk y valida \`/v1/auth/clerk/me\` con el Worker antes de transformar los enlaces originales de barra superior y menú hamburguesa de \`#/acceso\` / \`#/registro\` en \`/mi-cuenta/\` y \`/administracion/\`; incorpora cerrar sesión en el menú. MutationObserver sobre hijos inmediatos de \`#app\` vuelve a aplicar el estado al cambiar entre Inicio/Eventos/Experiencia/FR, respetando estructura y estilos originales. Visitantes no verificados ven el menú original de invitado.
- Política CSP del espejo ampliada **solo para el host QA** a recursos de \`clerk.bellaquitas.fr\` y \`accounts.bellaquitas.fr\`, manteniendo medios/estilos originales. No hay tokens persistidos en \`localStorage\`, no se habilitan escrituras admin generales ni se introduce Supabase.
- Commit de aplicación \`dac4a9030e1a57eb9feeec73f438561f56fc653d\` y pruebas \`85879c08dc98eeb833748d1a6c3040b484c49dbf\`. La prueba anterior era una fixture HTML sin CSP; se corrigió para usar una fixture con CSP y comprobar la ampliación precisa.
- Desplegada nueva versión Worker **\`29dfd9ae-5b43-4313-961e-8e5f9b0fb7e8\`**, deployment \`37db52e6-bcd4-4c19-907e-64f362918a37\`, con 30/30 bindings preservados y \`STAGING_MUTATIONS=disabled\`. Rollback disponible a versión \`1fbf2e53-771f-4b55-95f9-393161d22c60\`.
- Browser Rendering confirma que \`/espejo/\` sirve correctamente el diseño original, hamburguesa, nuevos scripts Clerk/menu y CSP ampliado. **Limitación**: Browser Rendering no conoce la sesión personal del usuario; sigue pendiente verificar con su cuenta real que al volver a Inicio se vean los enlaces y que el acceso al panel funcione end-to-end.
