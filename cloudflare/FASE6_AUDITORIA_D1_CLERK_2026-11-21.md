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

## Ampliación: lectura completa de 23 tablas + acceso Clerk (21/11, 22:49 UTC)

**Alcance:** Cloudflare D1 API `SELECT` + `PRAGMA foreign_key_check`, sin escritura. Comparación por filas completas normalizadas dentro del conector; no se volcaron nombres, correos, identificadores ni hashes.

| Métrica | D1 preproducción | D1 staging | Recuperación histórica |
| --- | ---: | ---: | ---: |
| Tablas | 23 | 23 | 23 (esquema histórico distinto) |
| Índices | 18 | 18 | 17 |
| Triggers | 9 | 9 | 5 |
| Perfiles | 7 | 7 | 6 |
| Administradores | 2 | 2 | 2 |
| Puntos históricos | 1.999.998 | 1.999.998 | 1.999.998 |
| Visitas | 0 | 0 | 0 |
| Vinculaciones Clerk | 0 | 0 | no existe tabla |
| Errores de FK | 0 | 0 | 0 |

**18 de las 23 tablas de preproducción y staging coinciden por filas completas**. Diferencias (no forzar igualdad ni copiar tablas operativas): `auth_admin_sessions` (0/5), `auth_email_rate_limits` (0/8), `auth_sessions` (0/9), `media_migration_log` (0/3) y `migration_audit` (0/9). En las 23 tablas comparadas hay **0 filas históricas ausentes en preproducción**, pero esta verificación se realiza contra D1 recuperación (snapshot), **no** contra el proveedor original vivo.

Clerk, en lectura directa (21/11): 0 usuarios en development y 0 en production; Google OAuth de producción configurado. Dominio `bellaquitas.fr` en Clerk `complete` (DNS/SSL/mail); modo de registro `restricted`; Google y contraseña habilitados. **No existe aún prueba de identidad de los siete titulares ni una sesión real vinculada.** El registro restringido y la ausencia de usuarios requieren un proceso seguro de incorporación de titulares antes del corte; no abrir inscripciones indiscriminadamente ni generar usuarios/saldos artificiales.

Se amplía `test_clerk_links_guard.py` para extraer las consultas de **ambos endpoints reales** desde los archivos JS y ejecutarlas con SQLite sintético, comprobando que: vínculo `pending` falla, vínculo confirmado y sustentado funciona, y vínculo histórico invalidado vuelve a fallar. Se ejecuta en la CI existente sin acceder a cuentas reales. **No activar flags de producción**.

El propietario ya había aprobado las capturas del plan gratuito y respaldos cifrados/restaurados anteriores. **No repetir esos ensayos por rutina.** La presente prueba no reemplaza la conciliación final del origen activo ni los controles de CPU y autorización.

## Bloqueo de falso "7/7" y pruebas CI

Se reforzó el planificador `plan-clerk-verified-links.mjs`: su `complete` histórico **solo** corresponde a la cohorte Google; añade `googleCohortComplete` y `fullCutoverReady:false` explícito mientras falte demostrar el séptimo perfil email, el delta final del origen y las QA reales. Ni siquiera una simulación 6/6 Google puede habilitar el corte completo. `test-clerk-verified-links.mjs` lo comprueba sin usuarios ni accesos reales.

El nuevo `test_clerk_read_queries_require_current_source_proof` ejecuta sobre SQLite sintético el SQL leído de `clerk-auth-bridge.js` y `clerk-session-exchange.js`, antes y después de confirmar la evidencia y después de invalidarla. GitHub Actions **Bellaquitas Fase 6 - identidades Clerk sin produccion** run `44958779740`: `success` con esta prueba. GitHub Actions del refuerzo del planificador run `44958916899`: `success`. QA migración y Cloudflare safe del mismo commit: `success`.

Comprobación de solo lectura de Cloudflare posterior: zona `bellaquitas.fr` sigue `pending` con plan `Free Website` y **0 Worker Routes**. El último despliegue staging detectado era anterior a los commits actuales; `STAGING_MUTATIONS=disabled` y `ALLOW_NEW_ACCOUNTS=no`. Ninguna orden de despliegue de producción, modificación DNS ni alta de usuario en esta tarea.

## Ampliación CPU Workers Free — 22/11/2026 (consulta sin despliegue)

Se consultó directamente `events.workersInvocations` en Cloudflare Analytics SQL con scope de cuenta autorizado, **solo lectura**, intervalo 21/11 21:40 UTC–22/11 01:00 UTC, datos adaptativamente muestreados. Para el script `bellaquitas-api-staging`, versión desplegada `258d852c-753d-4443-9ff2-48c05c3bca22`:

| Indicador | Muestra observada |
| --- | ---: |
| Invocaciones de staging | 2463 |
| Invocaciones con más de 10 ms CPU | **7** |
| CPU máxima aproximada (función SQL `APPROX_MAX`) | **18.019 ms** |
| HTTP 200 `success` | 1615 registros; **7** sobre 10 ms; máximo aproximado 18.019 ms |
| HTTP 206 `success` | 416 registros; **0** sobre 10 ms; máximo aproximado 6.304 ms |
| HTTP 401 `success` | 189 registros; 0 sobre 10 ms |

Cloudflare documenta la referencia **10 ms CPU por solicitud en Workers Free** (<https://developers.cloudflare.com/workers/platform/limits/>). La muestra de `206` no acredita por sí sola caché frío de todas las rutas. El dataset no trae la ruta HTTP concreta y no se ha medido todavía un **JWT Clerk autenticado real**. Por ello **NO** certificar `FREE_TIER_CPU_VERIFIED` ni `realStagingCpuMaxBelow10ms`. Queda una causa de HTTP 200 por identificar/optimizar; no aumentar plan ni debilitar KDF para esquivar el límite.

Se registró la nueva evidencia estructurada en `release-gates-2026-11-15.json`, sin sobrescribir la medición anterior, y se añadieron aserciones en `test-release-gates.mjs` para impedir que las 7 superaciones se ignoren en una aprobación automatizada.

## Nueva comprobación de integridad de cuentas

Consulta D1 exclusivamente `SELECT` en preproducción y staging: 7 perfiles, 2 administradores, 1.999.998 puntos, 0 visitas, 7 vínculos de identidad original, **0** vínculos Clerk y **0** errores `PRAGMA foreign_key_check` en ambos. Clerk producción sigue con **0 usuarios**: no hay titularidades demostradas para crear siete asociaciones. Requiere flujos reales de autenticación antes de vincular; no crear cuentas desde email o `external_id` sin pruebas independientes.

Ningún acceso de producción, credencial, dominio, dato o copia de seguridad ha sido alterado por esta auditoría. Se conserva la reversión Wallet.

## Guardarraíl de publicación añadido (22/11)

`release-policy.mjs` ya no admite una certificación de CPU basada únicamente en marcar `realStagingCpuMaxBelow10ms=true` u otras banderas. Para una publicación futura exige un objeto **`phase6CpuSafety.releaseCpuAttestation` separado** de la auditoría histórica y perteneciente a la versión efectivamente desplegada, con: ID de versión válido, constancia de coincidencia entre versión medida y desplegada, filas analizadas, **0 invocaciones muestreadas mayores a 10 ms**, máximo aproximado hasta 10.000 µs, ensayo real del JWT Clerk, prueba de vídeo HTTP 206 en caché frío y fuente de medición. **No existe aún esta prueba positiva en producción ni en el staging definitivo; el gate continúa cerrado.**

`test-release-gates.mjs` incorpora ensayos completamente sintéticos de: ausencia de evidencia, evidencia con siete excedencias, JWT sin medir y versión incorrecta. En los cuatro casos la autorización de lanzamiento debe ser falsa. Solo una prueba positiva sintética de todas las condiciones puede permitir al propio test evaluar la ruta teórica de corte, sin efectuarlo.

## Optimización de la navegación y nueva medición de staging — 22/11/2026

Cambios de código de la rama: `mirror-navigation-guard.js` evita dividir y unir **cinco veces** el JavaScript original durante su transformación en el Worker. Mantiene las comprobaciones de unicidad y ausencia de marcadores. La prueba nueva `test-mirror-navigation-cpu-regression.mjs` compara **byte por byte** el resultado optimizado con el algoritmo anterior sobre el renderer congelado de **177.758 caracteres**, incluyendo casos adversos de marcadores ausentes/duplicados. CI de migración `44971685293` terminada con **success** y relanzada tras desplegar staging, nuevamente **success**. Sin rediseño ni cambios de datos.

Medición orientativa Node.js, **12 ejecuciones de la misma transformación**, runner GitHub Actions 22/11: antes **26,145 ms** de CPU, después **7,715 ms**, reducción aproximada del **70,5 %**. No equiparar Node.js y Workers.

Despliegue aislado del Worker staging mediante **Cloudflare Builds existente**: ID `a5d087f6-f24e-4876-a9bb-f443f0f0bc9a`, resultado **success**, commit `bc8ff07487990d111a4e8a0ddb9f5f0f5a686efd`, versión `ace430e1-75f1-4097-9e4f-f65d942d8dac`. Se comprobó después: `STAGING_MUTATIONS=disabled`, `ALLOW_NEW_ACCOUNTS=no`, flags de Clerk no activos, bindings D1/Assets/VIDEO_QA_PROXY conservados. Zona pública y `main` no modificados.

Muestra inicial de CPU real **solo de esa nueva versión** consultada en Cloudflare Analytics SQL (`workersInvocations`, muestreo adaptativo, solo lectura):
- HTTP **200**: 89 muestras, **0** >10 ms; `APPROX_MAX` **8.927 µs**.
- HTTP **206**: 26 muestras, **0** >10 ms; `APPROX_MAX` **3.955 µs**.
- Otros estados: 8 muestras; total **123**, **0** >10 ms.

**No se declara CPU certificada.** El número y variedad de las muestras es insuficiente para cubrir caché fría de todas las rutas, cargas y JWT Clerk reales. No se ha podido atribuir las siete excedencias anteriores a una URL exacta por la granularidad del dataset, así que tampoco se declara demostrado que todas se debieran a este parche. `FREE_TIER_CPU_VERIFIED=no`, `releaseCpuAttestation` ausente y publicación bloqueada. Los resultados anteriores negativos quedan preservados, no se reescribe la historia. El coste de Workers Free y las copias de seguridad habían sido comprobados anteriormente y **no se repiten**.

La conciliación final del proveedor antiguo activo y la prueba de titularidad de **6 identidades Google + 1 email** siguen pendientes. Clerk sigue con 0 cuentas al comenzar esta tarea; no crear asociaciones por email, nombre o identificadores no verificados. No publicar ni pedir pruebas manuales al propietario antes de terminar la preparación.

## Corrección de alcance — Clerk exclusivamente para 2 administradores (22/11/2026)

**Decisión del propietario, ya indicada anteriormente y confirmada de nuevo:** migrar a Clerk únicamente las **dos cuentas administrativas originales**, no los otros usuarios. La expectativa anterior de **6 cuentas Google + 1 email** para Clerk era un arrastre erróneo del inventario histórico, **no** el alcance real de autenticación deseado.

Comprobaciones de solo lectura en la D1 preparada: **2 perfiles `role=admin` con `auth_identity_links.provider=google`**, **1 perfil puerta Google**, **3 socios Google** y **1 socio email**, en total 7 perfiles históricos. Ni los 5 perfiles no-administradores ni sus puntos, visitas, identificadores, actividad y medios se borran o editan. No hay cuentas de esos perfiles en Clerk que eliminar: las instancias development y production de Clerk siguen con **0 usuarios**. El registro de Clerk sigue `restricted` y el dominio y OAuth Google están configurados. **No se han dado privilegios a usuarios en Clerk ni se han creado usuarios por coincidencia de email.**

Código corregido solo en rama de migración:
- `planClerkAdminLinks` exige exactamente 2 registros Google de perfil administrativo y coteja `provider_user_id` de Google **verificado** en Clerk; el plan es `dryRun`, no crea cuentas ni escribe datos
- `clerk-auth-bridge.js` y `clerk-session-exchange.js` exigen además `p.role='admin'`, `l.evidence_provider='google'`, prueba de identidad histórica actual, vínculo `migration_confirmed` y fecha `verified_at` no nula; los demás perfiles reciben rechazo, no sesión
- `clerk-login-page.js`: la ruta de acceso Clerk lleva siempre al panel de administración en una nueva pestaña y exige reautenticación, nunca a «Mi espacio» para no administradores; textos ES/FR para dos administradores
- `release-policy.mjs` y `release-gates-2026-11-15.json`: despliegue condicionado a **exactamente dos usuarios en Clerk producción**, **2/2 vínculos Google+D1 comprobados**, **0 vínculos Clerk no-admin**, titularidad acreditada, QA de reautenticación, CPU de JWT y controles ya existentes. No se pide migrar a Clerk las otras cinco identidades. Las 7 fichas históricas sí se mantienen para integridad, sin ninguna operación DELETE.
- Pruebas sintéticas nuevas/actualizadas en `test-clerk-verified-links.mjs`, `test-clerk-auth-bridge.mjs`, `test-clerk-login-page.mjs`, `test_clerk_links_guard.py`, `test-release-gates.mjs`.

**Límite operativo:** para crear dos cuentas Google en Clerk con vinculación fiable se necesitan las credenciales de acceso de los titulares **mediante Google real** (no compartir contraseñas) y las direcciones/cuentas originales verificables. El conector Clerk no puede fabricar `external_accounts.provider_user_id` de Google ni acreditar que un correo coincide con el sujeto OAuth original. No registrar cuentas anónimas o ficticias, no abrir inscripción pública, no forzar cambio de proveedor ni modificar DNS hasta completar el proceso seguro.

Los pasos de registro y reautenticación personales continúan reservados para la etapa final según la preferencia del propietario. Mantener producción y `main` intactos, `PUBLISH_APPROVED=no`, `CLERK_JWT_ENABLED=no` y `CLERK_EXCHANGE_ENABLED=no` en configuración de preproducción.

## Nueva decisión del propietario — 22/11/2026 · primera cuenta Clerk y altas posteriores

El propietario proporcionó una sola dirección de correo para dar de alta **únicamente su cuenta inicial** en Clerk. Se ha creado **un usuario real** en la instancia Clerk `production` mediante el conector autorizado, sin contraseña definida por el asistente. **No registrar direcciones personales ni IDs de usuario en este repositorio.** La API de Clerk devuelve estado del email `verified`, pero todavía **no tiene ningún `external_accounts` de Google**: esto NO prueba por sí solo que sea la identidad Google histórica ni permite asignar rol `admin` en D1.

**Alcance corregido** (sustituye el apartado anterior de «solo dos administradores»):
- 1 cuenta precargada; una vez disponible la nueva web, **otras personas deberán poder registrarse directamente en Clerk** y conservar acceso normal como socios. No crear ni provisionar por adelantado a esos usuarios.
- **Rol predeterminado de nuevas cuentas: `socio`; nunca `admin`.** El propietario utilizará el **panel de administración ya protegido** para cambiar el rol cuando corresponda. Los permisos reales se leen de la base D1, no de emails ni `unsafe_metadata` de Clerk.
- Los 7 perfiles históricos, incluidos 2 administradores, permanecen en D1 sin eliminarse o modificar puntos. Los demás **no tienen que migrarse de oficio** a Clerk, pero pueden registrarse personalmente después del lanzamiento.
- La rama restaura las rutas de inicio de sesión de miembros vinculados con prueba histórica; no se mantiene el bloqueo administrativo universal introducido en la orden anterior. Esto no autoriza por sí solo la creación de perfiles desde Clerk.
- **Signups de la instancia Clerk production siguen restringidos actualmente** para evitar altas en una web aún no publicada. Abrirlos exige completar flujo seguro de alta Clerk→perfil D1 con rol `socio`, pruebas contra duplicados, límites de coste y la publicación autorizada.
- Para enlazar la primera cuenta con el administrador histórico se necesita **inicio de sesión real en Google** y cotejo del identificador OAuth del titular; no basta con que coincida el email. El vínculo `auth_clerk_links` todavía es 0, y no se debe inventar.
- La política de release fue actualizada a `one-seeded-owner-with-future-self-signup` y exige identidad original de dueño confirmada, ausencia de ascenso automático a admin y perfil de registro socio comprobado. No publicar ni cambiar DNS antes de tener todo acreditado.

Ninguna de estas correcciones permite borrados de miembros, cambios de saldo ni apertura pública de registros por sí sola. El antiguo objetivo «2 cuentas Clerk exactas» queda **supersedido**.

## Preparación completada del registro autónomo futuro (22/11/2026)

Se ha añadido **solo a la rama de migración, sin ejecutar DDL ni abrir registros públicos**:

- `migrations/0010-clerk-new-members.sql`: tabla **aditiva** de mapeo Clerk→perfil, preservando la base histórica. Triggers rechazan unir una cuenta Clerk nueva con un perfil histórico, con perfil admin, saldo no nulo, rol modificado o con otro vínculo Clerk; impiden reasignar identidades. Los perfiles se crean como `socio` y solo pueden ser promovidos desde el panel con permisos reforzados y auditoría.
- `clerk-native-members.js`: tras validar el JWT Clerk en la ruta de sesión, el registro está **cerrado por defecto** y solo puede activarse cuando existen tres flags explícitas (`CLERK_NATIVE_LOGIN_ENABLED=yes`, `CLERK_SELF_SIGNUP_ENABLED=yes`, `CLERK_OWNER_GOOGLE_BOUND=yes`) **Y** un `CLERK_OWNER_USER_ID` de formato válido que tiene vínculo Google real `migration_confirmed` con administrador original en D1. Impide duplicar la cuenta precargada del propietario. D1.batch inserta socio y vínculo juntos; cero roles administrativos, puntos, visitas y contraseñas editados. Reconoce a miembros ya inscritos sin nueva escritura.
- `clerk-auth-bridge.js` lee roles de la D1 en tiempo de consulta; `clerk-session-exchange.js` permite la creación de socio en POST solo con flags y comprobaciones, jamás en `admin/step-up`. Una elevación futura de rol se obtiene de D1 bajo los controles administrativos existentes.
- `test-clerk-native-members.mjs` y `test_clerk_native_members_guard.py` ejecutan pruebas de permisos, socios con cero saldo, reenvío duplicado, vínculos históricos (incluidos socios antiguos sin puntos), inmutabilidad y prohibición de ascensos automáticos. Incluidas en `.github/workflows/qa-clerk-phase6.yml`.

**Límites expresos:** Esta preparación **no** implica que la web ya permita registrar nuevas personas: la instancia Clerk mantiene `sign_up_mode=restricted` y los flags de alta permanecen desactivados. La migración `0010` **NO ha sido aplicada todavía** en staging ni preproducción, y el esquema vigente y respaldo existentes no se modifican. Primero se debe verificar por Google al titular original, instalar y auditar el esquema en ambiente aislado y comprobar el rendimiento de Clerk; solo al publicar se podrá abrir el registro autónomo. No añadir correo o ID privado de propietario en el repositorio.

## Vinculación de la cuenta original del propietario — preparación segura (22/11/2026)

Nueva solicitud del titular: que su **primera cuenta Clerk ya creada** utilice exactamente la **misma ficha histórica de administrador Bellaquitas**, conservando **todos los datos**. No crear otro perfil ni transferir/copiar/reiniciar puntos por correo.

**Revisión directa:** Clerk producción tiene una cuenta creada con correo verificado, pero esa cuenta aún muestra **0 `external_accounts` Google**. Preproducción y staging D1 muestran **2 administradores**, ambos con subject Google original, pero `profiles` no guarda correo y `auth_email_credentials` no permite demostrar la cuenta del propietario. **0 vínculos Clerk confirmados**. Esta evidencia NO acredita cuál de las dos cuentas D1 pertenece al correo: conceder admin basándose solo en coincidencia del email sería inseguro.

**Se ha implementado y probado en rama de migración, sin publicar ni habilitar todavía:**

- `clerk-owner-claim.js`: ruta POST `/v1/auth/clerk/claim-original`, cerrada salvo `CLERK_OWNER_LINK_ENABLED=yes`, `CLERK_JWT_ENABLED=yes`, ID Clerk del propietario fijado en entorno (no en GitHub) y secreto privado Clerk válido. Comprueba origen mismo sitio, JWT Clerk firmado y verificación reciente `fva[0] ≤2`; consulta Backend API Clerk con tiempo/bytes limitados y exige **una única identidad OAuth Google verificada**; obtiene el subject de **la API de Clerk**, no de un correo, parámetro o metadata editable. Busca en D1 solo la identidad Google histórica cuyo `provider_subject` sea exactamente el mismo y cuyo perfil tenga rol admin; verifica que no existe otra vinculación y crea el vínculo `migration_confirmed` con evidencia e instante real. Es idempotente y falla cerrado si hay diferencias. **Nunca hace `INSERT`, `UPDATE` ni `DELETE` en perfiles, puntos, visitas, roles, eventos o medios.**
- `bellaquitas-api-staging.js` incorpora la ruta (sin permitirla por defecto); `clerk-login-page.js` intenta vincular únicamente tras pulsar «Continuar» en una autenticación administradora y recibir un rechazo 403 por vínculo ausente; si obtiene 200, reintenta el intercambio de sesión con el perfil histórico. El panel sigue exigiendo su step-up propio.
- `test-clerk-owner-claim.mjs` y pruebas UI cubren: token de otra cuenta, origen cruzado, sesión no reciente, Google no verificado, sujeto Google ajeno, dos identidades Google, intento de reasignación, petición sin flags, vínculo correcto e idempotente, datos históricos intactos. Añadidas a GitHub Actions de la fase 6; las pruebas sintéticas completaron con **success**.

**No está vinculada todavía la cuenta real.** El titular debe autenticarse con Google original en Clerk cuando el acceso esté listo. Solo entonces habrá subject OAuth verificable y será posible confirmar el vínculo sin arriesgar los datos. Los secretos de Clerk se mantendrán en Cloudflare, nunca en el código. No se activó el endpoint, el registro público, el DNS ni el despliegue a main.

## Decisión definitiva del propietario (22/11): administrador NUEVO con la cuenta Clerk existente

El propietario **autoriza crear una ficha administrativa nueva** con su única cuenta Clerk ya provisionada, aunque no se pueda recuperar la identidad Google histórica. Acepta empezar con **0 puntos y visitas en esa nueva ficha**. NO autoriza borrar, convertir ni atribuir por suposición las fichas anteriores.

**Resultado implementado (rama aislada, no publicado)**:
- Se creó `migrations/0011-clerk-owner-bootstrap.sql`: una tabla **aditiva** `auth_clerk_owner_admins` con asignación uno-a-uno Clerk user→perfil nuevo. Trigger limita a **un propietario inicial**, exige una ficha de administración nueva con **0 puntos/visitas**, impide reaprovechar un perfil con identidad histórica, bloquea duplicados y reasignaciones. Nada se borra.
- `clerk-new-admin-bootstrap.js` implementa `POST /v1/auth/clerk/bootstrap-new-admin`, opt-in y **apagado por defecto**. Exige `SITE_MODE=production`, `CLERK_OWNER_BOOTSTRAP_ENABLED=yes`, un `CLERK_OWNER_USER_ID` y `CLERK_OWNER_EMAIL` fijados en Cloudflare (no GitHub), JWT RS256 firmado, origen mismo sitio, primer factor reciente (`fva[0] ≤ 2` minutos), consulta autenticada al Backend de Clerk y **`last_sign_in_at > created_at`**. Verifica que la dirección principal de la cuenta sigue siendo la indicada. No basta el email marcado `verified` durante la creación API; se necesita que el titular **haya entrado realmente** en esa cuenta con Clerk.
- La instancia Clerk production tiene `auth_email.sign_in_strategies=["email_code"]`, Google OAuth habilitado y alta de otros usuarios restringida: el propietario podrá usar **código de correo o Google**, sin obligación de recuperar el viejo identificador Google.
- La inserción en la D1 preparada será atómica: perfil nuevo `admin` y vínculo Clerk nuevo en una sola transacción. Los demás miembros seguirán dándose de alta como `socio`; roles posteriores los administrará el propietario desde el panel existente.
- `clerk-session-exchange.js`, `clerk-auth-bridge.js` y el frontend de `clerk-login-page.js` resuelven esa nueva ficha solo con mapping seguro y flag de lectura explícito; el panel exige además reautenticación administrativa. Si el Google antiguo sí coincide, la UI intenta **primero** el vínculo histórico para conservar los datos.
- Se añadieron `test-clerk-new-admin-bootstrap.mjs`, `test_clerk_owner_bootstrap_guard.py` y pruebas de UI/release; comprueban prohibición de correo de API sin inicio real, identidad ajena, sesión no reciente, dobles administradores, apropiación de perfil histórico, creación repetida y protección de saldos, y nueva admisión de socios sin ascenso.

**Estado real verificado:** 1 usuario de Clerk ya provisionado, **0 inicios de sesión** (`last_sign_in_at=null`), **0 vinculaciones Clerk en D1**, y la migración SQL 0011 **todavía no aplicada**. Por tanto el rol `admin` en la ficha NUEVA **no se ha concedido todavía**. No es correcto declarar «administrador activo» antes de la primera verificación real del titular.

La nueva ruta y los flags no están habilitados en producción; `main`, DNS, medios, datos históricos y saldos reales siguen sin cambios. El login Clerk continúa preparado como único sistema definitivo para todos los usuarios, pero pendiente de publicación segura.
