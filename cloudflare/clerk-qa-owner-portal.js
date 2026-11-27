/* Bellaquitas Fest: panel de ensayo de la NUEVA cuenta Clerk del titular.
 * Solo staging, subdominio exacto, identidad Clerk firmada y perfil
 * auth_clerk_owner_admins. No altera cuentas históricas ni producción. */
import {verifyClerkJwt} from "./clerk-auth-bridge.js";
import {ticketDraft,TICKETING_PENDING,ticketSettings,readTicketSettings} from "./shotgun-qa-config.js";
import {BF_PREMIUM_CSS,BF_PREMIUM_JS} from "./qa-premium-overlay.js";
import {qaMediaRoute,qaMediaProbe,qaMediaPublishedRoute,qaMediaRead} from "./qa-media-drafts.js";
import {lfsStatus} from "./qa-lfs-policy.js";
const QA_OWNER_ORIGIN="https://pruebas.bellaquitas.fr";
const QA_OWNER_HEADERS={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow",
 "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","X-Frame-Options":"DENY"};
function ownerReply(body,status=200){
 return new Response(JSON.stringify(body),{status,headers:{
  ...QA_OWNER_HEADERS,"Content-Type":"application/json; charset=utf-8"
 }});
}
function ownerReady(request,env){
 const url=new URL(request.url);
 return url.origin===QA_OWNER_ORIGIN&&env?.SITE_MODE==="staging"&&
  env.STAGING_MUTATIONS==="disabled"&&env.ALLOW_NEW_ACCOUNTS==="no"&&
  env.CLERK_JWT_ENABLED==="yes"&&env.CLERK_EXCHANGE_ENABLED==="no"&&
  env.CLERK_NATIVE_LOGIN_ENABLED==="no"&&
  /^user_[A-Za-z0-9]{10,128}$/.test(env.CLERK_OWNER_USER_ID||"")&&
  typeof env.DB?.prepare==="function";
}
async function readOwner(request,env,verify){
 const signed=await verify(request,{...env,CLERK_ISSUER:"https://clerk.bellaquitas.fr",
  CLERK_ALLOWED_ORIGIN:QA_OWNER_ORIGIN});
 if(!signed||signed.subject!==env.CLERK_OWNER_USER_ID)return null;
 return env.DB.prepare(
  "SELECT p.id,p.name,p.role,p.member_code,p.points,p.lifetime_points,p.visits "+
  "FROM auth_clerk_owner_admins b JOIN profiles p ON p.id=b.profile_id "+
  "WHERE b.clerk_user_id=? AND b.evidence_type='clerk_recent_verified_session' "+
  "AND p.role='admin' LIMIT 1"
 ).bind(signed.subject).first();
}
// Read-only probe: fixed repository and path, no token or upstream body returned.
async function mediaConnection(env,fetcher=fetch){
 const data=await qaMediaProbe(env,fetcher);
 return ownerReply(data,data.connected?200:data.reason==="missing_token"?503:502);
}
// Configuración aprobada. Exclusivamente en servidor; nunca en el HTML ni en el catálogo de socios.
const ROULETTE_WEIGHTS=Object.freeze([{"id":"twoShots","weight":13},{"id":"soft","weight":21},{"id":"shot","weight":15},{"id":"drink","weight":15},{"id":"early","weight":14},{"id":"photo","weight":8},{"id":"second","weight":8},{"id":"entry","weight":6}].map(Object.freeze));
function rouletteConfig(){return {prizes:ROULETTE_WEIGHTS,total:ROULETTE_WEIGHTS.reduce((sum,p)=>sum+p.weight,0),active:false};}
// Deterministic mapping for all 100 equally likely buckets. No award or balance writes.
export function qaRoulettePrize(bucket){
 if(!Number.isInteger(bucket)||bucket<0||bucket>=100)throw Error("Invalid roulette bucket");
 let remaining=bucket;
 for(const p of ROULETTE_WEIGHTS){if(remaining<p.weight)return p.id;remaining-=p.weight;}
 throw Error("Invalid roulette configuration");
}
function qaRoulettePreview(){
 // Rejection sampling prevents modulo bias (200 is divisible by 100).
 const byte=new Uint8Array(1);
 do{crypto.getRandomValues(byte);}while(byte[0]>=200);
 return {simulation:true,prize_id:qaRoulettePrize(byte[0]%100),awarded:false,points_debited:0};
}
function portalBrowser(){
function upgradeMenuIcon(){const el=document.querySelector('.bf-account-menu-tab .ico');if(el)el.innerHTML='<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>';}

"use strict";
const $=id=>document.getElementById(id);
let clerk=null,owner=null,saving=false;
const path=location.pathname;
const screen=path==="/perfil/"?"profile":path==="/tarjeta/"?"card":path==="/administracion/"?"admin":path==="/eventos/"?"events":path==="/premios/"?"rewards":path==="/entradas/"?"tickets":"home";
const lang=()=>{try{return localStorage.getItem("bellaquitas-lang")==="fr"?"fr":"es";}catch{return "es";}};
let language=lang();
const dictionary={
 es:{mediaTokenMissing:"La credencial de GitHub no está configurada.",mediaTokenInvalid:"GitHub ha rechazado la credencial. Revisa o renueva el token privado.",mediaTokenAccess:"GitHub no autoriza el acceso al repositorio privado. Revisa el permiso Contents y el repositorio seleccionado.",mediaRateLimited:"GitHub ha limitado temporalmente las solicitudes.",mediaNetwork:"No se ha podido contactar con GitHub.",mediaBadIndex:"El índice de álbumes no tiene el formato esperado.",ticketCheckout:"Comprar entradas",ticketCheckoutPending:"La compra integrada se activará cuando Shotgun esté conectado. No se ha realizado ningún pago.",ticketClose:"Cerrar",ticketHistory:"Mi historial de entradas",ticketPurchased:"Entradas compradas",ticketPurchasePoints:"Puntos por compras",ticketSyncPending:"Sin sincronizar · conexión pendiente",ticketNoHistory:"El historial aparecerá tras verificar las compras con Shotgun. No se han calculado tus estadísticas.",ticketSecure:"El pago se realizará mediante el módulo oficial de Shotgun dentro de Bellaquitas.",ticketRule:"Los puntos se concederán solo por entradas pagadas y verificadas. La cantidad por entrada está pendiente de configuración.",ticketWidgetAdmin:"Widget de compra integrado: pendiente del código oficial",ticketApiAdmin:"API de entradas y verificación: pendiente de acceso",ticketPointsAdmin:"Puntos por entrada: sin configurar",mediaDrafts:"Álbumes privados de prueba",mediaUpload:"Subir archivo de prueba",mediaAlbum:"Nombre del álbum",mediaLimit:"Fotografías JPG, PNG o WebP hasta 25 MB: optimización automática a un máximo de 1 MiB. MP4 hasta 1 MiB por ahora; vídeos de 300 MB pendientes de almacenamiento seguro. Solo borradores privados.",mediaOptimizing:"Optimizando fotografía…",mediaOptimized:"Fotografía optimizada y guardada. Conserva el original en tu dispositivo.",mediaOptimizeFailed:"No se pudo optimizar la fotografía sin reducirla más de lo permitido. Prueba otra imagen.",mediaVideoPending:"La subida de vídeos grandes (hasta 300 MB) todavía no está habilitada. No se ha subido el vídeo.",lfsTitle:"Vídeos grandes · modo sin gastos",lfsBudget:"Presupuesto del proveedor pendiente de verificar",lfsTransport:"Transporte seguro pendiente de verificar",lfsPending:"Integración de vídeos pendiente",lfsUnavailable:"Control de cuota no disponible. Las transferencias están bloqueadas.",lfsReserved:"Reserva interna de almacenamiento",lfsBandwidth:"Reserva interna de transferencia (32 días)",lfsNote:"Las reservas locales no representan el consumo total de GitHub. No se permite sobrepasar el presupuesto.",mediaInputTooLarge:"La fotografía supera los 25 MB o el vídeo supera los 300 MB.",mediaSend:"Guardar borrador",mediaDone:"Archivo guardado en borradores privados.",mediaFailure:"No se pudo completar la operación. Revisa el inventario antes de reintentar.",mediaPreview:"Ver archivo",mediaPublish:"Publicar álbum",mediaUnpublish:"Retirar álbum",mediaPublishConfirm:"¿Publicar los archivos actuales de este álbum para los socios verificados? Confirma que tienes permiso para difundirlos.",mediaUnpublishConfirm:"¿Retirar el álbum de la galería de socios sin borrar sus archivos?",mediaPublished:"Publicado para socios",mediaPrivate:"Borrador privado",mediaPublicationDone:"Visibilidad actualizada.",mediaMemberGallery:"Ver galería de socios",mediaDelete:"Eliminar",mediaDeleteConfirm:"¿Eliminar este archivo de Moments y de la versión actual del repositorio privado? Las versiones anteriores de Git pueden conservarlo.",mediaDeleted:"Archivo eliminado de Moments.",mediaDeleteFailure:"No se ha podido confirmar la eliminación.",mediaPending:"Pendiente de conciliación",mediaNoDrafts:"No hay archivos de prueba.",tickets:"Entradas",ticketIntro:"Compra tus entradas oficiales con Shotgun cuando se abra la venta.",ticketEmpty:"Todavía no hay entradas disponibles.",ticketMy:"Mis entradas",ticketNote:"Las entradas y los QR se consultarán en Shotgun. La sincronización con Bellaquitas todavía no está activa.",ticketAdmin:"Entradas · Shotgun",ticketConfig:"Conexión pendiente",ticketGuide:"Configura los enlaces oficiales del organizador y el evento. El widget y la API se conectarán tras verificar el acceso.",ticketConnect:"Conectar con Shotgun",ticketConnectGuide:"Abre Shotgun Smartboard para crear tu cuenta o iniciar sesión. Cuando tengas un organizador y un evento, vuelve aquí y guarda sus enlaces públicos.",ticketDisconnected:"Cuenta no conectada",ticketLinksSaved:"Enlaces guardados · API no conectada",ticketApiHelp:"Dónde encontrar el ID de organizador y el token API",ticketNoSecret:"No introduzcas contraseñas ni tokens en estos campos públicos.",ticketBuy:"Ver en Shotgun",ticketOrg:"Ver organizador",ticketStatus:"Configuración de pruebas",ticketError:"Configuración no disponible.",rouletteAdmin:"Ruleta",rouletteProbability:"Probabilidades de premios",roulettePreview:"Vista previa de la ruleta",rouletteTag:"Gana premios y descuentos",rouletteSpin:"GIRAR",rouletteTotal:"Total",rouletteConfigNote:"Configuración aprobada · giro real desactivado. Los porcentajes no aparecen en la vista del socio.",rouletteLoadError:"No se pudieron cargar las probabilidades.",rouletteLoading:"Cargando configuración…",rouletteDemoCenter:"Probar animación sin premio",rp_twoShots:"2x1 en shots",rp_soft:"Refresco gratis",rp_shot:"Shot gratis",rp_drink:"20% de descuento en una copa",rp_early:"Entrada reducida antes de las 00:00",rp_photo:"Foto profesional gratis",rp_second:"40% en la segunda entrada comprada",rp_entry:"Entrada gratis",mediaCheck:"Comprobar conexión",mediaConnected:"Conexión de lectura verificada. Álbumes:",mediaUnavailable:"Conexión no disponible.",moments:"Bellaquitas Moments",momentsEmpty:"Los álbumes de los eventos aparecerán aquí cuando se publiquen.",momentsAdmin:"Gestionar fotos y vídeos",momentsNote:"Repositorio privado en GitHub. Las cargas desde el panel y la publicación están pendientes de autorización y pruebas.",momentsPhotos:"Abrir fotos en GitHub",momentsVideos:"Abrir vídeos en GitHub",rouletteDemo:"Probar animación",rouletteDemoNote:"Solo animación de prueba: no concede premios ni consume puntos.",home:"Inicio",space:"Mi espacio",card:"Mi tarjeta",rewards:"Premios",events:"Eventos",
 profile:"Perfil",admin:"Panel administrador",edit:"Editar web",logout:"Cerrar sesión",
 active:"Cuenta activa",member:"Mi comunidad",welcome:"Hola",name:"Nombre visible",
 photo:"Cambiar foto de perfil",uploading:"Subiendo tu foto a Clerk…",
 photoDone:"Foto de perfil actualizada.",save:"Guardar cambios",
 accountReady:"Tu cuenta nueva de Bellaquitas está conectada.",
 noSession:"Inicia sesión con Clerk para abrir tu cuenta.",
 error:"No hemos podido cargar tu cuenta. Revisa tu sesión Clerk.",
 saved:"Cambios guardados en tu cuenta nueva de pruebas.",
 badPhoto:"Usa una foto JPG, PNG o WebP de hasta 5 MB.",
 badName:"El nombre debe tener entre 2 y 80 caracteres.",
 badNumbers:"Introduce puntos y visitas válidos.",
 editOwn:"Solo puedes modificar tu nueva ficha de pruebas.",
 resetting:"¿Restablecer a cero tus puntos y visitas de PRUEBAS?",
 pointSaved:"Puntos y visitas actualizados sin tocar otras cuentas.",
 eventsIntro:"Las próximas fiestas, experiencias y noches Bellaquitas en un solo lugar.",eventCalendar:"Calendario oficial",eventsOfficial:"Agenda oficial",
 upcoming:"Próximos eventos",pastEvents:"Eventos anteriores",
 eventsNote:"Los eventos se obtienen de la base de datos. Los registros de pruebas no se anuncian.",
 rewardsIntro:"Consulta las recompensas del club y las opciones previstas para la ruleta.",
 rewardsPending:"Premios pendientes de activación",availableRewards:"Recompensas publicadas",
 roulette:"La ruleta de Bellaquitas",rouletteWarning:"Estas opciones todavía no se pueden canjear.",
 rouletteIntro:"Una experiencia de premios para los miembros de Bellaquitas. Las reglas todavía están por definir.",
 rouletteDisabled:"Girar · Próximamente",rouletteDisclaimer:"El giro real todavía está desactivado; no se entregan premios ni se descuentan puntos.",
 rouletteRulesPending:"Reglas por definir",rouletteYourStatus:"Tu acceso a la ruleta",
 rouletteHow:"Podrás conseguir tiradas mediante visitas, entradas o puntos según las reglas que acordemos.",
 visitsLabel:"Visitas",pointsLabel:"Puntos",ticketsLabel:"Entradas",
 rouletteSampleWarning:"Los ocho premios están definidos. El giro y el canje reales todavía no están activos.",
 rewardsNote:"No se descuentan puntos ni se realizan canjes desde esta página de pruebas.",
 profileNote:"Tu foto y acceso se gestionan con Clerk. El nombre se guarda en tu cuenta nueva de pruebas.",
 emailTitle:"Correo electrónico",emailDesc:"Añade, verifica o cambia el correo desde las opciones seguras de Clerk.",manageEmail:"Gestionar correo",
 passwordTitle:"Contraseña",passwordDesc:"Cambia tu contraseña o configura un método de acceso si tu cuenta lo permite.",managePassword:"Cambiar contraseña",
 securityTitle:"Seguridad y sesiones",securityDesc:"Revisa los métodos de acceso, sesiones y verificaciones en Clerk.",manageSecurity:"Abrir seguridad",
 noEvents:"Todavía no hay eventos publicados en esta sección.",noRewards:"Todavía no hay premios activos para canjear.",eventLocation:"Lugar"},
 fr:{mediaTokenMissing:"Le jeton GitHub n’est pas configuré.",mediaTokenInvalid:"GitHub a rejeté le jeton. Vérifiez ou renouvelez le jeton privé.",mediaTokenAccess:"GitHub refuse l’accès au dépôt privé. Vérifiez les permissions Contents et le dépôt sélectionné.",mediaRateLimited:"GitHub limite temporairement les requêtes.",mediaNetwork:"Impossible de joindre GitHub.",mediaBadIndex:"L’index des albums n’a pas le format attendu.",ticketCheckout:"Acheter des billets",ticketCheckoutPending:"L’achat intégré sera activé après la connexion à Shotgun. Aucun paiement n’a été effectué.",ticketClose:"Fermer",ticketHistory:"Mon historique de billets",ticketPurchased:"Billets achetés",ticketPurchasePoints:"Points liés aux achats",ticketSyncPending:"Non synchronisé · connexion en attente",ticketNoHistory:"L’historique sera disponible après vérification des achats Shotgun. Vos statistiques n’ont pas encore été calculées.",ticketSecure:"Le paiement se fera via le module officiel Shotgun intégré à Bellaquitas.",ticketRule:"Les points seront attribués uniquement aux billets payés et vérifiés. Le nombre de points par billet reste à configurer.",ticketWidgetAdmin:"Widget de paiement intégré : code officiel en attente",ticketApiAdmin:"API billetterie et vérification : accès en attente",ticketPointsAdmin:"Points par billet : non configurés",mediaDrafts:"Albums privés de test",mediaUpload:"Ajouter un fichier de test",mediaAlbum:"Nom de l’album",mediaLimit:"Photos JPG, PNG ou WebP jusqu’à 25 Mo : optimisation automatique à 1 Mio maximum. MP4 jusqu’à 1 Mio pour le moment ; vidéos de 300 Mo en attente de stockage sécurisé. Brouillons privés uniquement.",mediaOptimizing:"Optimisation de la photo…",mediaOptimized:"Photo optimisée et enregistrée. Conservez l’original sur votre appareil.",mediaOptimizeFailed:"Impossible d’optimiser la photo sans dépasser la réduction autorisée. Essayez une autre image.",mediaVideoPending:"Le transfert de grandes vidéos (jusqu’à 300 Mo) n’est pas encore activé. La vidéo n’a pas été envoyée.",lfsTitle:"Grandes vidéos · sans frais",lfsBudget:"Budget du fournisseur à vérifier",lfsTransport:"Transfert sécurisé à vérifier",lfsPending:"Intégration vidéo en attente",lfsUnavailable:"Quota indisponible. Les transferts sont bloqués.",lfsReserved:"Réservation interne de stockage",lfsBandwidth:"Réservation interne de transfert (32 jours)",lfsNote:"Les réservations locales ne représentent pas la consommation totale de GitHub. Aucun dépassement du budget n’est autorisé.",mediaInputTooLarge:"La photo dépasse 25 Mo ou la vidéo dépasse 300 Mo.",mediaSend:"Enregistrer le brouillon",mediaDone:"Fichier enregistré dans les brouillons privés.",mediaFailure:"Opération impossible. Vérifiez l’inventaire avant de réessayer.",mediaPreview:"Voir le fichier",mediaPublish:"Publier l’album",mediaUnpublish:"Retirer l’album",mediaPublishConfirm:"Publier les fichiers actuels de cet album pour les membres vérifiés ? Confirmez que vous avez le droit de les diffuser.",mediaUnpublishConfirm:"Retirer l’album de la galerie des membres sans supprimer ses fichiers ?",mediaPublished:"Publié pour les membres",mediaPrivate:"Brouillon privé",mediaPublicationDone:"Visibilité mise à jour.",mediaMemberGallery:"Voir la galerie des membres",mediaDelete:"Supprimer",mediaDeleteConfirm:"Supprimer ce fichier de Moments et de la version actuelle du dépôt privé ? Les anciennes versions Git peuvent le conserver.",mediaDeleted:"Fichier supprimé de Moments.",mediaDeleteFailure:"La suppression n’a pas pu être confirmée.",mediaPending:"En attente de rapprochement",mediaNoDrafts:"Aucun fichier de test.",tickets:"Billets",ticketIntro:"Achetez vos billets officiels sur Shotgun lorsque la vente ouvrira.",ticketEmpty:"Aucun billet disponible pour le moment.",ticketMy:"Mes billets",ticketNote:"Les billets et QR seront accessibles sur Shotgun. La synchronisation Bellaquitas n’est pas encore active.",ticketAdmin:"Billets · Shotgun",ticketConfig:"Connexion en attente",ticketGuide:"Configurez les liens officiels de l’organisateur et de l’événement. Le widget et l’API seront connectés après vérification de l’accès.",ticketConnect:"Connecter Shotgun",ticketConnectGuide:"Ouvrez Shotgun Smartboard pour créer votre compte ou vous connecter. Une fois votre organisateur et votre événement créés, revenez ici pour enregistrer leurs liens publics.",ticketDisconnected:"Compte non connecté",ticketLinksSaved:"Liens enregistrés · API non connectée",ticketApiHelp:"Où trouver l’identifiant organisateur et le jeton API",ticketNoSecret:"Ne saisissez aucun mot de passe ni jeton dans ces champs publics.",ticketBuy:"Voir sur Shotgun",ticketOrg:"Voir l’organisateur",ticketStatus:"Configuration de test",ticketError:"Configuration indisponible.",rouletteAdmin:"Roue",rouletteProbability:"Probabilités des lots",roulettePreview:"Aperçu de la roue",rouletteTag:"Des lots et des réductions",rouletteSpin:"TOURNER",rouletteTotal:"Total",rouletteConfigNote:"Configuration approuvée · tirage réel désactivé. Les probabilités ne figurent pas dans la vue membre.",rouletteLoadError:"Impossible de charger les probabilités.",rouletteLoading:"Chargement de la configuration…",rouletteDemoCenter:"Tester l’animation sans lot",rp_twoShots:"2x1 sur les shots",rp_soft:"Soft offert",rp_shot:"Shot offert",rp_drink:"20 % de réduction sur un verre",rp_early:"Entrée à tarif réduit avant minuit",rp_photo:"Photo professionnelle offerte",rp_second:"40 % sur la deuxième entrée achetée",rp_entry:"Entrée offerte",mediaCheck:"Vérifier la connexion",mediaConnected:"Connexion en lecture vérifiée. Albums :",mediaUnavailable:"Connexion indisponible.",moments:"Bellaquitas Moments",momentsEmpty:"Les albums des événements apparaîtront ici après leur publication.",momentsAdmin:"Gérer les photos et vidéos",momentsNote:"Dépôt privé GitHub. Les envois depuis le panneau et la publication restent à autoriser et à tester.",momentsPhotos:"Ouvrir les photos dans GitHub",momentsVideos:"Ouvrir les vidéos dans GitHub",rouletteDemo:"Tester l’animation",rouletteDemoNote:"Animation de test uniquement : aucun lot ni point débité.",home:"Accueil",space:"Mon espace",card:"Ma carte",rewards:"Récompenses",events:"Événements",
 profile:"Profil",admin:"Administration",edit:"Modifier le site",logout:"Déconnexion",
 active:"Compte actif",member:"Ma communauté",welcome:"Bonjour",name:"Nom affiché",
 photo:"Changer ma photo de profil",uploading:"Envoi de la photo vers Clerk…",
 photoDone:"Photo de profil mise à jour.",save:"Enregistrer",
 accountReady:"Votre nouveau compte Bellaquitas est connecté.",
 noSession:"Connectez-vous avec Clerk pour accéder à votre compte.",
 error:"Impossible de charger votre compte. Vérifiez votre session Clerk.",
 saved:"Modifications enregistrées dans votre nouveau compte de test.",
 badPhoto:"Choisissez un JPG, PNG ou WebP de 5 Mo maximum.",
 badName:"Le nom doit contenir entre 2 et 80 caractères.",
 badNumbers:"Saisissez des points et visites valides.",
 editOwn:"Vous ne pouvez modifier que votre nouvelle fiche de test.",
 resetting:"Remettre à zéro vos points et visites de TEST ?",
 pointSaved:"Points et visites mis à jour sans toucher aux autres comptes.",
 premiumTitle:"Bellaquitas Premium",premiumDetails:"Cet espace dispose de sa propre page. Les avantages, conditions et accès restent à configurer.",
 eventsIntro:"Les prochaines soirées et expériences Bellaquitas au même endroit.",eventCalendar:"Calendrier officiel",eventsOfficial:"Agenda officielle",
 upcoming:"Événements à venir",pastEvents:"Événements précédents",
 eventsNote:"Les événements proviennent de la base de données. Les enregistrements de test ne sont pas annoncés.",
 rewardsIntro:"Découvrez les récompenses du club et les possibilités de la roue.",
 rewardsPending:"Récompenses non activées",availableRewards:"Récompenses publiées",
 roulette:"La roue Bellaquitas",rouletteWarning:"Ces options ne sont pas encore échangeables.",
 rouletteIntro:"Une expérience de récompenses pour les membres Bellaquitas. Les règles restent à définir.",
 rouletteDisabled:"Tourner · Bientôt",rouletteDisclaimer:"Le vrai tirage reste désactivé : aucun lot ni point déduit.",
 rouletteRulesPending:"Règles à définir",rouletteYourStatus:"Votre accès à la roue",
 rouletteHow:"Les tours pourront être débloqués selon les visites, billets ou points, une fois les règles fixées.",
 visitsLabel:"Visites",pointsLabel:"Points",ticketsLabel:"Billets",
 rouletteSampleWarning:"Les huit lots sont définis. Le tirage et les échanges réels ne sont pas encore actifs.",
 rewardsNote:"Aucun point n'est déduit et aucun échange n'est effectué depuis cette page de test.",
 profileNote:"Votre photo et vos accès sont gérés par Clerk. Le nom est enregistré sur votre nouveau compte de test.",
 emailTitle:"Adresse e-mail",emailDesc:"Ajoutez, vérifiez ou changez votre e-mail dans les paramètres sécurisés de Clerk.",manageEmail:"Gérer l'e-mail",
 passwordTitle:"Mot de passe",passwordDesc:"Modifiez le mot de passe ou configurez un mode de connexion si votre compte le permet.",managePassword:"Modifier le mot de passe",
 securityTitle:"Sécurité et sessions",securityDesc:"Consultez vos connexions, sessions et vérifications dans Clerk.",manageSecurity:"Ouvrir la sécurité",
 noEvents:"Aucun événement publié dans cette section.",noRewards:"Aucune récompense active à échanger.",eventLocation:"Lieu"}
};

function selectAdminView(view){
 const selected=["studio","points","members","moments","roulette","tickets"].includes(view)?view:"studio";
 document.querySelectorAll("[data-admin-view]").forEach(btn=>{
  const active=btn.dataset.adminView===selected;
  btn.setAttribute("aria-pressed",String(active));
  btn.classList.toggle("active",active);
 });
 document.querySelectorAll("[data-admin-section]").forEach(box=>{box.hidden=box.dataset.adminSection!==selected;});
 if(selected==="studio"){
  const iframe=$("qa-admin-studio-frame");
  if(iframe&&!iframe.getAttribute("src")&&iframe.dataset.src)iframe.src=iframe.dataset.src;
 }
 if(selected==="members"&&owner)void loadMembers();
 if(selected==="roulette"&&owner)void loadRouletteConfig();
 if(selected==="tickets"&&owner)void loadTicketConfig();
 if(selected==="moments"&&owner){void loadMediaDrafts("media-admin-list");void loadLfsStatus();}
}
document.querySelectorAll("[data-admin-view]").forEach(b=>
 b.addEventListener("click",()=>selectAdminView(b.dataset.adminView)));

const t=k=>dictionary[language]?.[k]||k;
$("media-check")?.addEventListener("click",async()=>{
 const b=$("media-check"),status=$("media-status");if(!owner||!b||!status||b.disabled)return;
 b.disabled=true;status.textContent="…";
 try{const data=await api("/v1/qa/owner/media-status");status.textContent=data.connected?t("mediaConnected")+" "+data.albumCount:mediaMessage(data);}
 catch(error){status.textContent=mediaMessage(error);}finally{b.disabled=false;}
});
function mediaMessage(error){
 const reasons={missing_token:"mediaTokenMissing",invalid_token:"mediaTokenInvalid",access_denied:"mediaTokenAccess",not_found:"mediaTokenAccess",rate_limited:"mediaRateLimited",network:"mediaNetwork",invalid_index:"mediaBadIndex",upstream:"mediaUnavailable"};
 const key=Object.hasOwn(reasons,error?.reason)?reasons[error.reason]:"mediaUnavailable";
 return t(key)+(Number.isInteger(error?.upstreamStatus)?" (GitHub HTTP "+error.upstreamStatus+")":"");
}
const mediaUrls=new Set();
window.addEventListener("pagehide",()=>{for(const url of mediaUrls)URL.revokeObjectURL(url);mediaUrls.clear();});
async function loadLfsStatus(){
 const status=$("qa-lfs-status");if(!owner||screen!=="admin"||!status)return;
 try{
  const result=await api("/v1/qa/owner/lfs-status");
  const key={billing_unverified:"lfsBudget",transport_unverified:"lfsTransport",usage_unverified:"lfsUnavailable",integration_pending:"lfsPending"}[result.reason]||"lfsUnavailable";
  status.textContent=t(key);
  for(const [id,value,cap] of [["qa-lfs-storage",result.local_reserved_storage,result.storage_cap],["qa-lfs-bandwidth",result.local_reserved_bandwidth,result.bandwidth_cap]]){
   $(id).textContent=Number.isSafeInteger(value)&&Number.isSafeInteger(cap)?(value/1073741824).toFixed(2)+" / "+(cap/1073741824).toFixed(0)+" GiB":"—";
  }
 }catch{status.textContent=t("lfsUnavailable");}
}
async function loadMediaDrafts(target){
 const root=$(target);if(!owner||!root)return;
 for(const el of root.querySelectorAll("[data-blob]")){URL.revokeObjectURL(el.dataset.blob);mediaUrls.delete(el.dataset.blob);}
 root.replaceChildren();
 try{
  const data=await api("/v1/qa/owner/media-items");
  const albums=new Map();
  for(const file of Array.isArray(data.items)?data.items:[]){
   let group=albums.get(file.album);
   if(!group){
    group=document.createElement("section");group.className="qa-media-album";const heading=document.createElement("h3");heading.textContent=file.album;group.append(heading);albums.set(file.album,group);root.append(group);
    if(target==="media-admin-list"&&screen==="admin"){
     const siblings=data.items.filter(x=>x.album===file.album&&x.status==="ready");
     for(const publish of [true,false]){
      if(publish?!siblings.some(x=>!x.published):!siblings.some(x=>x.published))continue;
      const b=document.createElement("button");b.type="button";b.className="btn btn-secondary btn-mini";b.textContent=t(publish?"mediaPublish":"mediaUnpublish");group.append(b);
      b.addEventListener("click",async()=>{
       if(!window.confirm(t(publish?"mediaPublishConfirm":"mediaUnpublishConfirm")+(publish?" ("+siblings.length+")":"")))return;b.disabled=true;
       try{const result=await api("/v1/qa/owner/media-publish",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({album:file.album,publish,confirm:true,...(publish?{ids:siblings.map(x=>x.id)}:{})})});if(!result.ok)throw Error("publish");$("media-upload-status").textContent=t("mediaPublicationDone");await loadMediaDrafts("media-admin-list");}catch{$("media-upload-status").textContent=t("mediaFailure");b.disabled=false;}
      });
     }
    }
   }
   const item=document.createElement("article");item.className="qa-owner-card";const info=document.createElement("p");info.textContent=file.mime+" · "+Math.ceil(file.bytes/1024)+" KiB · "+t(file.published?"mediaPublished":"mediaPrivate");item.append(info);group.append(item);
   if(file.status!=="ready"){const p=document.createElement("p");p.textContent=t("mediaPending");item.append(p);continue;}
   const button=document.createElement("button");button.type="button";button.className="btn btn-secondary btn-mini";button.textContent=t("mediaPreview");item.append(button);
   if(target==="media-admin-list"&&screen==="admin"){
    const remove=document.createElement("button");remove.type="button";remove.className="btn btn-secondary btn-mini";remove.textContent=t("mediaDelete");remove.style.marginInlineStart="8px";
    item.append(remove);
    remove.addEventListener("click",async()=>{
     if(remove.disabled||!window.confirm(t("mediaDeleteConfirm")))return;
     remove.disabled=true;button.disabled=true;
     const status=$("media-upload-status");
     try{
      const data=await api("/v1/qa/owner/media-delete",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:file.id,confirm:true})});
      if(!data.ok||!data.deleted)throw Error("delete");
      status.textContent=t("mediaDeleted");
      await loadMediaDrafts("media-admin-list");
     }catch(error){status.textContent=error?.reason?mediaMessage(error):t("mediaDeleteFailure");remove.disabled=false;button.disabled=false;}
    });
   }
   button.addEventListener("click",async()=>{
    button.disabled=true;
    try{const jwt=await clerk?.session?.getToken();if(!jwt)throw Error("token");
     const resp=await fetch("/v1/qa/owner/media-file?id="+encodeURIComponent(file.id),{cache:"no-store",credentials:"omit",headers:{Authorization:"Bearer "+jwt}});
     if(!resp.ok||resp.headers.get("content-type")!==file.mime)throw Error("file");
     const blob=await resp.blob();if(blob.size!==file.bytes)throw Error("size");
     const url=URL.createObjectURL(blob);mediaUrls.add(url);
     const el=document.createElement(file.mime==="video/mp4"?"video":"img");el.src=url;el.dataset.blob=url;
     if(file.mime==="video/mp4"){el.controls=true;el.playsInline=true;}else el.alt=file.album;
     el.style.cssText="max-width:100%;border-radius:12px;display:block;margin-top:12px";item.append(el);button.remove();
    }catch{button.textContent=t("mediaFailure");button.disabled=false;}
   });
  }
  if(!albums.size){const p=document.createElement("p");p.textContent=t("mediaNoDrafts");root.append(p);}
 }catch{root.textContent=t("mediaFailure");}
}
async function prepareMomentsPhoto(file){
 // Keep originals on the device. Only encode a bounded, web-ready derivative.
 if(file.size<=1048576)return file;
 if(file.size>25000000)throw Error("size");
 const image=await createImageBitmap(file,{imageOrientation:"from-image"});
 let canvas=null;
 try{
  if(!image.width||!image.height||image.width*image.height>80000000)throw Error("dimensions");
  canvas=document.createElement("canvas");
  const ctx=canvas.getContext("2d",{alpha:true});if(!ctx)throw Error("canvas");
  const longest=Math.max(image.width,image.height);
  const dimensions=[Math.min(longest,2400),Math.min(longest,2048),Math.min(longest,1600),Math.min(longest,1280)];
  for(const target of [...new Set(dimensions)]){
   const ratio=target/longest;canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));
   ctx.clearRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingQuality="high";ctx.drawImage(image,0,0,canvas.width,canvas.height);
   // WebP preserves transparency; JPEG fallback is allowed only for JPEG sources.
   for(const format of file.type==="image/jpeg"?["image/webp","image/jpeg"]:["image/webp","image/png"]){
    for(const quality of format==="image/png"?[1]:[0.88,0.78,0.68]){
     const blob=await new Promise(resolve=>canvas.toBlob(resolve,format,quality));
     if(blob&&blob.type===format&&blob.size>0&&blob.size<=1048576)return blob;
    }
   }
  }
  throw Error("cannot optimize");
 }finally{image.close();if(canvas){canvas.width=1;canvas.height=1;}}
}
$("media-upload-form")?.addEventListener("submit",async e=>{
 e.preventDefault();if(!owner||screen!=="admin")return;
 const button=$("media-upload-send"),status=$("media-upload-status"),file=$("media-upload-file").files?.[0],album=$("media-upload-album").value.trim();
 if(button.disabled||!file||!album)return;
 const limits={"image/jpeg":25000000,"image/png":25000000,"image/webp":25000000,"video/mp4":300000000};
 if(!Object.hasOwn(limits,file.type)||file.size<1){status.textContent=t("mediaLimit");return;}
 if(file.size>limits[file.type]){status.textContent=t("mediaInputTooLarge");return;}
 if(file.type==="video/mp4"&&file.size>1048576){status.textContent=t("mediaVideoPending");return;}
 button.disabled=true;status.textContent="…";
 try{
  let payload=file;
  if(file.type.startsWith("image/")&&file.size>1048576){
   status.textContent=t("mediaOptimizing");
   try{payload=await prepareMomentsPhoto(file);}catch{status.textContent=t("mediaOptimizeFailed");return;}
  }
  const data=await api("/v1/qa/owner/media-upload",{method:"POST",headers:{"Content-Type":payload.type,"X-Bellaquitas-Album":encodeURIComponent(album)},body:payload});if(!data.ok||!data.draft)throw Error("upload");
  $("media-upload-file").value="";status.textContent=t(payload===file?"mediaDone":"mediaOptimized");
 }catch(error){status.textContent=error?.reason?mediaMessage(error):t("mediaFailure");}finally{button.disabled=false;await loadMediaDrafts("media-admin-list");}
});
async function loadRouletteConfig(){
 const root=$("qa-roulette-probabilities"),status=$("qa-roulette-config-status"),total=$("qa-roulette-total");
 if(screen!=="admin"||!owner||!root||!status||!total)return;
 root.replaceChildren();total.textContent="—";status.textContent=t("rouletteLoading");
 try{
  const result=await api("/v1/qa/owner/roulette-config");
  if(!Array.isArray(result.prizes)||result.prizes.length!==8||result.total!==100)throw Error("config");
  for(const p of result.prizes){
   if(!Object.prototype.hasOwnProperty.call(dictionary.es,"rp_"+p.id)||!Number.isInteger(p.weight)||p.weight<0||p.weight>100)throw Error("prize");
   const row=document.createElement("div");row.className="qa-prob-row";
   const label=document.createElement("span");label.dataset.l10n="rp_"+p.id;label.textContent=t(label.dataset.l10n);
   const value=document.createElement("strong");value.textContent=p.weight+" %";
   row.append(label,value);root.append(row);
  }
  total.textContent=result.total+" %";status.textContent="";
 }catch{root.replaceChildren();total.textContent="—";status.textContent=t("rouletteLoadError");}
}
let ticketPreviewUrl="";
$("qa-ticket-event")?.addEventListener("click",()=>{
 const box=$("qa-ticket-checkout"),slot=$("qa-ticket-widget-slot");if(!box||box.open)return;
 if(ticketPreviewUrl){const iframe=document.createElement("iframe");iframe.src=ticketPreviewUrl;iframe.title="Shotgun";iframe.referrerPolicy="no-referrer";iframe.allow="payment";iframe.style.cssText="width:100%;height:65dvh;min-height:320px;border:0";slot.replaceChildren(iframe);}
 box.showModal();
});
$("qa-ticket-checkout")?.addEventListener("close",()=>{const slot=$("qa-ticket-widget-slot");if(slot?.querySelector("iframe"))slot.replaceChildren();});
$("qa-ticket-settings")?.addEventListener("submit",e=>{
 e.preventDefault();void lockSubmit($("qa-ticket-save"),async()=>{
  const points=$("qa-ticket-rule-input").value.trim();
  const data=await api("/v1/qa/owner/ticket-config",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({organizer_url:$("qa-ticket-org-input").value.trim(),event_url:$("qa-ticket-url-input").value.trim(),event_title:$("qa-ticket-title-input").value.trim(),points_per_ticket:points===""?null:Number(points),preview_enabled:$("qa-ticket-preview-input").checked,confirm:true})});
  if(!data.ok)throw Error("Shotgun");await loadTicketConfig();say(language==="fr"?"Brouillon enregistré.":"Configuración de pruebas guardada.","success");
 });
});
$("qa-ticket-close")?.addEventListener("click",()=> $("qa-ticket-checkout")?.close());
async function loadTicketConfig(){
 if(!owner||!["tickets","admin"].includes(screen))return;
 try{
  const data=await api("/v1/qa/owner/ticket-config");
  // Never redirect from Bellaquitas checkout or infer an authorized widget from a public event URL.
  ticketPreviewUrl=data.widget_url||"";
  $("qa-ticket-event").disabled=!ticketPreviewUrl;
  $("qa-ticket-event").hidden=false;
  $("qa-ticket-title").textContent=data.event_title||"";
  $("qa-ticket-empty").hidden=!!data.event_url;
  $("qa-ticket-status").textContent=data.preview_enabled?(language==="fr"?"Aperçu intégré configuré · ventes non vérifiées":"Vista integrada configurada · ventas sin verificar"):t("ticketConfig");
  $("qa-ticket-connection-state").dataset.l10n=data.organizer_url||data.event_url?"ticketLinksSaved":"ticketDisconnected";
  $("qa-ticket-connection-state").textContent=t($("qa-ticket-connection-state").dataset.l10n);
  $("qa-ticket-admin-org").textContent=data.organizer_url||"—";
  $("qa-ticket-admin-event").textContent=data.event_url||"—";
  $("qa-ticket-org-input").value=data.organizer_url||"";$("qa-ticket-url-input").value=data.event_url||"";$("qa-ticket-title-input").value=data.event_title||"";$("qa-ticket-rule-input").value=data.points_per_ticket??"";$("qa-ticket-preview-input").checked=data.preview_enabled===true;
 }catch{$("qa-ticket-status").textContent=t("ticketError");}
}
const say=(msg,kind="")=>{const n=$("portal-status");if(n){n.textContent=msg;n.dataset.kind=kind;}};
function translate(){
 document.documentElement.lang=language;
 for(const code of ["es","fr"]){const btn=$("lang-"+code);if(btn)btn.setAttribute("aria-pressed",String(language===code));}
 for(const el of document.querySelectorAll("[data-panel]"))el.hidden=el.dataset.panel!==screen;
 for(const el of document.querySelectorAll("[data-l10n]"))el.textContent=t(el.dataset.l10n);
 const links={"home":"/mi-cuenta/","card":"/tarjeta/","profile":"/perfil/","admin":"/administracion/","events":"/eventos/","rewards":"/premios/","tickets":"/entradas/"};
 document.querySelectorAll("[data-page-link]").forEach(link=>{
  const k=link.dataset.pageLink;link.classList.toggle("active",k===screen);
  if(k===screen)link.setAttribute("aria-current","page");else link.removeAttribute("aria-current");
  if(links[k]&&link.tagName==="A")link.href=links[k];
 });
 const pageTitle=document.querySelector("[data-page-title]");
 if(pageTitle)pageTitle.textContent=t(["admin","card","profile","events","rewards","tickets"].includes(screen)?screen:"space");
}
function imageUpdate(){
 const u=clerk?.user;
 const url=u?.imageUrl;
 for(const id of ["profile-avatar","sidebar-avatar"]){
  const img=$(id);if(!img)continue;
  if(typeof url==="string"&&/^https:\/\//i.test(url)){
   img.src=url;img.hidden=false;
  }else{img.removeAttribute("src");img.hidden=true;}
 }
 const initials=(owner?.name||"B").trim().split(/\s+/).slice(0,2).map(v=>v[0]).join("").toUpperCase();
 $("sidebar-initials").textContent=initials;
 $("sidebar-initials").hidden=!$("sidebar-avatar").hidden;
 $("profile-initials").textContent=initials;
 $("profile-initials").hidden=!$("profile-avatar").hidden;
}

/* Safe catalog renderer: textContent only, never interpolated HTML from D1. */
function showEmpty(target,text){
 if(!target)return;
 target.replaceChildren();
 const p=document.createElement("p");
 p.className="qa-section-intro";p.textContent=text;target.appendChild(p);
}

async function loadMembers(){
 const host=$("qa-member-list");
 if(!host)return;
 try{
  const response=await api("/v1/qa/owner/members");
  const roles=response.roles||{};
  let moderation=null;
  try{
   const result=await api("/v1/qa/owner/moderation-drafts");
   if(result.simulation===true&&Array.isArray(result.drafts))moderation=new Map(result.drafts.map(d=>[d.member_id,d.banned]));
  }catch{/* No moderation controls until isolated schema is ready. */}
  for(const [id,value] of [["qa-member-count",response.total],["qa-admin-count",roles.admin],
    ["qa-door-count",roles.puerta],["qa-socio-count",roles.socio]]){
   const target=$(id);if(target)target.textContent=String(Number(value)||0);
  }
  host.replaceChildren();
  const users=Array.isArray(response.users)?response.users:[];
  if(!users.length){showEmpty(host,"No hay usuarios en la base de datos.");return;}
  for(const u of users){
   const item=document.createElement("article");item.className="qa-admin-member";
   const who=document.createElement("div");who.className="qa-admin-member-who";
   const title=document.createElement("strong");title.textContent=u.name||"Socio";
   const line=document.createElement("small");
   line.textContent="Rango actual: "+(u.role||"socio")+
    " · "+String(Number(u.visits)||0)+" visitas · "+String(Number(u.points)||0)+" puntos";
   const link=document.createElement("small");link.textContent=language==="fr"?(u.clerk_linked?"Clerk : lié":"Clerk : non lié"):(u.clerk_linked?"Clerk: vinculado":"Clerk: sin vincular");
   who.append(title,line,link);
   const controls=document.createElement("div");controls.className="qa-admin-member-controls";
   if(u.own){
    const self=document.createElement("span");self.className="qa-state-tag";
    self.textContent="Tu cuenta (administrador)";controls.appendChild(self);
   }else{
    const selector=document.createElement("select");
    selector.setAttribute("aria-label","Proponer rango para "+(u.name||"socio"));
    for(const [value,label] of [["socio","Socio"],["puerta","Puerta"],["admin","Administrador"]]){
     const option=document.createElement("option");option.value=value;
     option.textContent=label;selector.appendChild(option);
    }
    selector.value=u.proposed_role||u.role;
    const save=document.createElement("button");
    save.type="button";save.className="btn btn-secondary btn-mini";
    save.textContent=u.proposed_role?"Actualizar propuesta":"Guardar propuesta";
    const status=document.createElement("small");status.className="qa-admin-proposal-status";
    status.textContent=u.proposed_role?"Propuesta guardada: "+u.proposed_role:"Rango real sin cambios";
    save.addEventListener("click",()=>{
     void lockSubmit(save,async()=>{
      const result=await api("/v1/qa/owner/role-draft",{
       method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({member_id:u.id,role:selector.value})
      });
      if(!result.simulation)throw Error("Respuesta de propuesta no válida");
      await loadMembers();
      say("Propuesta guardada. Ningún rango real se ha cambiado.","success");
     });
    });
    controls.append(selector,save,status);
    if(u.role!=="admin"){
     const ban=document.createElement("button");
     ban.type="button";ban.className="btn btn-secondary btn-mini";
     const blocked=moderation?.get(u.id)===true;
     ban.disabled=!moderation;
     ban.textContent=language==="fr"?(blocked?"Proposer le déblocage":"Proposer le blocage"):(blocked?"Proponer desbaneo":"Proponer baneo");
     const banNote=document.createElement("small");
     banNote.textContent=moderation?(blocked?"QA: bloqueo propuesto; acceso real intacto.":"QA: no cambia el acceso real."):"QA: esquema de moderación pendiente.";
     ban.addEventListener("click",()=>{
      const reason=window.prompt(language==="fr"?"Motif de la proposition (5 à 100 caractères)":"Motivo de la propuesta (5 a 100 caracteres)");
      if(!reason||reason.trim().length<5||reason.trim().length>100)return;
      void lockSubmit(ban,async()=>{
       const result=await api("/v1/qa/owner/moderation-draft",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({member_id:u.id,banned:!blocked,reason:reason.trim()})});
       if(!result.simulation)throw Error("Respuesta de moderación no válida");
       await loadMembers();
       say(language==="fr"?"Proposition enregistrée, accès réel inchangé.":"Propuesta guardada. Acceso real sin cambios.","success");
      });
     });
     controls.append(ban,banNote);
     const access=document.createElement("button");access.type="button";access.className="btn btn-secondary btn-mini";
     access.textContent=language==="fr"?(u.qa_blocked?"Rétablir accès de test":"Bloquer accès de test"):(u.qa_blocked?"Restaurar acceso de pruebas":"Bloquear acceso de pruebas");
     const accessNote=document.createElement("small");accessNote.textContent=language==="fr"?"Galerie et identité membre QA uniquement.":"Solo galería e identidad de socio en pruebas.";
     access.addEventListener("click",()=>{
      const reason=window.prompt(language==="fr"?"Motif (5 à 100 caractères)":"Motivo (5 a 100 caracteres)");
      if(!reason||reason.trim().length<5||reason.trim().length>100)return;
      if(!window.confirm(language==="fr"?"Confirmer la modification de l’accès de test ?":"¿Confirmar el cambio de acceso de pruebas?"))return;
      void lockSubmit(access,async()=>{
       const result=await api("/v1/qa/owner/member-access",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({member_id:u.id,blocked:!u.qa_blocked,reason:reason.trim(),confirm:true})});
       if(!result.ok||result.scope!=="staging_member")throw Error("Acceso no confirmado");
       await loadMembers();
      });
     });controls.append(access,accessNote);
    }
   }
   item.append(who,controls);host.appendChild(item);
  }
 }catch(e){
  showEmpty(host,e?.message||"No se pudieron cargar los socios.");
 }
}

async function loadCatalog(){
 const data=await api("/v1/qa/owner/catalog");
 const upcoming=$("qa-events-upcoming"),past=$("qa-events-past"),rewards=$("qa-rewards-list");
 const now=new Date().toISOString().slice(0,10);
 const upcomingRows=[],pastRows=[];
 for(const evt of Array.isArray(data.events)?data.events:[]){
  const date=typeof evt.date_label==="string"?evt.date_label.trim():"";
  const valid=/^\d{4}-\d{2}-\d{2}$/.test(date);
  (valid&&date<now?pastRows:upcomingRows).push(evt);
 }
 const counter=$("qa-upcoming-count");
 if(counter)counter.textContent=String(upcomingRows.length);
 function addEvent(host,evt){
  if(!host)return;
  const article=document.createElement("article");article.className="qa-event-card";
  const date=document.createElement("div");date.className="qa-event-date";
  const label=document.createElement("time");label.textContent=evt.date_label||"Fecha pendiente";
  if(/^\d{4}-\d{2}-\d{2}$/.test(evt.date_label||""))label.dateTime=evt.date_label;
  date.appendChild(label);
  const detail=document.createElement("div");detail.className="qa-event-details";
  const title=document.createElement("h3");title.textContent=evt.name||"Bellaquitas Fest";detail.appendChild(title);
  if(evt.location){const loc=document.createElement("p");loc.textContent=t("eventLocation")+": "+evt.location;detail.appendChild(loc);}
  if(evt.description){const p=document.createElement("p");p.textContent=evt.description;detail.appendChild(p);}
  article.append(date,detail);host.appendChild(article);
 }
 for(const [host,events] of [[upcoming,upcomingRows],[past,pastRows]]){
  if(host){
   host.replaceChildren();
   if(!events.length)showEmpty(host,t("noEvents"));
   else events.slice(0,20).forEach(e=>addEvent(host,e));
  }
 }
 if(rewards){
  rewards.replaceChildren();
  if(!Array.isArray(data.rewards)||!data.rewards.length)showEmpty(rewards,t("noRewards"));
  else for(const award of data.rewards.slice(0,20)){
   const card=document.createElement("article");card.className="qa-feature-tile";
   const heading=document.createElement("h3");heading.textContent=award.name||"Bellaquitas";
   const description=document.createElement("p");description.textContent=award.description||"";
   const meta=document.createElement("p");
   meta.textContent=Number.isSafeInteger(award.cost)?String(award.cost)+" puntos":"";
   card.append(heading,description,meta);rewards.appendChild(card);
  }
 }
}

function renderQR(){
 if(!owner?.member_code||!window.BellaQR?.render)return;
 for(const id of ["qr-card","qr-large"]){
  const el=$(id);if(!el)continue;
  try{window.BellaQR.render(el,owner.member_code,{label:"Bellaquitas QR"});}
  catch{el.textContent=owner.member_code;}
 }
}
function setFace(face){
 const isBack=face==="back";
 $("loyalty-front").hidden=isBack;
 $("loyalty-back").hidden=!isBack;
 for(const button of document.querySelectorAll("[data-face]")){
  const active=button.dataset.face===face;
  button.classList.toggle("active",active);
  button.setAttribute("aria-pressed",String(active));
 }
 if(isBack)renderQR();
}
function paint(p){
 owner=p;
 $("account-root").hidden=false;
 document.body.removeAttribute("data-qa-pending");
 for(const id of ["member-name","side-name","profile-name","card-name"])
  if($(id))$(id).textContent=p.name;
 $("welcome-name").textContent=p.name?.trim().split(/\s+/)[0]||"Bellaquitas";
 for(const id of ["member-code","profile-code","card-code"])
  if($(id))$(id).textContent=p.member_code||"";
 for(const key of ["points","lifetime_points","visits"]){
  for(const el of document.querySelectorAll('[data-stat="'+key+'"]'))el.textContent=String(p[key]??0);
 }
 $("profile-name-input").value=p.name;
 $("profile-code").value=p.member_code||"";
 $("points").value=String(p.points);
 $("visits").value=String(p.visits);
 imageUpdate();
 const email=$("qa-primary-email");
 if(email)email.textContent=clerk?.user?.primaryEmailAddress?.emailAddress||"—";
 renderQR();
}
async function api(endpoint,options={}){
 // Clerk puede conservar un usuario visible con un JWT local ya caducado.
 // Revalidar sólo cuando falta el token o la API responde 401.
 let jwt=await clerk?.session?.getToken();
 if(!jwt)jwt=await clerk?.session?.getToken({skipCache:true});
 if(!jwt)throw Error("Clerk no ha entregado un token activo.");
 const run=t=>fetch(endpoint,{...options,cache:"no-store",credentials:"omit",
  headers:{"Authorization":"Bearer "+t,"Accept":"application/json",...(options.headers||{})}});
 let resp=await run(jwt);
 if(resp.status===401){
  const fresh=await clerk?.session?.getToken({skipCache:true});
  if(fresh)resp=await run(fresh);
 }
 // Sólo reintentar las lecturas ante caída transitoria; nunca duplicar escrituras.
 if(resp.status===503&&(!options.method||options.method==="GET")){
  await new Promise(resolve=>setTimeout(resolve,850));
  const fresh=await clerk?.session?.getToken({skipCache:true});
  if(fresh)resp=await run(fresh);
 }
 const result=await resp.json().catch(()=>({}));
 if(!resp.ok){const error=Error((result.error||"No se pudo verificar tu cuenta")+" (HTTP "+resp.status+")");error.status=resp.status;if(typeof result.reason==="string")error.reason=result.reason;if(Number.isInteger(result.upstreamStatus))error.upstreamStatus=result.upstreamStatus;throw error;}
 return result;
}
async function refresh(){
 const x=await api("/v1/qa/owner/me");
 paint(x.profile);
 // Solo una pista visual para el menú de la portada; no contiene JWT,
 // identidad, correo, rol ni permisos. El servidor sigue verificando todo.
 try{localStorage.setItem("bellaquitas-qa-signed-ui-v1",String(Date.now()));}catch{}
}
async function lockSubmit(node,callback){
 if(saving)return;
 saving=true;if(node)node.disabled=true;
 try{await callback();}catch(e){say(e?.message||t("error"),"error");}
 finally{saving=false;if(node)node.disabled=false;}
}
$("profile-form").addEventListener("submit",e=>{
 e.preventDefault();
 const name=$("profile-name-input").value.trim().replace(/\s+/g," ");
 if(name.length<2||name.length>80){say(t("badName"),"error");return;}
 void lockSubmit($("profile-save"),async()=>{
  const x=await api("/v1/qa/owner/update-profile",{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({name,reason:"Actualización de perfil de administrador QA"})
  });
  paint(x.profile);say(t("saved"),"success");
 });
});
$("profile-photo-input").addEventListener("change",e=>{
 const file=e.target.files?.[0];
 if(!file)return;
 if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size>5*1024*1024){
  say(t("badPhoto"),"error");e.target.value="";return;
 }
 void lockSubmit($("profile-photo-button"),async()=>{
  say(t("uploading"));
  if(!clerk?.user?.setProfileImage)throw Error(t("error"));
  await clerk.user.setProfileImage({file});
  await clerk.user.reload?.();
  imageUpdate();say(t("photoDone"),"success");e.target.value="";
 });
});
$("profile-photo-button").addEventListener("click",()=>$("profile-photo-input").click());

for(const id of ["qa-manage-email","qa-manage-password","qa-manage-security"]){
 const button=$(id);
 if(button)button.addEventListener("click",()=>{
  if(clerk?.openUserProfile)clerk.openUserProfile();
  else say(t("error"),"error");
 });
}

$("clerk-settings").addEventListener("click",()=>{
 if(clerk?.openUserProfile)clerk.openUserProfile();
});
$("adjust").addEventListener("submit",e=>{
 e.preventDefault();if(!owner)return;
 const points=Number($("points").value),visits=Number($("visits").value);
 if(!Number.isSafeInteger(points)||points<0||points>100000||
    !Number.isSafeInteger(visits)||visits<0||visits>10000){say(t("badNumbers"),"error");return;}
 void lockSubmit($("save"),async()=>{
  const x=await api("/v1/qa/owner/adjust",{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({points,visits,reason:"Prueba del panel administrador Bellaquitas"})
  });
  paint(x.profile);say(t("pointSaved"),"success");
 });
});
$("reset").addEventListener("click",()=>{
 if(!owner||!confirm(t("resetting")))return;
 void lockSubmit($("reset"),async()=>{
  const x=await api("/v1/qa/owner/adjust",{
   method:"POST",headers:{"Content-Type":"application/json"},
   body:JSON.stringify({points:0,visits:0,reset:true,reason:"Restablecimiento de mi cuenta de pruebas"})
  });
  paint(x.profile);say(t("pointSaved"),"success");
 });
});
document.querySelectorAll("[data-face]").forEach(b=>b.addEventListener("click",()=>setFace(b.dataset.face)));
$("qr-show").addEventListener("click",()=>{
 const box=$("qr-expanded");box.hidden=!box.hidden;if(!box.hidden)renderQR();
});
// Panel en pestaña nueva. Nunca navegar a administración en la vista de Mi cuenta.
document.querySelectorAll('a.side-link[href^="/administracion/"]').forEach(link=>{
 link.target="_blank";link.rel="noopener noreferrer";
 link.addEventListener("click",event=>{
  if(event.defaultPrevented||event.button!==0||
     event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  event.preventDefault(); // Impide siempre el fallback en la pestaña actual.
  let opened=null;
  try{opened=window.open(link.href,"_blank");}catch{}
  if(opened){try{opened.opener=null;}catch{}}
  else {
   const notice=$("qa-open-admin-help");
   if(notice)notice.hidden=false;
  }
 });
});
for(const btn of document.querySelectorAll("[data-logout]"))btn.addEventListener("click",async()=>{
 try{await clerk?.signOut();}finally{
  try{localStorage.removeItem("bellaquitas-qa-signed-ui-v1");}catch{}
  location.replace("/espejo/");
 }
});
for(const code of ["es","fr"])$("lang-"+code).addEventListener("click",()=>{
 language=code;try{localStorage.setItem("bellaquitas-lang",code);}catch{}
 translate();
});
let demoBusy=false,demoAngle=0;
$("qa-wheel-preview")?.addEventListener("click",async()=>{
 if(!owner||demoBusy||screen!=="rewards")return;
 const wheel=document.querySelector("[data-panel=rewards] .qa-wheel"),btn=$("qa-wheel-preview");
 if(!wheel||!btn)return;
 demoBusy=true;btn.disabled=true;
 const status=$("qa-roulette-preview-result");
 if(status){status.textContent="…";delete status.dataset.l10n;}
 try{
  const result=await api("/v1/qa/owner/roulette-preview",{method:"POST"});
  const ids=["shot","twoShots","entry","drink","early","photo","second","soft"];
  const index=ids.indexOf(result.prize_id);
  if(!owner||result.simulation!==true||result.awarded!==false||result.points_debited!==0||index<0)throw Error("preview");
  const end=(360-45*index)%360;
  const target=demoAngle+(360-(demoAngle%360))%360+1080+end;
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(!reduced&&wheel.animate){
   const animation=wheel.animate([{transform:"rotate("+demoAngle+"deg)"},{transform:"rotate("+target+"deg)"}],{duration:2600,easing:"cubic-bezier(.16,.75,.18,1)",fill:"forwards"});
   try{await animation.finished;wheel.style.transform="rotate("+target+"deg)";}finally{animation.cancel();}
  }
  demoAngle=target;wheel.style.transform="rotate("+target+"deg)";
  if(status&&owner){status.dataset.l10n="rp_"+result.prize_id;status.textContent=t(status.dataset.l10n);}
 }catch{if(status){status.dataset.l10n="rouletteLoadError";status.textContent=t("rouletteLoadError");}}finally{demoBusy=false;btn.disabled=false;}
});
async function startAccount(){
 try{
  // La cuenta se dibuja como esqueleto discreto mientras la API verifica;
  // no mostrar una pantalla de espera textual en cada F5.
  clerk=window.Clerk;
  if(!clerk)throw Error("Clerk SDK");
  if(window.__internal_ClerkUICtor)await clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});
  else await clerk.load();
  if(!clerk.isSignedIn){
   try{localStorage.removeItem("bellaquitas-qa-signed-ui-v1");}catch{}
   location.replace("/acceso/");return;
  }
  try{await refresh();}catch(error){if(error.status===403&&screen==="home"){location.replace("/mi-espacio/");return;}throw error;}
  translate();upgradeMenuIcon();setFace("front");
  if(screen==="events"||screen==="rewards") {
    try{await loadCatalog();}catch{say(t("error"),"error");}
  }
  if(screen==="tickets")await loadTicketConfig();
  if(screen==="home")void loadMediaDrafts("media-home-list");
  if(screen==="admin")selectAdminView(["points","members","moments","roulette","tickets"].includes(new URLSearchParams(location.search).get("section"))?new URLSearchParams(location.search).get("section"):"studio");
  say("");
 }catch(e){
  $("account-root").hidden=true;
  say((e?.message&&/HTTP |token activo|Clerk/.test(e.message))?e.message:t("error"),"error");
  $("relogin").hidden=false;
 }
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>{void startAccount();},{once:true});
else void startAccount();
translate();
}
function qaOwnerIcon(name){
 const icons={
  home:'<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22v-8h6v8"/>',
  dashboard:'<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  card:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20"/>',
  profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  gift:'<rect x="3" y="8" width="18" height="13" rx="2"/><path d="M12 8v13M3 12h18"/><path d="M12 8H7.5a2.5 2.5 0 1 1 2.3-3.5L12 8Zm0 0h4.5a2.5 2.5 0 1 0-2.3-3.5L12 8Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  shield:'<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  edit:'<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4Z"/>'
 };
 return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(icons[name]||icons.dashboard)+'</svg>';
}

function rouletteVisual(admin=false){
 const items=[{"id":"shot","label":"Shot gratis","icon":"<path d=\"M5 4h14l-2 16H7L5 4zm2 7h10\"/>"},{"id":"twoShots","label":"2x1 en shots","icon":"<path d=\"M2 5h9l-1.5 14h-6L2 5zm11 0h9l-1.5 14h-6L13 5zM4 11h5m6 0h5\"/>"},{"id":"entry","label":"Entrada gratis","icon":"<path d=\"M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6zM12 9l1 2 2 .3-1.5 1.5.4 2.2-1.9-1-1.9 1 .4-2.2L9 11.3l2-.3z\"/>"},{"id":"drink","label":"20% de descuento en una copa","icon":"<path d=\"M3 5h18l-9 10L3 5zm9 10v6m-5 0h10M7 9h10\"/>"},{"id":"early","label":"Entrada reducida antes de las 00:00","icon":"<path d=\"M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6z\"/><circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 9v3l2 1\"/>"},{"id":"photo","label":"Foto profesional gratis","icon":"<rect x=\"2\" y=\"6\" width=\"20\" height=\"15\" rx=\"3\"/><path d=\"M7 6l2-3h6l2 3\"/><circle cx=\"12\" cy=\"13\" r=\"4\"/>"},{"id":"second","label":"40% en la segunda entrada comprada","icon":"<path d=\"M4 5h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4V5zM2 9v10h15M10 8l4 6m-4 0 4-6\"/>"},{"id":"soft","label":"Refresco gratis","icon":"<path d=\"M5 8h14l-2 13H7L5 8zm-2 0h18M12 8l3-6 4 0M8 13h8\"/>"}];
 const labels=items.map((p,i)=>{
  const a=i*Math.PI/4,x=(50+32*Math.sin(a)).toFixed(2),y=(50-32*Math.cos(a)).toFixed(2);
  return '<div class="qa-wheel-label" style="--x:'+x+'%;--y:'+y+'%"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+p.icon+'</svg><span data-l10n="rp_'+p.id+'">'+p.label+'</span></div>';
 }).join("");
 const bulbs=Array.from({length:32},(_,i)=>{
  const a=i*Math.PI/16;return '<i class="qa-wheel-bulb" style="left:'+(50+48.1*Math.sin(a)).toFixed(2)+'%;top:'+(50-48.1*Math.cos(a)).toFixed(2)+'%"></i>';
 }).join("");
 return '<div class="qa-wheel-wrap"><div class="qa-wheel-pointer" aria-hidden="true"></div><div class="qa-wheel" role="img" aria-label="Ruleta Bellaquitas: ocho premios">'+labels+'</div><div class="qa-wheel-lights" aria-hidden="true">'+bulbs+'</div>'+
 (admin?'<div class="qa-wheel-center"><span aria-hidden="true">♕</span><span data-l10n="rouletteSpin">GIRAR</span></div>':'<button id="qa-wheel-preview" class="qa-wheel-center" type="button" aria-label="Probar animación sin premio"><span aria-hidden="true">♕</span><span data-l10n="rouletteSpin">GIRAR</span></button>')+'</div>';
}
function ownerPage(nonce,path="/mi-cuenta/"){
 const html=[
 '<!doctype html><html lang="es"><head><meta charset="utf-8">',
 '<meta name="viewport" content="width=device-width, initial-scale=1,viewport-fit=cover">',
 '<meta name="robots" content="noindex,nofollow">',
 '<meta name="theme-color" content="#120607">',
 '<title>Mi cuenta · Bellaquitas Fest</title>',
 '<link rel="preconnect" href="https://fonts.googleapis.com">',
 '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
 '<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Outfit:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">',
 '<link rel="stylesheet" href="/espejo/styles.css">',
 '<style>',
 '[hidden]{display:none!important}',
 'body[data-qa-page="home"] #account-root>[data-panel]:not([data-panel="home"]),body[data-qa-page="profile"] #account-root>[data-panel]:not([data-panel="profile"]),body[data-qa-page="card"] #account-root>[data-panel]:not([data-panel="card"]),body[data-qa-page="admin"] #account-root>[data-panel]:not([data-panel="admin"]),body[data-qa-page="events"] #account-root>[data-panel]:not([data-panel="events"]),body[data-qa-page="rewards"] #account-root>[data-panel]:not([data-panel="rewards"]),body[data-qa-page="tickets"] #account-root>[data-panel]:not([data-panel="tickets"]){display:none!important}',
 'body[data-qa-pending] #account-root [data-stat],body[data-qa-pending] #account-root #member-code,body[data-qa-pending] #account-root #profile-code,body[data-qa-pending] #account-root #card-code,body[data-qa-pending] #account-root #welcome-name,body[data-qa-pending] #account-root #member-name,body[data-qa-pending] #account-root #card-name,body[data-qa-pending] #account-root .qa-profile-photo,body[data-qa-pending] .side-profile{visibility:hidden!important}',
 'body[data-qa-pending] #account-root form,body[data-qa-pending] #account-root button,body[data-qa-pending] #account-root iframe,body[data-qa-pending] .side-link[data-page-link="admin"]{visibility:hidden!important;pointer-events:none!important}',
 'body[data-qa-pending] .qa-account-shell{min-height:100dvh}',
 'body.bf-neon .app-shell{min-height:100dvh}',
 '.app-shell .side-head .brand img{width:180px;max-width:100%;max-height:65px;object-fit:contain}',
 '.app-shell .side-profile .avatar,.qa-profile-photo{overflow:hidden;border:2px solid #d4a86d;background:#342130;color:#ffdeb2;display:grid;place-items:center}',
 '.app-shell .side-profile .avatar img,.qa-profile-photo img{width:100%;height:100%;object-fit:cover}',
 '.qa-profile-photo{width:104px;height:104px;border-radius:50%;margin:0 auto 14px}',
 '.qa-profile-photo span{font-weight:900;font-size:27px}',
 '.qa-owner-header{text-align:center;padding:4px 0 20px}',
 '.qa-owner-grid{display:grid;grid-template-columns:1fr 1fr;gap:18px}',
 '.qa-owner-card{background:linear-gradient(145deg,#261923,#120e15);border:1px solid #6e4459;border-radius:16px;padding:22px;min-width:0}',
 '.qa-owner-actions{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0}',
 '.qa-member-tally{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:17px}',
 '.qa-member-tally>div{border:1px solid #684552;border-radius:13px;padding:14px;background:#1b121b}',
 '.qa-member-tally b{font:900 clamp(23px,4vw,34px) Outfit,sans-serif;color:#f4cc87;display:block}',
 '.qa-member-tally small{color:#cbb3bf}',
 '.qa-member-label{color:#d8bcc9;font-size:13px}',
 '.qa-profile-form label,.qa-admin-form label{display:block;margin:14px 0 6px;font-weight:700}',
 '.qa-profile-form input,.qa-admin-form input{max-width:440px;width:100%;border:1px solid #785160;background:#20131d;color:white;border-radius:12px;padding:12px}',
 '#portal-status{color:#f1c981;min-height:22px;margin:4px 0 14px}',
 '.qa-account-shell .side-link .ico svg{width:21px;height:21px;display:block}',
 '.qa-account-shell .mobile-appbar{display:flex!important;justify-content:space-around!important;align-items:stretch!important;min-height:76px!important;padding:7px max(8px,env(safe-area-inset-right)) calc(8px + env(safe-area-inset-bottom)) max(8px,env(safe-area-inset-left))!important;background:rgba(16,9,18,.97)!important;border-top:1px solid rgba(237,194,132,.25)!important;box-shadow:0 -12px 38px #0007!important;backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}',
 '.qa-account-shell .mobile-appbar>a,.qa-account-shell .mobile-appbar>button{min-width:0!important;flex:1 1 0!important;display:flex!important;flex-direction:column!important;align-items:center!important;justify-content:center!important;gap:4px!important;font-size:clamp(10px,2.7vw,12px)!important;line-height:1.15!important;font-weight:600!important;letter-spacing:0!important;padding:8px 2px!important;border-radius:11px!important;text-decoration:none!important;color:#c9b9c6!important}',
 '.qa-account-shell .mobile-appbar .ico{display:flex!important;align-items:center!important;justify-content:center!important;height:27px!important;font-size:0!important}',
 '.qa-account-shell .mobile-appbar .ico svg{width:23px;height:23px;display:block;stroke:currentColor;fill:none}',
 '.qa-account-shell .mobile-appbar [aria-current=page],.qa-account-shell .mobile-appbar .active{color:#f4d08c!important;background:rgba(244,208,140,.08)!important}',
 '.qa-account-shell .mobile-appbar .bf-account-menu-tab{gap:4px!important;color:#c9b9c6!important;font-weight:600!important}',
 '.qa-account-shell .mobile-appbar .bf-account-menu-tab[aria-expanded=true]{color:#f4d08c!important;background:rgba(244,208,140,.08)!important}',
 '.qa-account-shell .app-top-right{flex-wrap:wrap;align-items:center;gap:8px}',
 '.qa-admin-tabbar{display:flex;gap:10px;flex-wrap:wrap;margin:14px 0 18px}',
 '.qa-admin-members{max-width:1450px;margin:0 auto;padding:clamp(20px,3vw,42px)!important}',
 '.qa-admin-members-top h2{font:900 clamp(26px,4vw,42px) Outfit,sans-serif;color:#f5d18e;margin:14px 0 10px}.qa-admin-members-top p{color:#d5c2ce;max-width:830px}',
 '.qa-admin-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:22px 0}',
 '.qa-admin-stats>div{border:1px solid #735063;border-radius:16px;padding:20px;background:#201522}.qa-admin-stats strong{display:block;font:900 clamp(28px,4vw,40px) Outfit,sans-serif;color:#f7d193}.qa-admin-stats span{font-size:12px;color:#cdbcc9}',
 '.qa-admin-draft-warning{padding:15px 18px;border:1px solid #926742;border-radius:13px;background:#34231d;color:#f5d7aa;font-size:13px;line-height:1.6}',
 '.qa-admin-member-table{display:grid;gap:10px;margin:20px 0}.qa-admin-member{display:flex;justify-content:space-between;align-items:center;gap:18px;border:1px solid #6e4b5f;border-radius:15px;padding:18px;background:#211623}',
 '.qa-admin-member-who{display:flex;flex-direction:column;gap:6px;min-width:0}.qa-admin-member-who strong{color:#f4d8aa;font-weight:800;font-size:16px}.qa-admin-member-who small{color:#ccb6c8;font-size:12px;line-height:1.45}',
 '.qa-admin-member-controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center}.qa-admin-member-controls select{background:#352333;border:1px solid #96715c;color:#ffe3c5;border-radius:10px;padding:10px;min-height:40px;font-size:13px}.qa-admin-proposal-status{font-size:11px;color:#dac4d0}',
 '@media(max-width:840px){.qa-admin-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.qa-admin-member{align-items:stretch;flex-direction:column}.qa-admin-member-controls{justify-content:flex-start}}',
 '.qa-card-stage .qa-clean-card-back{aspect-ratio:1.586!important;width:100%;background:radial-gradient(ellipse at 82% 12%,rgba(188,106,113,.26),transparent 55%),radial-gradient(ellipse at 7% 90%,rgba(207,160,94,.21),transparent 50%),linear-gradient(125deg,#170e16,#39212b 54%,#140b11);border:1px solid rgba(244,196,125,.6);box-shadow:0 18px 50px #0008;overflow:hidden;isolation:isolate}',
 '.qa-card-stage .qa-clean-card-back .qa-clean-card-grain{position:absolute;inset:10px;border:1px solid rgba(242,203,132,.28);border-radius:10px;pointer-events:none}',
 '.qa-card-stage .qa-clean-card-logo{position:absolute;left:6%;top:8%;width:37%!important;max-width:37%!important;height:19%!important;aspect-ratio:auto!important;object-fit:contain!important;object-position:left center}',
 '.qa-card-stage .qa-clean-card-eyebrow{position:absolute;left:6%;bottom:13%;margin:0;color:#ead2a1;font-weight:800;font-size:clamp(9px,1.7vw,14px);letter-spacing:.18em}',
 '.qa-card-stage .qa-clean-card-footer{position:absolute;right:5.5%;bottom:13%;font-size:clamp(8px,1.5vw,12px);letter-spacing:.12em;color:#f4d8a2;font-weight:700}',
 '.qa-card-stage .qa-clean-card-back .loyalty-qr-overlay{position:absolute!important;left:auto!important;right:8%!important;top:20%!important;width:35%!important;aspect-ratio:1!important;z-index:2!important;background:#fff!important;border:clamp(5px,1vw,10px) solid #fff!important;border-radius:12px!important;box-shadow:0 10px 28px #0007!important;overflow:hidden!important}',
 '.qa-card-stage .qa-clean-card-back::before{display:none!important}',
 '@media(max-width:580px){.qa-card-stage .qa-clean-card-eyebrow{font-size:8px;letter-spacing:.08em}.qa-card-stage .qa-clean-card-footer{font-size:7px;letter-spacing:.05em}.qa-card-stage .qa-clean-card-logo{width:40%!important}}',
 '.qa-reward-heading{text-align:center;max-width:850px;margin:20px auto 30px}.qa-reward-heading h1{font:900 clamp(34px,5vw,62px)/1.08 Outfit,sans-serif;color:#f8d99e;margin:16px 0}.qa-reward-heading p{color:#d5bed0;font-size:16px;line-height:1.7}',
 '.qa-roulette-layout{display:grid;grid-template-columns:minmax(0,1.12fr) minmax(270px,.88fr);gap:clamp(16px,3vw,32px);align-items:start;margin:25px 0}',
 '.qa-roulette-stage{background:radial-gradient(ellipse at 50% 15%,#3d2335,#130e17 68%);border:1px solid #724d60;border-radius:24px;box-shadow:0 24px 60px #0006;display:flex;align-items:center;flex-direction:column;padding:clamp(16px,3vw,36px);position:relative;overflow:hidden}',
 '.qa-wheel{width:min(100%,440px);aspect-ratio:1;border-radius:50%;border:clamp(9px,1.2vw,14px) solid #d1a76b;box-shadow:0 0 0 5px #3b2230,0 18px 45px #0009,inset 0 0 20px #0007;position:relative;background:conic-gradient(from 0deg,#6e244d 0deg 45deg,#bc7a43 45deg 90deg,#4b244e 90deg 135deg,#aa4d65 135deg 180deg,#785236 180deg 225deg,#5d305a 225deg 270deg,#ab6554 270deg 315deg,#583644 315deg 360deg);flex-shrink:0}',
 '.qa-wheel::after{content:"";position:absolute;inset:0;border-radius:50%;background:repeating-conic-gradient(from 0deg,rgba(255,240,208,.45) 0deg .45deg,transparent .45deg 45deg);pointer-events:none}',
 '.qa-wheel-label{--radius:clamp(88px,12vw,154px);position:absolute;left:50%;top:50%;width:26%;text-align:center;color:#fff2cf;text-shadow:0 1px 4px #0009;font:800 clamp(8px,1.2vw,13px)/1.05 Outfit,sans-serif;letter-spacing:.03em;transform:translate(-50%,-50%) rotate(var(--a)) translateY(calc(-1*var(--radius)));z-index:2}',
 '.qa-wheel-center{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:3;background:radial-gradient(circle,#f5cf89,#c18a4a);width:21%;aspect-ratio:1;border-radius:50%;border:5px solid #4c243b;display:grid;place-items:center;color:#452137;font:900 clamp(17px,3vw,29px)/1 Outfit,sans-serif;box-shadow:0 7px 24px #0007}',
 '.qa-wheel-pointer{width:0;height:0;border-left:15px solid transparent;border-right:15px solid transparent;border-top:29px solid #f8dfa4;filter:drop-shadow(0 4px 5px #0009);z-index:4;margin-bottom:-8px}',
 '.qa-wheel-action{min-width:min(100%,260px);margin-top:24px!important;opacity:.63!important;cursor:not-allowed!important}',
 '.qa-wheel-disclaimer{max-width:400px;color:#cbb7c7;font-size:12px;text-align:center;line-height:1.5;margin:16px 0 0}',
 '.qa-roulette-info{border:1px solid rgba(225,174,107,.32);border-radius:24px;background:linear-gradient(145deg,#2a1925,#151016);padding:clamp(20px,3vw,30px)}',
 '.qa-roulette-info h2{font:800 clamp(23px,3vw,32px)/1.15 Outfit,sans-serif;margin:19px 0 12px;color:#f1d49b}.qa-roulette-info>p{color:#d4beca;line-height:1.6}',
 '.qa-roulette-metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:22px 0}.qa-roulette-metrics>div{background:#1a111b;border:1px solid #5f4252;border-radius:15px;padding:14px 8px;text-align:center;min-width:0}.qa-roulette-metrics strong{display:block;font:900 clamp(20px,3vw,27px) Outfit,sans-serif;color:#f2ca87}.qa-roulette-metrics span{display:block;font-size:11px;color:#c6adc0;margin-top:3px}',
 '.qa-reward-available{margin-top:30px;border-top:1px solid #76576a;padding-top:18px}.qa-reward-available h3{font-size:17px;color:#f1ca89}',
 '.qa-events-hero{position:relative;overflow:hidden;background:radial-gradient(ellipse at 90% 20%,#823e67a8,transparent 48%),linear-gradient(118deg,#25111d,#3f2038 60%,#130e17);border:1px solid #795068;border-radius:26px;min-height:280px;display:flex;align-items:center;padding:clamp(25px,5vw,64px);box-shadow:0 20px 54px #0006}',
 '.qa-events-hero>div:first-child{position:relative;z-index:2}.qa-events-hero h1{font:900 clamp(40px,6vw,72px)/1 Outfit,sans-serif;margin:18px 0;color:#ffdea6}.qa-events-hero p{max-width:630px;color:#e5d0de;font-size:16px;line-height:1.65}',
 '.qa-events-hero-monogram{position:absolute;right:3%;bottom:-8%;font:900 clamp(160px,23vw,370px)/1 Outfit,sans-serif;color:#e6b88715;letter-spacing:-.14em;pointer-events:none}',
 '.qa-events-hero-stats{display:flex;align-items:center;flex-wrap:wrap;gap:16px;margin-top:24px;color:#f0ce9f;font-size:13px;font-weight:700}.qa-events-hero-stats strong{font-size:24px}.qa-events-separator{height:18px;width:1px;background:#b98986}',
 '.qa-events-body{padding-top:28px}.qa-events-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:22px 0}.qa-events-heading h2{font:800 clamp(22px,3vw,30px) Outfit,sans-serif;margin:8px 0;color:#f8d6a4}.qa-past-header{margin-top:46px}',
 '.qa-modern-events{grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:16px;display:grid}',
 '.qa-modern-events .qa-event-card{display:flex;flex-direction:column;gap:0;border:1px solid #724b60;background:#201622;border-radius:20px;overflow:hidden;padding:0;box-shadow:0 13px 36px #0006;transition:transform .2s ease,border-color .2s ease}',
 '.qa-modern-events .qa-event-card:hover{transform:translateY(-3px);border-color:#d4a86b}',
 '.qa-modern-events .qa-event-date{min-height:145px;border:0;border-radius:0;background:radial-gradient(circle at 80% 30%,rgba(222,178,113,.24),transparent 46%),linear-gradient(120deg,#5f2d48,#321a2e);font:900 24px Outfit,sans-serif;color:#f9dea8}',
 '.qa-modern-events .qa-event-details{padding:22px}.qa-modern-events .qa-event-details h3{font-size:21px;color:#f8d6a4}.qa-modern-events .qa-event-details p{font-size:14px}',
 '.qa-modern-events .qa-section-intro{grid-column:1/-1;background:#211522;border:1px solid #674756;border-radius:18px;text-align:center;max-width:none;padding:45px 24px}',
 '@media(max-width:1000px){.qa-roulette-layout{grid-template-columns:1fr}.qa-wheel-label{--radius:clamp(91px,21vw,154px)}}',
 '@media(max-width:540px){.qa-wheel{width:min(100%,355px)}.qa-wheel-label{--radius:clamp(78px,23vw,123px);font-size:8px}.qa-events-hero{min-height:240px}.qa-events-hero-monogram{right:-10%;font-size:200px}.qa-events-hero-stats{gap:10px}}',
 '@media(prefers-reduced-motion:reduce){.qa-modern-events .qa-event-card{transition:none}.qa-modern-events .qa-event-card:hover{transform:none}}',
 'body[data-qa-page="admin"]{margin:0!important;padding:0!important;overflow-x:hidden!important}',
 'body[data-qa-page="admin"] .qa-account-shell>.sidebar,body[data-qa-page="admin"] .mobile-appbar,body[data-qa-page="admin"] .app-top,body[data-qa-page="admin"] .qa-member-label,body[data-qa-page="admin"] #qa-open-admin-help,body[data-qa-page="admin"] .qa-admin-help,body[data-qa-page="admin"] [data-panel="admin"]>.app-header{display:none!important}',
 'body[data-qa-page="admin"] .qa-account-shell{display:block!important;width:100%!important;min-width:0!important;min-height:100dvh!important}',
 'body[data-qa-page="admin"] .app-main{margin:0!important;padding:0!important;width:100%!important;max-width:none!important;min-height:100dvh!important;overflow:visible!important}',
 'body[data-qa-page="admin"] #account-root{width:100%!important;max-width:none!important;min-height:100dvh!important;padding:0!important;margin:0!important}',
 'body[data-qa-page="admin"] [data-panel="admin"]{padding:0!important;margin:0!important;width:100%!important;max-width:none!important}',
 'body[data-qa-page="admin"] .qa-admin-tabbar{display:flex!important;position:sticky;top:0;z-index:100;align-items:center;gap:10px;margin:0!important;padding:10px 16px!important;min-height:60px;background:#161019!important;border-bottom:1px solid #6a435c!important;box-shadow:0 8px 24px #0006;overflow-x:auto}',
 'body[data-qa-page="admin"] .qa-admin-tabbar::before{content:"BELLAQUITAS · ADMIN";white-space:nowrap;color:#f4d399;font:800 12px/1.2 system-ui;letter-spacing:.08em;margin-right:auto}',
 'body[data-qa-page="admin"] .qa-admin-tabbar button{font-size:13px!important;white-space:nowrap!important;min-height:38px!important}',
 'body[data-qa-page="admin"] .qa-admin-lab{width:100vw!important;max-width:none!important;margin:0!important;padding:0!important;border:0!important;border-radius:0!important;box-shadow:none!important;min-height:calc(100dvh - 60px)!important}',
 'body[data-qa-page="admin"] .qa-admin-lab iframe{display:block!important;width:100%!important;height:calc(100dvh - 60px)!important;min-height:calc(100dvh - 60px)!important;max-height:none!important;border:0!important;border-radius:0!important}',
 'body[data-qa-page="admin"] [data-admin-section="points"]{padding:clamp(16px,3vw,42px)!important;max-width:1250px!important;margin:0 auto!important}',
 'body[data-qa-page="admin"][data-qa-pending] .qa-admin-lab iframe{visibility:hidden!important}',
 '@media(max-width:720px){body[data-qa-page="admin"] .qa-admin-tabbar{padding:8px 10px!important;gap:7px!important}body[data-qa-page="admin"] .qa-admin-tabbar::before{font-size:10px;letter-spacing:0}body[data-qa-page="admin"] .qa-admin-tabbar button{padding:7px 10px!important;font-size:11px!important}}',
 '.qa-section-intro{max-width:780px;margin:10px 0 25px;color:#cfbbcb;line-height:1.65}',
 '.qa-feature-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:16px;margin:22px 0}',
 '.qa-feature-tile{background:linear-gradient(145deg,#281923,#141019);border:1px solid rgba(234,187,129,.3);border-radius:18px;padding:24px;min-height:170px}',
 '.qa-feature-tile h3{color:#f1c987;font-size:18px;margin:8px 0}',
 '.qa-feature-tile p{color:#d7c6d0;font-size:14px;line-height:1.55}',
 '.qa-feature-tile .qa-feature-icon{color:#e9c181;margin-bottom:12px}',
 '.qa-state-tag{display:inline-block;color:#f4cc86;background:rgba(221,164,94,.14);border:1px solid rgba(221,164,94,.3);padding:6px 12px;border-radius:999px;font-size:12px;font-weight:800;letter-spacing:.05em}',
 '.qa-event-list{display:grid;gap:14px;margin:18px 0}',
 '.qa-event-card{display:grid;grid-template-columns:150px minmax(0,1fr);gap:18px;align-items:start;border:1px solid #694451;background:#1b121b;border-radius:17px;overflow:hidden;padding:18px}',
 '.qa-event-date{background:#291c28;border-radius:12px;min-height:115px;display:flex;flex-direction:column;justify-content:center;align-items:center;color:#edc584;font-weight:900;padding:8px;text-align:center}',
 '.qa-event-details h3{font-size:20px;margin:2px 0 8px}.qa-event-details p{color:#d5becd;line-height:1.5;margin:4px 0}',
 '@media(max-width:590px){.qa-event-card{grid-template-columns:1fr}.qa-event-date{min-height:56px;display:block;padding:12px}}',
 '.qa-profile-security{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:16px;margin:20px 0 40px}',
 '.qa-profile-security .qa-owner-card{display:flex;flex-direction:column;justify-content:space-between;gap:12px;min-height:185px}',
 '.qa-profile-security p{color:#cfbdca;line-height:1.5;font-size:14px}',
 '.qa-profile-security .btn{align-self:flex-start;max-width:100%}',
 '.qa-profile-form{max-width:none!important}.pane.profile-form{max-width:none!important;width:100%!important}',
 '.qa-admin-tabbar button[aria-pressed=true]{color:#241407;background:#f0c987;border-color:#f0c987;font-weight:800}',
 '.qa-admin-lab{margin-top:16px;border:1px solid #795366;border-radius:14px;background:#100b13;overflow:hidden;min-height:700px}',
 '.qa-admin-lab iframe{display:block;border:0;width:100%;min-height:700px;height:78vh;max-height:900px;background:#100b13}',
 '.qa-admin-help{color:#cbb8c6;font-size:14px;line-height:1.55}',
 '.qa-admin-open-help{margin:10px auto 16px;padding:12px 14px;max-width:920px;border:1px solid #b68a5b;border-radius:12px;background:#261b24;color:#f5dfb6;font-size:13px;line-height:1.45}',
 '#portal-status[data-kind="error"]{color:#ffb7c8}',
 '.qa-card-stage{position:relative;max-width:540px;margin:auto}',
 '.qa-card-stage .loyalty-card-face{position:relative;display:block;overflow:hidden;border-radius:15px}',
 '.qa-card-stage img{display:block;width:100%;height:auto;aspect-ratio:1.586;object-fit:cover}',
 '.qa-card-stage #loyalty-back::before{content:"";position:absolute;z-index:1;left:6.25%;top:34.55%;width:28.15%;aspect-ratio:1;background:#fff;border-radius:4px}',
 '.qa-card-stage .loyalty-qr-overlay{position:absolute;z-index:2;left:7.1%;top:35.5%;width:26.4%;aspect-ratio:1;box-sizing:border-box;display:grid;place-items:center;background:#fff;border:2px solid #fff;border-radius:4px;overflow:hidden;box-shadow:none}',
 '.qa-card-stage #qr-card{display:grid;place-items:center;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:#fff}',
 '.qa-card-stage #qr-card canvas,.qa-card-stage #qr-card img{display:block;width:100%!important;height:100%!important;max-width:100%;max-height:100%;object-fit:contain;aspect-ratio:1;image-rendering:pixelated} #qr-large canvas,#qr-large img{display:block;max-width:100%;height:auto;object-fit:contain;aspect-ratio:1;image-rendering:pixelated}',
 '.qa-card-face-buttons{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:16px 0}',
 '.qa-card-face-buttons button[aria-pressed="true"]{background:#e7be73;color:#21140d}',
 '#qr-expanded{padding:16px;text-align:center}',
 '#qr-large{display:flex;justify-content:center;margin:auto;background:white;padding:12px;width:max-content;max-width:100%;border-radius:10px}',
 '.qa-panel-badge{border:1px solid #9a7651;border-radius:99px;color:#f2ce90;padding:6px 12px;font-size:12px}',
 '.qa-inline-user{display:flex;align-items:center;gap:12px}',
 '.qa-account-shell .app-top-right{flex-wrap:wrap;justify-content:flex-end}',
 '.qa-account-shell .app-top{position:relative!important;min-height:40px!important;gap:8px!important;padding-right:104px!important;align-items:center!important}',
 '.qa-account-shell .app-page{min-width:0!important;overflow-wrap:anywhere}',
 '.qa-account-shell .qa-language-corner{position:absolute!important;top:0!important;right:0!important;display:inline-flex!important;flex-wrap:nowrap!important;gap:0!important;align-items:center!important;padding:3px!important;border:1px solid rgba(238,198,148,.4)!important;border-radius:12px!important;background:rgba(28,14,25,.9)!important;z-index:5!important}',
 '.qa-account-shell .qa-lang-button{appearance:none;border:0;background:transparent;color:#cbb7c4;font-size:12px;font-weight:800;line-height:1;letter-spacing:.02em;border-radius:9px;padding:8px 9px;min-width:38px;min-height:34px;cursor:pointer}',
 '.qa-account-shell .qa-lang-button[aria-pressed=true]{background:#d6ac70;color:#221017}',
 '.qa-account-shell .qa-lang-button:focus-visible{outline:2px solid #f6d49b;outline-offset:2px}',
 '@media(max-width:600px){.qa-account-shell .app-top{padding-right:98px!important}.qa-account-shell .app-page{font-size:clamp(11px,3.2vw,14px)!important}.qa-account-shell .qa-lang-button{font-size:11px!important;min-width:34px!important;padding:8px 7px!important}}',
 '.qa-account-shell #clerk-user{min-width:35px;min-height:35px}',
 '.qa-account-shell .app-public-home{display:block}',
 '.qa-login-banner{padding:12px 18px;color:#f1c981}',
 '#portal-status:empty{display:none!important}',
 '@media(max-width:900px){.qa-owner-grid{grid-template-columns:1fr}.qa-account-shell .app-main{padding:20px 17px 100px}}',
 '@media(max-width:600px){.qa-member-tally{grid-template-columns:repeat(3,minmax(0,1fr))}.qa-member-tally>div{padding:10px 7px}.app-header{margin-bottom:20px}.qa-account-shell .app-top-right .pill{display:none}.qa-account-shell .app-top{gap:8px;align-items:center}.qa-account-shell .app-top-right{gap:6px}}',
 ".qa-roulette-stage{background:linear-gradient(90deg,#4c071d88,transparent 18%,transparent 82%,#4c071d88),radial-gradient(ellipse at 50% 50%,#3b091b,#090608 72%);border:1px solid #916341;padding:clamp(12px,2.5vw,28px);border-radius:20px}\n.qa-roulette-brand{text-align:center;color:#f6d79b;margin:8px 0 18px;display:grid;justify-items:center;gap:4px}.qa-roulette-brand>span{font-size:35px;line-height:1;color:#f7d27b}.qa-roulette-brand b{font:italic 700 clamp(25px,4vw,46px)/1.05 Georgia,serif}.qa-roulette-brand em{color:#ff9db9;text-shadow:0 0 12px #f02e6c66}.qa-roulette-brand small{border:1px solid #bd9257;border-radius:20px;padding:5px 12px;font-weight:700;color:#f8dfae}\n.qa-wheel-wrap{position:relative;width:min(100%,460px);aspect-ratio:1;isolation:isolate;container-type:inline-size;margin:8px 0 0}.qa-wheel-wrap .qa-wheel{width:100%;height:100%;box-sizing:border-box;border:clamp(8px,1.6vw,14px) solid #d9a74b;box-shadow:0 0 0 2px #fff0b5,0 0 0 5px #81521d,0 8px 24px #000c,inset 0 0 16px #0009;background:repeating-conic-gradient(from -22.5deg,#720d2c 0deg,#39091b 44.6deg,#e3ba70 44.6deg 45deg,#100d10 45deg,#20141a 89.6deg,#e3ba70 89.6deg 90deg)}.qa-wheel-wrap .qa-wheel::after{display:none}\n.qa-wheel-wrap .qa-wheel-label{left:var(--x);top:var(--y);width:25%;transform:translate(-50%,-50%);display:grid;justify-items:center;gap:3px;font:700 clamp(8px,3.05cqw,14px)/1.08 Outfit,sans-serif;color:#fff6e8;letter-spacing:0;overflow-wrap:normal}.qa-wheel-label svg{width:clamp(15px,7cqw,32px);height:clamp(15px,7cqw,32px);color:#f7d18a;filter:drop-shadow(0 1px 2px #000)}\n.qa-wheel-wrap .qa-wheel-center{width:28%;aspect-ratio:1;position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:5;border:3px solid #eac16c;background:radial-gradient(circle at 50% 20%,#971a43,#4c081d 64%,#210b15);color:#ffe4a9;box-shadow:0 0 0 3px #8d5a28,0 0 0 5px #eccd85,0 3px 16px #000c;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:800 clamp(11px,4.3cqw,25px)/1 Georgia,serif;padding:0}.qa-wheel-center>span:first-child{font-size:1.4em}.qa-wheel-center:focus-visible{outline:3px solid #fff;outline-offset:6px}.qa-wheel-center:disabled{cursor:wait}\n.qa-wheel-wrap .qa-wheel-pointer{position:absolute;top:-7px;left:50%;transform:translateX(-50%);border-left:clamp(9px,3.2cqw,16px) solid transparent;border-right:clamp(9px,3.2cqw,16px) solid transparent;border-top:clamp(20px,8cqw,36px) solid #ffe0a0;z-index:6;filter:drop-shadow(0 2px 3px #000)}.qa-wheel-lights{position:absolute;inset:0;pointer-events:none;z-index:4}.qa-wheel-bulb{position:absolute;width:1.6%;aspect-ratio:1;background:#fff2bc;border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 5px 2px #f5c058a0}\n.qa-admin-roulette{grid-template-columns:minmax(0,1.15fr) minmax(260px,1fr)}.qa-roulette-info{background:linear-gradient(135deg,#2b101c,#110c10);border-color:#916341}.qa-prob-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:11px 12px;border:1px solid #633746;border-radius:10px;background:linear-gradient(120deg,#400d25,#160e14);margin:7px 0;color:#fff7e9;font-weight:700}.qa-prob-row strong{flex-shrink:0;min-width:60px;text-align:right;color:#f6d18a;font-variant-numeric:tabular-nums}.qa-prob-total{display:flex;justify-content:space-between;border:1px solid #d9a74b;border-radius:10px;padding:12px;margin-top:14px;color:#ffe0a0;font-weight:800}.qa-admin-roulette .qa-roulette-info h2{margin-top:0}.qa-wheel-disclaimer{color:#e0ced4}@media(max-width:1000px){.qa-admin-roulette{grid-template-columns:1fr}}",
 '.qa-ticket-hero{padding:clamp(20px,5vw,55px);background:radial-gradient(ellipse at 90% 10%,#6a173d,#160d17 75%);border:1px solid #97674c;border-radius:24px;margin:20px 0;color:#fff4e4}.qa-ticket-hero h1,.qa-ticket-hero h2{font:800 clamp(32px,6vw,60px)/1.1 Outfit,sans-serif;color:#f6d19a;margin:12px 0}.qa-ticket-hero p{max-width:650px;line-height:1.6}',
 '.qa-ticket-dialog{width:min(600px,calc(100% - 28px));max-height:90dvh;overflow:auto;background:#19121f;color:#fff;border:1px solid #a98454;border-radius:22px;padding:clamp(18px,4vw,36px);box-sizing:border-box}.qa-ticket-dialog::backdrop{background:#07040bdb}.qa-ticket-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:16px 0}.qa-ticket-stats>div{padding:18px;border:1px solid #6b4c54;border-radius:16px;background:#211320}.qa-ticket-stats strong{font-size:clamp(26px,6vw,42px);color:#f1d09a}',
 '</style></head><body class="bf-neon" data-qa-page="'+(path==="/perfil/"?"profile":path==="/tarjeta/"?"card":path==="/administracion/"?"admin":path==="/eventos/"?"events":path==="/premios/"?"rewards":path==="/entradas/"?"tickets":"home")+'" data-qa-pending="1"><div id="app">',
 '<div class="app-shell qa-account-shell">',
 '<aside class="sidebar"><div class="side-head"><a class="brand" href="/espejo/" aria-label="Volver a Inicio">',
 '<img alt="Bellaquitas Fest" src="/espejo/assets/logo-navbar.png"></a></div>',
 '<div class="side-group"><div class="side-caption" data-l10n="member">Mi comunidad</div>',
 '<a class="side-link" href="/espejo/"><span class="ico">'+qaOwnerIcon('home')+'</span><span data-l10n="home">Inicio</span></a>',
 '<a class="side-link" data-page-link="home" href="/mi-cuenta/"><span class="ico">'+qaOwnerIcon('dashboard')+'</span><span data-l10n="space">Mi espacio</span></a>',
 '<a class="side-link" data-page-link="card" href="/tarjeta/"><span class="ico">'+qaOwnerIcon('card')+'</span><span data-l10n="card">Mi tarjeta</span></a>',
 '<a class="side-link" href="/premios/" data-page-link="rewards"><span class="ico">'+qaOwnerIcon('gift')+'</span><span data-l10n="rewards">Premios</span></a>',
 '<a class="side-link" href="/entradas/" data-page-link="tickets"><span class="ico">'+qaOwnerIcon('card')+'</span><span data-l10n="tickets">Entradas</span></a>',
 '<a class="side-link" href="/eventos/" data-page-link="events"><span class="ico">'+qaOwnerIcon('calendar')+'</span><span data-l10n="events">Eventos</span></a>',
 '<a class="side-link" href="/mi-cuenta/#moments"><span class="ico">'+qaOwnerIcon('calendar')+'</span><span data-l10n="moments">Bellaquitas Moments</span></a>',
 '<a class="side-link" data-page-link="profile" href="/perfil/"><span class="ico">'+qaOwnerIcon('profile')+'</span><span data-l10n="profile">Perfil</span></a>',
 '<a class="side-link" data-page-link="admin" href="/administracion/" target="_blank" rel="noopener noreferrer"><span class="ico">'+qaOwnerIcon('shield')+'</span><span data-l10n="admin">Panel administrador</span></a>',
 '</div><div class="side-bottom">',
 '<div class="side-profile"><div class="avatar"><img id="sidebar-avatar" alt="Foto de perfil" hidden><span id="sidebar-initials">BF</span></div>',
 '<span><b id="side-name">Bellaquitas Fest</b><small>Administrador</small></span></div>',
 '<button class="btn btn-secondary btn-mini" style="width:100%" data-logout type="button" data-l10n="logout">Cerrar sesión</button>',
 '</div></aside>',
 '<main class="app-main"><div class="app-top">',
 '<div class="app-page"><a class="gold" href="/mi-cuenta/">Bellaquitas Club</a> / <b data-page-title>Mi espacio</b></div>',
 '<div class="app-top-right qa-language-corner" role="group" aria-label="Idioma / Langue">',
 '<button class="qa-lang-button" id="lang-es" type="button" aria-label="Español" aria-pressed="true">ES</button>',
 '<button class="qa-lang-button" id="lang-fr" type="button" aria-label="Français" aria-pressed="false">FR</button>',
 '<span class="pill"><span class="dot"></span><span data-l10n="active">Cuenta activa</span></span>',
 '</div></div>',
 '<p class="qa-member-label">CUENTA NUEVA · ENTORNO DE PRUEBAS</p>',
 '<p role="status" id="portal-status" aria-live="polite"></p>',
 '<a id="relogin" href="/acceso/" class="btn btn-primary" hidden>Acceso con Clerk</a>',
 '<div id="qa-open-admin-help" role="status" class="qa-admin-open-help" hidden>El navegador ha bloqueado la pestaña nueva. Mantén pulsado «Panel administrador» y elige «Abrir en una pestaña nueva», o utiliza Chrome. <a href="/administracion/" target="_blank" rel="noopener noreferrer">Abrir panel</a></div>',
 '<div id="account-root">',
 '<section data-panel="home"><div class="app-header"><div class="eyebrow">BELLAQUITAS MEMBER</div>',
 '<h1><span data-l10n="welcome">Hola</span>, <span id="welcome-name">Bellaquitas</span> ✦</h1>',
 '<p>Aquí tienes todo lo que ocurre en tu comunidad.</p></div>',
 '<div class="dash-grid"><div><div class="points-banner"><div>',
 '<div class="eyebrow">TUS PUNTOS DISPONIBLES</div><div class="points-number" data-stat="points">0</div>',
 '<p>Puntos para tus recompensas de prueba.</p>',
 '<a class="btn btn-primary btn-mini" href="/tarjeta/">Ver mi tarjeta ↗</a>',
 '</div><div class="points-symbol">✦</div></div>',
 '<div class="metric-row"><div class="metric"><strong data-stat="visits">0</strong><span>Visitas</span></div>',
 '<div class="metric"><strong data-stat="lifetime_points">0</strong><span>Puntos históricos de esta cuenta</span></div></div>',
 '<div class="pane section-gap"><div class="section-title"><h2>Próximas experiencias</h2>',
 '<a class="link-tiny" href="/eventos/">Ver todas ↗</a></div><div class="empty">Próximamente</div></div></div>',
 '<div><div class="pane"><div class="section-title"><h2>Tu tarjeta</h2><span class="pill">♛ Miembro</span></div>',
 '<p class="muted small">Tu código personal de Bellaquitas Fest.</p><p><strong id="member-code"></strong></p>',
 '<a class="btn btn-secondary btn-mini" href="/tarjeta/">Ver mi tarjeta ↗</a></div>',
 '<div class="pane section-gap"><h2>Mi perfil</h2><div class="qa-inline-user">',
 '<div class="avatar"><span>♛</span></div><p id="member-name">Bellaquitas</p></div>',
 '<a class="btn btn-secondary btn-mini" href="/perfil/">Editar perfil ↗</a></div></div></div>',
 '<div id="moments" class="pane section-gap"><div class="eyebrow">BELLAQUITAS · MOMENTS</div><h2 data-l10n="moments">Bellaquitas Moments</h2><p class="muted" data-l10n="momentsEmpty">Los álbumes de los eventos aparecerán aquí cuando se publiquen.</p><a class="btn btn-primary" href="/moments/" data-l10n="mediaMemberGallery">Ver galería de socios</a><h3 data-l10n="mediaDrafts">Álbumes privados de prueba</h3><div id="media-home-list"></div></div></section>',
 '<section data-panel="card"><div class="app-header"><div class="eyebrow">MI IDENTIDAD</div>',
 '<h1>Tu tarjeta de socio</h1><p>Tu identificación digital para las actividades de Bellaquitas.</p></div>',
 '<section class="loyalty-profile"><div class="loyalty-profile-header"><div><div class="eyebrow">BELLAQUITAS FEST · MEMBER CLUB</div>',
 '<h2>La tarjeta de fidelidad</h2><p>Tu tarjeta digital original, con dos caras y QR personal.</p></div>',
 '<span class="loyalty-tier">♛ SOCIO</span></div>',
 '<div class="qa-card-face-buttons"><button class="btn btn-secondary active" data-face="front" aria-pressed="true" type="button">✦ Cara delantera</button>',
 '<button class="btn btn-secondary" data-face="back" aria-pressed="false" type="button">▦ Ver mi QR</button></div>',
 '<div class="qa-card-stage">',
 '<div class="loyalty-card-face" id="loyalty-front"><img alt="Cara delantera de Bellaquitas Fest" src="/espejo/assets/tarjeta-conejita-frente.webp"></div>',
 '<div class="loyalty-card-face qa-clean-card-back" id="loyalty-back" hidden>',
 '<div class="qa-clean-card-grain" aria-hidden="true"></div>',
 '<img class="qa-clean-card-logo" alt="Bellaquitas Fest" src="/espejo/assets/logo-navbar.png">',
 '<p class="qa-clean-card-eyebrow">MEMBER · BELLAQUITAS FEST</p>',
 '<div class="loyalty-qr-overlay"><div id="qr-card"></div></div>',
 '<div class="qa-clean-card-footer">ESCANEA TU TARJETA <span aria-hidden="true">✦</span></div>',
 '</div></div>',
 '<div class="loyalty-code-tools"><div><span class="eyebrow">TU CÓDIGO PERSONAL</span>',
 '<strong id="card-code"></strong><small>Escanea este QR al entrar.</small></div>',
 '<button id="qr-show" class="btn btn-primary btn-mini" type="button">Ampliar QR</button></div>',
 '<div id="qr-expanded" hidden><div id="qr-large"></div></div>',
 '<div class="loyalty-summary"><div><span>Puntos disponibles</span><strong data-stat="points">0</strong></div>',
 '<div><span>Visitas registradas</span><strong data-stat="visits">0</strong></div>',
 '<div><span>Puntos de esta cuenta</span><strong data-stat="lifetime_points">0</strong></div></div></section></section>',


 '<section data-panel="events">',
 '<div class="qa-events-hero"><div><span class="qa-state-tag">BELLAQUITAS FEST · LIVE</span>',
 '<h1 data-l10n="events">Eventos</h1><p data-l10n="eventsIntro">Las próximas fiestas, experiencias y noches Bellaquitas en un solo lugar.</p>',
 '<div class="qa-events-hero-stats"><span><strong id="qa-upcoming-count">0</strong> <span data-l10n="upcoming">Próximos eventos</span></span>',
 '<span class="qa-events-separator" aria-hidden="true"></span><span data-l10n="eventsOfficial">Agenda oficial</span></div></div>',
 '<div class="qa-events-hero-monogram" aria-hidden="true">BF</div></div>',
 '<div class="qa-events-body"><div class="qa-events-heading"><div><span class="qa-state-tag" data-l10n="eventCalendar">Calendario oficial</span>',
 '<h2 data-l10n="upcoming">Próximos eventos</h2></div></div>',
 '<div id="qa-events-upcoming" class="qa-event-list qa-modern-events"></div>',
 '<div class="qa-events-heading qa-past-header"><div><h2 data-l10n="pastEvents">Eventos anteriores</h2></div></div>',
 '<div id="qa-events-past" class="qa-event-list qa-modern-events"></div>',
 '<p class="qa-section-intro" data-l10n="eventsNote">Las fechas se muestran desde el calendario real; los registros de prueba quedan ocultos.</p></div></section>',

 '<section data-panel="tickets"><div class="qa-ticket-hero"><span class="qa-state-tag">BELLAQUITAS · SHOTGUN</span><h1 data-l10n="tickets">Entradas</h1><p data-l10n="ticketIntro">Compra tus entradas oficiales con Shotgun cuando se abra la venta.</p></div><div class="qa-owner-grid"><article class="qa-owner-card"><h2 data-l10n="events">Eventos</h2><p id="qa-ticket-empty" data-l10n="ticketEmpty">Todavía no hay entradas disponibles.</p><h3 id="qa-ticket-title"></h3><div class="qa-owner-actions"><button type="button" id="qa-ticket-event" disabled class="btn btn-primary" data-l10n="ticketCheckout">Comprar entradas</button><dialog id="qa-ticket-checkout" aria-labelledby="qa-ticket-checkout-title" class="qa-ticket-dialog"><h2 id="qa-ticket-checkout-title" data-l10n="ticketCheckout">Comprar entradas</h2><p data-l10n="ticketSecure">El pago se realizará mediante el módulo oficial de Shotgun dentro de Bellaquitas.</p><div id="qa-ticket-widget-slot"><p role="status" data-l10n="ticketCheckoutPending">Conexión pendiente. No se ha realizado ningún pago.</p></div><button type="button" id="qa-ticket-close" class="btn btn-secondary" data-l10n="ticketClose">Cerrar</button></dialog></div></article><article class="qa-owner-card"><h2 data-l10n="ticketMy">Mis entradas</h2><p data-l10n="ticketNote">Las entradas y los QR se consultarán en Shotgun.</p><p data-l10n="ticketNoHistory">El historial aparecerá tras verificar las compras.</p><a href="/perfil/#ticket-history" class="btn btn-secondary" data-l10n="ticketHistory">Mi historial de entradas</a></article></div></section>',
 '<section data-panel="rewards"><div class="qa-reward-heading"><span class="qa-state-tag">BELLAQUITAS · CLUB</span>',
 '<h1 data-l10n="roulette">La ruleta de Bellaquitas</h1>',
 '<p data-l10n="rouletteIntro">Gira y descubre sorpresas cuando desbloquees una tirada. Las reglas se configurarán más adelante.</p></div>',
 '<div class="qa-roulette-layout"><div class="qa-roulette-stage">',
 '<div class="qa-roulette-brand"><span>♕</span><b>Ruleta <em>Bellaquitas</em></b><small data-l10n="rouletteTag">Gana premios y descuentos</small></div>',
 rouletteVisual(),
 '<button class="btn btn-primary qa-wheel-action" disabled type="button" data-l10n="rouletteDisabled">Girar · Próximamente</button>',
 '<p class="qa-wheel-disclaimer" data-l10n="rouletteDemoNote">Solo animación de prueba: no concede premios ni consume puntos.</p>',
 '<p id="qa-roulette-preview-result" class="qa-state-tag" role="status" aria-live="polite"></p>',
 '<p class="qa-wheel-disclaimer" data-l10n="rouletteDisclaimer">El giro real todavía está desactivado; no asigna premios ni descuenta puntos.</p></div>',
 '<div class="qa-roulette-info"><span class="qa-state-tag" data-l10n="rouletteRulesPending">Reglas por definir</span>',
 '<h2 data-l10n="rouletteYourStatus">Tu acceso a la ruleta</h2>',
 '<p data-l10n="rouletteHow">Podremos desbloquear tiradas por visitas, entradas o puntos, según decidamos más adelante.</p>',
 '<div class="qa-roulette-metrics"><div><strong data-stat="visits">0</strong><span data-l10n="visitsLabel">Visitas</span></div>',
 '<div><strong data-stat="points">0</strong><span data-l10n="pointsLabel">Puntos</span></div>',
 '<div><strong>—</strong><span data-l10n="ticketsLabel">Entradas</span></div></div>',
 '<p data-l10n="rouletteSampleWarning">Los ocho premios están definidos. El giro y el canje reales todavía no están activos.</p>',
 '<div class="qa-reward-available"><h3 data-l10n="availableRewards">Premios publicados</h3>',
 '<div id="qa-rewards-list" class="qa-feature-grid"></div></div></div></div></section>',
 '<section data-panel="profile"><div class="app-header"><div class="eyebrow">CUENTA PERSONAL</div>',
 '<h1 data-l10n="profile">Mi perfil</h1><p>Gestiona los datos visibles de tu cuenta.</p></div>',
 '<div class="pane profile-form"><div class="qa-owner-header">',
 '<div class="qa-profile-photo"><img alt="Tu foto de perfil" id="profile-avatar" hidden><span id="profile-initials">BF</span></div>',
 '<h2 id="profile-name">Bellaquitas Fest</h2><p class="muted">Administrador Bellaquitas</p>',
 '<button id="profile-photo-button" type="button" class="btn btn-secondary" data-l10n="photo">Cambiar foto de perfil</button>',
 '<input id="profile-photo-input" type="file" accept="image/jpeg,image/png,image/webp" hidden>',
 '</div><form id="profile-form" class="qa-profile-form">',
 '<label for="profile-name-input" data-l10n="name">Nombre visible</label>',
 '<input id="profile-name-input" minlength="2" maxlength="80" required>',
 '<label for="profile-code">Código de socio</label><input id="profile-code" type="text" disabled>',
 '<label for="profile-role">Tipo de cuenta</label><input id="profile-role" type="text" value="Administrador" disabled>',
 '<div class="qa-owner-actions"><button class="btn btn-primary" id="profile-save" type="submit" data-l10n="save">Guardar cambios</button>',
 '<button class="btn btn-secondary" id="clerk-settings" type="button">Gestionar correo y seguridad</button></div>',
 '</form><p class="form-note" data-l10n="profileNote">Tu foto y acceso se gestionan con Clerk. Tu nombre se guarda solo en tu ficha nueva de pruebas.</p></div>',
 '<section id="ticket-history" class="qa-owner-card" aria-labelledby="qa-ticket-history-title"><h2 id="qa-ticket-history-title" data-l10n="ticketHistory">Mi historial de entradas</h2><div class="qa-ticket-stats"><div><strong id="qa-tickets-purchased">—</strong><p data-l10n="ticketPurchased">Entradas compradas</p></div><div><strong id="qa-ticket-points">—</strong><p data-l10n="ticketPurchasePoints">Puntos por compras</p></div></div><p class="qa-state-tag" data-l10n="ticketSyncPending">Sin sincronizar · conexión pendiente</p><p data-l10n="ticketNoHistory">El historial aparecerá tras verificar las compras.</p><p data-l10n="ticketRule">Puntos únicamente por compras verificadas.</p><a href="/entradas/" class="btn btn-secondary" data-l10n="ticketCheckout">Comprar entradas</a></section>',
 '<div class="qa-profile-security">',
 '<div class="qa-owner-card"><h2 data-l10n="emailTitle">Correo electrónico</h2>',
 '<p id="qa-primary-email">—</p><p data-l10n="emailDesc">Añade, verifica o cambia el correo desde los ajustes seguros de Clerk.</p>',
 '<button id="qa-manage-email" class="btn btn-secondary" type="button" data-l10n="manageEmail">Gestionar correo</button></div>',
 '<div class="qa-owner-card"><h2 data-l10n="passwordTitle">Contraseña</h2>',
 '<p data-l10n="passwordDesc">Actualiza tu contraseña o configura un método de acceso, si está permitido para tu cuenta.</p>',
 '<button id="qa-manage-password" class="btn btn-secondary" type="button" data-l10n="managePassword">Cambiar contraseña</button></div>',
 '<div class="qa-owner-card"><h2 data-l10n="securityTitle">Seguridad y sesiones</h2>',
 '<p data-l10n="securityDesc">Revisa tus métodos de acceso, dispositivos y opciones de verificación en Clerk.</p>',
 '<button id="qa-manage-security" class="btn btn-secondary" type="button" data-l10n="manageSecurity">Abrir seguridad</button></div>',
 '</div></section>',
 '<section data-panel="admin"><div class="app-header"><div class="eyebrow">BELLAQUITAS · ADMINISTRACIÓN</div>',
 '<h1 data-l10n="admin">Panel administrador</h1><p>Laboratorio visual y controles de tu cuenta de pruebas.</p></div>',
 '<div class="qa-admin-tabbar" role="group" aria-label="Herramientas de administración">',
 '<button class="btn btn-primary" type="button" data-admin-view="studio" aria-pressed="true">Laboratorio visual</button>',
 '<button class="btn btn-secondary" type="button" data-admin-view="points" aria-pressed="false">Mis puntos de prueba</button>',
 '<button class="btn btn-secondary" type="button" data-admin-view="members" aria-pressed="false">Socios y rangos</button>',
 '<button class="btn btn-secondary" type="button" data-admin-view="moments" aria-pressed="false" data-l10n="moments">Bellaquitas Moments</button>',
 '<button class="btn btn-secondary" type="button" data-admin-view="roulette" aria-pressed="false" data-l10n="rouletteAdmin">Ruleta</button>',
 '<button class="btn btn-secondary" type="button" data-admin-view="tickets" aria-pressed="false" data-l10n="tickets">Entradas</button></div>',
 '<div data-admin-section="studio"><p class="qa-admin-help">Laboratorio visual de Bellaquitas: prueba diseños, menús, tarjetas, colores e iconos. Los cambios son locales y todavía no se publican en la web pública.</p>',
 '<div class="qa-admin-lab"><iframe id="qa-admin-studio-frame" title="Laboratorio visual de administración Bellaquitas" loading="lazy" referrerpolicy="same-origin" data-src="/laboratorio/?admin_embed=1"></iframe></div>',
 '<p class="qa-admin-help">Para probar puntos y visitas de tu cuenta nueva, selecciona «Mis puntos de prueba» arriba. El resto de socios permanece protegido.</p></div>',
 '<div data-admin-section="points" hidden><div class="qa-owner-grid">',
 '<div class="qa-owner-card"><h2>Mi cuenta de pruebas</h2>',
 '<p>Rango: <strong>Administrador</strong> · <code id="card-name">Bellaquitas Fest</code></p>',
 '<div class="qa-member-tally"><div><b data-stat="points">0</b><small>Puntos</small></div>',
 '<div><b data-stat="visits">0</b><small>Visitas</small></div>',
 '<div><b data-stat="lifetime_points">0</b><small>Acumulado</small></div></div></div>',
 '<div class="qa-owner-card"><h2>Modificar mis puntos</h2>',
 '<form id="adjust" class="qa-admin-form">',
 '<label for="points">Puntos de prueba</label><input id="points" type="number" min="0" max="100000" required>',
 '<label for="visits">Visitas de prueba</label><input id="visits" type="number" min="0" max="10000" required>',
 '<div class="qa-owner-actions"><button id="save" type="submit" class="btn btn-primary">Guardar cambios</button>',
 '<button id="reset" type="button" class="btn btn-secondary">Poner a cero</button></div></form>',
 '<p class="muted small">Cambios auditados solo en tu ficha nueva.</p></div></div></div>',
 '<div data-admin-section="members" hidden class="qa-admin-members">',
 '<div class="qa-admin-members-top"><div><span class="qa-state-tag">GESTIÓN · SOCIOS</span>',
 '<h2>Socios y rangos</h2><p>Consulta los usuarios registrados y prepara cambios de rango sin afectar sus permisos actuales.</p></div></div>',
 '<div class="qa-admin-stats"><div><strong id="qa-member-count">—</strong><span>Usuarios totales</span></div>',
 '<div><strong id="qa-admin-count">—</strong><span>Administradores</span></div>',
 '<div><strong id="qa-door-count">—</strong><span>Personal de puerta</span></div>',
 '<div><strong id="qa-socio-count">—</strong><span>Socios</span></div></div>',
 '<p class="qa-admin-draft-warning">MODO PRUEBA: «Guardar propuesta» guarda el rango en una tabla aislada. No cambia el rango real ni concede permisos a nadie.</p>',
 '<div class="qa-admin-member-table" id="qa-member-list" aria-live="polite"></div>',
 '</div>',
 '<div data-admin-section="tickets" hidden class="qa-admin-members"><div class="qa-ticket-hero"><span class="qa-state-tag" data-l10n="ticketStatus">Configuración de pruebas</span><h2 data-l10n="ticketAdmin">Entradas · Shotgun</h2><p id="qa-ticket-status" role="status" data-l10n="ticketConfig">Conexión pendiente</p></div><div class="qa-owner-card"><h3>Shotgun</h3><p class="qa-state-tag" id="qa-ticket-connection-state" data-l10n="ticketDisconnected" role="status">Cuenta no conectada</p><p data-l10n="ticketConnectGuide">Abre Shotgun Smartboard y configura tu cuenta cuando esté disponible.</p><a id="qa-ticket-connect" href="https://smartboard.shotgun.live/fr/login" target="_blank" rel="noopener noreferrer" class="btn btn-primary" data-l10n="ticketConnect">Conectar con Shotgun</a><p><a href="https://support-pro.shotgun.live/hc/es/articles/33561354477970-Busca-tu-ID-de-organizador-y-tu-token-API" target="_blank" rel="noopener noreferrer" data-l10n="ticketApiHelp">Dónde encontrar el ID de organizador y el token API</a></p><p data-l10n="ticketNoSecret">No introduzcas contraseñas ni tokens en estos campos públicos.</p><p data-l10n="ticketGuide">Configura los enlaces oficiales del organizador y el evento.</p><p data-l10n="ticketOrg">Ver organizador</p><code id="qa-ticket-admin-org">—</code><p data-l10n="ticketBuy">Ver en Shotgun</p><code id="qa-ticket-admin-event">—</code><form id="qa-ticket-settings" class="qa-admin-form"><label for="qa-ticket-org-input">Shotgun · Organisateur / Organizador</label><input id="qa-ticket-org-input" type="url" maxlength="300"><label for="qa-ticket-url-input">URL événement / evento</label><input id="qa-ticket-url-input" type="url" maxlength="300"><label for="qa-ticket-title-input">Nom / Nombre</label><input id="qa-ticket-title-input" maxlength="100"><label for="qa-ticket-rule-input">Points par billet / Puntos por entrada (QA)</label><input id="qa-ticket-rule-input" type="number" min="0" max="10000" step="1"><label><input id="qa-ticket-preview-input" type="checkbox"> Aperçu intégré / Vista integrada (QA)</label><button id="qa-ticket-save" type="submit" class="btn btn-primary">Enregistrer / Guardar</button></form><p>La vista integrada puede mostrar venta real del proveedor: no realizar pagos de prueba. Los puntos no se conceden automáticamente.</p><p data-l10n="ticketApiAdmin">API pendiente de acceso</p><p data-l10n="ticketPointsAdmin">Puntos por entrada: sin configurar</p></div></div>',
 '<div data-admin-section="roulette" hidden class="qa-admin-members"><div class="qa-roulette-layout qa-admin-roulette"><div class="qa-roulette-stage"><span class="qa-state-tag" data-l10n="roulettePreview">Vista previa de la ruleta</span><div class="qa-roulette-brand"><span>♕</span><b>Ruleta <em>Bellaquitas</em></b><small data-l10n="rouletteTag">Gana premios y descuentos</small></div>',
 rouletteVisual(true),
 '</div><div class="qa-roulette-info"><h2 data-l10n="rouletteProbability">Probabilidades de premios</h2><div id="qa-roulette-probabilities"></div><div class="qa-prob-total"><span data-l10n="rouletteTotal">Total</span><strong id="qa-roulette-total">—</strong></div><p id="qa-roulette-config-status" role="status"></p><p data-l10n="rouletteConfigNote">Configuración aprobada · giro real desactivado.</p></div></div></div>',
 '<div data-admin-section="moments" hidden class="qa-admin-members"><div class="qa-owner-card"><h2 data-l10n="momentsAdmin">Gestionar fotos y vídeos</h2><p data-l10n="momentsNote">Repositorio privado en GitHub. No se publica automáticamente.</p>',
 '<div class="qa-owner-actions"><a class="btn btn-primary" href="https://github.com/trabajoia410-boop/bellaquitas-media/tree/main/fotos" target="_blank" rel="noopener noreferrer" data-l10n="momentsPhotos">Abrir fotos en GitHub</a>',
 '<a class="btn btn-secondary" href="https://github.com/trabajoia410-boop/bellaquitas-media/tree/main/videos" target="_blank" rel="noopener noreferrer" data-l10n="momentsVideos">Abrir vídeos en GitHub</a><button type="button" class="btn btn-secondary" id="media-check" data-l10n="mediaCheck">Comprobar conexión</button></div><p role="status" id="media-status"></p></div><div class="qa-owner-card"><h3 data-l10n="mediaUpload">Subir archivo de prueba</h3><p data-l10n="mediaLimit">Fotografías hasta 25 MB con optimización automática. Vídeos hasta 1 MiB por ahora; 300 MB pendientes de almacenamiento seguro.</p><form id="media-upload-form" class="qa-admin-form"><label for="media-upload-album" data-l10n="mediaAlbum">Nombre del álbum</label><input id="media-upload-album" required maxlength="80"><input id="media-upload-file" type="file" required accept="image/jpeg,image/png,image/webp,video/mp4"><button class="btn btn-primary" id="media-upload-send" type="submit" data-l10n="mediaSend">Guardar borrador</button></form><p id="media-upload-status" role="status"></p></div><div class="qa-owner-card"><h3 data-l10n="lfsTitle">Vídeos grandes · modo sin gastos</h3><p id="qa-lfs-status" role="status" data-l10n="lfsBudget">Presupuesto del proveedor pendiente de verificar</p><p><span data-l10n="lfsReserved">Reserva interna de almacenamiento</span> <strong id="qa-lfs-storage">—</strong></p><p><span data-l10n="lfsBandwidth">Reserva interna de transferencia (32 días)</span> <strong id="qa-lfs-bandwidth">—</strong></p><p data-l10n="lfsNote">Las reservas locales no representan el consumo total de GitHub.</p></div><a class="btn btn-secondary" href="/moments/" target="_blank" rel="noopener noreferrer" data-l10n="mediaMemberGallery">Ver galería de socios</a><h3 data-l10n="mediaDrafts">Álbumes privados de prueba</h3><div id="media-admin-list"></div></div></section>',
 '</div></main>',
 '<nav class="mobile-appbar" aria-label="Menú de cuenta">',
 '<a href="/espejo/" class="app-public-home"><span class="ico">'+qaOwnerIcon('home')+'</span><span data-l10n="home">Inicio</span></a>',
 '<a href="/mi-cuenta/" data-page-link="home"><span class="ico">'+qaOwnerIcon('dashboard')+'</span><span data-l10n="space">Mi espacio</span></a>',
 '<a href="/tarjeta/" data-page-link="card"><span class="ico">'+qaOwnerIcon('card')+'</span><span data-l10n="card">Mi tarjeta</span></a>',
 '<a href="/perfil/" data-page-link="profile"><span class="ico">'+qaOwnerIcon('profile')+'</span><span data-l10n="profile">Perfil</span></a>',
 '</nav></div></div>',
 '<script defer src="/espejo/assets/qr-local.js"></script>',
 '<script defer src="/espejo/account-mobile-menu.js"></script>',
 '<script defer crossorigin="anonymous" src="https://clerk.bellaquitas.fr/npm/@clerk/ui@1/dist/ui.browser.js"></script>',
 '<script defer crossorigin="anonymous" data-clerk-publishable-key="pk_live_Y2xlcmsuYmVsbGFxdWl0YXMuZnIk" src="https://clerk.bellaquitas.fr/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script>',
 '<script nonce="'+nonce+'">('+portalBrowser.toString()+')();</script></body></html>'
 ];
 return html.join("").replace("</head>",'<style id="bf-premium-styles">'+BF_PREMIUM_CSS+'</style></head>').replace("</body>",'<script nonce="'+nonce+'" id="bf-premium-script">'+BF_PREMIUM_JS+'</script></body>');
}
function memberSpaceBrowser(){
 const $=id=>document.getElementById(id),status=$("member-space-status"),content=$("member-space-content"),login=$("member-space-login");
 const fr=(()=>{try{return localStorage.getItem("bellaquitas-lang")==="fr";}catch{return false;}})();
 const l=(es,f)=>fr?f:es;
 document.documentElement.lang=fr?"fr":"es";
 for(const [id,es,f] of [["member-space-title","Mi espacio","Mon espace"],["member-space-back","Volver a Bellaquitas","Retour à Bellaquitas"],["member-space-login","Iniciar sesión","Se connecter"],["member-space-gallery","Ver álbumes de Moments","Voir les albums Moments"],["member-space-role-label","Rango","Rôle"],["member-space-signout","Cerrar sesión","Se déconnecter"],["member-space-settings","Gestionar mi cuenta","Gérer mon compte"],["member-space-events-button","Ver eventos","Voir les événements"],["member-space-events-title","Eventos Bellaquitas","Événements Bellaquitas"]])$(id).textContent=l(es,f);
 let clerk,epoch=0;
 function clear(){content.hidden=true;$("member-space-name").textContent="";$("member-space-role").textContent="";$("member-space-events").replaceChildren();$("member-space-events-panel").hidden=true;}
 async function memberRequest(path){
  const run=async fresh=>{const jwt=await clerk.session?.getToken(fresh?{skipCache:true}:undefined);if(!jwt)return null;return fetch(path,{headers:{Authorization:"Bearer "+jwt},cache:"no-store",credentials:"omit"});};
  let response=await run(false);if(!response||response.status===401)response=await run(true);return response;
 }
 async function showEvents(){
  if(content.hidden)return;const serial=epoch,root=$("member-space-events"),panel=$("member-space-events-panel"),button=$("member-space-events-button");if(button.disabled)return;
  panel.hidden=false;root.textContent=l("Cargando eventos…","Chargement des événements…");button.disabled=true;
  try{const response=await memberRequest("/v1/qa/member/events");if(serial!==epoch)return;if(!response||response.status===401||response.status===403){void refreshMember();return;}if(!response.ok)throw Error("events");
   const data=await response.json();if(serial!==epoch)return;root.replaceChildren();
   if(!Array.isArray(data.events)||!data.events.length){root.textContent=l("Todavía no hay eventos disponibles.","Aucun événement disponible pour le moment.");return;}
   for(const e of data.events){const card=document.createElement("article"),h=document.createElement("h3"),date=document.createElement("p"),loc=document.createElement("p"),desc=document.createElement("p");h.textContent=e.name;date.textContent=[e.date_label,e.start_time].filter(Boolean).join(" · ");loc.textContent=e.location;desc.textContent=e.description;card.append(h,date,loc,desc);root.append(card);}
  }catch{if(serial===epoch)root.textContent=l("Calendario no disponible. Inténtalo de nuevo.","Calendrier indisponible. Réessayez.");}finally{button.disabled=false;}
 }
 async function refreshMember(){
  const serial=++epoch;clear();login.hidden=true;status.textContent=l("Verificando tu cuenta…","Vérification de votre compte…");
  try{
   if(!clerk.isSignedIn){status.textContent=l("Inicia sesión para continuar.","Connectez-vous pour continuer.");login.hidden=false;return;}
   const response=await memberRequest("/v1/qa/member/me");
   if(serial!==epoch)return;
   if(!response||response.status===401){status.textContent=l("Sesión caducada. Vuelve a iniciar sesión.","Session expirée. Reconnectez-vous.");login.hidden=false;return;}
   if(response.status===403){status.textContent=l("Tu cuenta no tiene acceso de socio verificado. Contacta con Bellaquitas.","Votre compte ne dispose pas d’un accès membre vérifié. Contactez Bellaquitas.");return;}
   if(!response.ok)throw Error("member");
   const data=await response.json();if(serial!==epoch)return;
   if(data.authenticated!==true||data.adminSessionAuthorized!==false||!["admin","socio","puerta"].includes(data.profile?.role))throw Error("member");
   $("member-space-name").textContent=data.profile.name||"";
   $("member-space-role").textContent=({admin:l("Administrador","Administrateur"),socio:l("Socio","Membre"),puerta:l("Puerta","Accueil")})[data.profile.role];
   content.hidden=false;status.textContent="";
  }catch{if(serial===epoch){clear();status.textContent=l("No se pudo verificar tu cuenta. Recarga la página.","Impossible de vérifier votre compte. Actualisez la page.");}}
 }
 async function start(){
  try{clerk=window.Clerk;if(!clerk)throw Error("Clerk");if(window.__internal_ClerkUICtor)await clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});else await clerk.load();
   $("member-space-signout").addEventListener("click",async()=>{++epoch;clear();try{localStorage.removeItem("bellaquitas-qa-signed-ui-v1");}catch{}try{await clerk.signOut();location.replace("/acceso/");}catch{void refreshMember();}});
   $("member-space-events-button").addEventListener("click",()=>{void showEvents();});
   $("member-space-settings").addEventListener("click",()=>{if(content.hidden)return;try{if(!clerk.openUserProfile)throw Error("profile");clerk.openUserProfile();}catch{status.textContent=l("Gestión de cuenta no disponible.","Gestion du compte indisponible.");}});
   window.addEventListener("pageshow",e=>{if(e.persisted)void refreshMember();});document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void refreshMember();});
   await refreshMember();
  }catch{status.textContent=l("No se pudo iniciar la sesión de Clerk.","Impossible de démarrer la session Clerk.");}
 }
 void start();
}
function memberSpacePage(nonce){
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Mi espacio · Bellaquitas</title><style>body{margin:0;background:#130b15;color:#f8eadd;font:16px/1.5 system-ui,sans-serif}main{max-width:760px;margin:auto;padding:32px 20px}h1{font-size:clamp(2rem,7vw,3.5rem);color:#e8c68e}a{color:#e8c68e}article{background:#251727;border:1px solid #694c48;border-radius:20px;padding:24px;margin:20px 0}button,.member-action{display:inline-block;background:#e8c68e;color:#19121f;padding:12px 18px;border:0;border-radius:12px;font:inherit;font-weight:700;text-decoration:none;margin:8px 8px 0 0}[hidden]{display:none!important}</style><script defer crossorigin="anonymous" src="https://clerk.bellaquitas.fr/npm/@clerk/ui@1/dist/ui.browser.js"></script><script defer crossorigin="anonymous" data-clerk-publishable-key="pk_live_Y2xlcmsuYmVsbGFxdWl0YXMuZnIk" src="https://clerk.bellaquitas.fr/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script></head><body><main><a id="member-space-back" href="/espejo/">Volver a Bellaquitas</a><h1 id="member-space-title">Mi espacio</h1><p id="member-space-status" role="status">…</p><a id="member-space-login" hidden href="/acceso/">Iniciar sesión</a><section id="member-space-content" hidden><article><h2 id="member-space-name"></h2><p><span id="member-space-role-label">Rango</span>: <strong id="member-space-role"></strong></p><a class="member-action" id="member-space-gallery" href="/moments/">Ver álbumes de Moments</a><button id="member-space-settings" type="button">Gestionar mi cuenta</button><button id="member-space-events-button" type="button">Ver eventos</button><button id="member-space-signout" type="button">Cerrar sesión</button></article><section id="member-space-events-panel" hidden><h2 id="member-space-events-title">Eventos Bellaquitas</h2><div id="member-space-events" aria-live="polite"></div></section></section></main><script nonce="'+nonce+'">document.addEventListener("DOMContentLoaded",'+memberSpaceBrowser.toString()+');</script></body></html>';
}
function momentsMemberBrowser(){
 const root=document.getElementById("moments-member-grid"),status=document.getElementById("moments-member-status");
 const fr=(()=>{try{return localStorage.getItem("bellaquitas-lang")==="fr";}catch{return false;}})();
 const login=document.getElementById("moments-member-login");
 const l=(es,f)=>fr?f:es;
 document.documentElement.lang=fr?"fr":"es";
 document.getElementById("moments-member-back").textContent=l("Volver a Bellaquitas","Retour à Bellaquitas");
 document.getElementById("moments-member-intro").textContent=l("Álbumes publicados para socios verificados.","Albums publiés pour les membres vérifiés.");
 login.textContent=l("Iniciar sesión","Se connecter");
 const urls=new Set();window.addEventListener("pagehide",()=>{for(const u of urls)URL.revokeObjectURL(u);urls.clear();});
 async function start(){
  try{
   const clerk=window.Clerk;if(!clerk)throw Error("clerk");
   if(window.__internal_ClerkUICtor)await clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}});else await clerk.load();
   if(!clerk.isSignedIn){status.textContent=l("Inicia sesión para ver los álbumes.","Connectez-vous pour voir les albums.");login.hidden=false;return;}
   async function load(path){const jwt=await clerk.session?.getToken();if(!jwt)throw Error("token");return fetch(path,{headers:{Authorization:"Bearer "+jwt},credentials:"omit",cache:"no-store"});}
   const res=await load("/v1/qa/member/media-items");
   if(res.status===403){status.textContent=l("Tu cuenta no tiene acceso de socio verificado.","Votre compte ne dispose pas d’un accès membre vérifié.");return;}
   if(res.status===401){status.textContent=l("Tu sesión ha caducado. Vuelve a iniciar sesión.","Votre session a expiré. Reconnectez-vous.");login.hidden=false;return;}
   if(!res.ok)throw Error("gallery");
   const data=await res.json(),groups=new Map();
   status.textContent=data.items?.length?"":l("Todavía no hay álbumes publicados.","Aucun album publié pour le moment.");
   for(const file of data.items||[]){
    let group=groups.get(file.album);if(!group){group=document.createElement("section");const h=document.createElement("h2");h.textContent=file.album;group.append(h);root.append(group);groups.set(file.album,group);}
    const item=document.createElement("article"),button=document.createElement("button");button.type="button";button.textContent=file.mime==="video/mp4"?l("Reproducir vídeo","Lire la vidéo"):l("Ver fotografía","Voir la photo");item.append(button);group.append(item);
    button.addEventListener("click",async()=>{button.disabled=true;try{
     const response=await load("/v1/qa/member/media-file?id="+encodeURIComponent(file.id));if(!response.ok||response.headers.get("content-type")!==file.mime)throw Error("media");
     const blob=await response.blob();if(blob.size!==file.bytes)throw Error("size");
     const src=URL.createObjectURL(blob);urls.add(src);const media=document.createElement(file.mime==="video/mp4"?"video":"img");media.src=src;if(file.mime==="video/mp4"){media.controls=true;media.playsInline=true;}else media.alt=file.album;item.replaceChildren(media);
    }catch{button.disabled=false;button.textContent=l("Archivo no disponible. Reintentar","Fichier indisponible. Réessayer");}});
   }
  }catch{status.textContent=l("No se pudo cargar la galería. Inténtalo de nuevo.","Impossible de charger la galerie. Réessayez.");}
 }
 void start();
}
function momentsMemberPage(nonce){
 return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Bellaquitas Moments</title><style>body{margin:0;background:#130b15;color:#f8eadd;font:16px/1.5 system-ui,sans-serif}main{max-width:1000px;margin:auto;padding:28px 20px}h1{font-size:clamp(2rem,7vw,4rem);color:#e8c68e}a{color:#e8c68e}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:16px;margin:28px 0}section h2{grid-column:1/-1}article{background:#251727;border:1px solid #694c48;border-radius:20px;padding:14px}img,video{width:100%;border-radius:12px;display:block}button{background:#e8c68e;color:#19121f;padding:12px 18px;font:inherit;border:0;border-radius:12px;font-weight:700}</style><script defer crossorigin="anonymous" src="https://clerk.bellaquitas.fr/npm/@clerk/ui@1/dist/ui.browser.js"></script><script defer crossorigin="anonymous" data-clerk-publishable-key="pk_live_Y2xlcmsuYmVsbGFxdWl0YXMuZnIk" src="https://clerk.bellaquitas.fr/npm/@clerk/clerk-js@6/dist/clerk.browser.js"></script></head><body><main><a id="moments-member-back" href="/espejo/">Volver a Bellaquitas</a><h1>Bellaquitas Moments</h1><p id="moments-member-intro">Álbumes publicados para socios verificados.</p><p id="moments-member-status" role="status">…</p><a id="moments-member-login" hidden href="/acceso/">Acceso / Connexion</a><div id="moments-member-grid"></div></main><script nonce="'+nonce+'">document.addEventListener("DOMContentLoaded",'+momentsMemberBrowser.toString()+');</script></body></html>';
}

export async function qaOwnerPortalRoute(request,env,verify=verifyClerkJwt){
 const url=new URL(request.url);
 if(url.origin!==QA_OWNER_ORIGIN)return null; // No interceptar el panel antiguo ni produccion.
 const path=url.pathname;
 if(path==="/mi-espacio/"||path==="/moments/"||["/v1/qa/member/media-items","/v1/qa/member/media-file","/v1/qa/member/me","/v1/qa/member/events"].includes(path)){
  if(!ownerReady(request,env))return ownerReply({error:"No disponible"},404);
  if(path==="/moments/"||path==="/mi-espacio/"){
   if(!["GET","HEAD"].includes(request.method))return ownerReply({error:"Método no permitido"},405);
   const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
   const csp=["default-src 'none'","script-src 'self' 'nonce-"+nonce+"' https://clerk.bellaquitas.fr","style-src 'self' 'unsafe-inline' https://clerk.bellaquitas.fr","connect-src 'self' https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr","frame-src https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr","img-src 'self' data: blob: https:","media-src 'self' blob:","font-src 'self' data: https:","base-uri 'none'","frame-ancestors 'none'","form-action 'none'"].join("; ");
   return new Response(request.method==="HEAD"?null:path==="/mi-espacio/"?memberSpacePage(nonce):momentsMemberPage(nonce),{headers:{...QA_OWNER_HEADERS,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":csp}});
  }
  if(request.method!=="GET")return ownerReply({error:"Método no permitido"},405);
  let member;
  try{
   const signed=await verify(request,{...env,CLERK_ISSUER:"https://clerk.bellaquitas.fr",CLERK_ALLOWED_ORIGIN:QA_OWNER_ORIGIN});
   if(!signed)return ownerReply({error:"Sesión requerida"},401);
   if(signed.subject===env.CLERK_OWNER_USER_ID){
    member=await env.DB.prepare("SELECT p.id,p.role,p.name FROM auth_clerk_owner_admins b JOIN profiles p ON p.id=b.profile_id WHERE b.clerk_user_id=? AND b.evidence_type='clerk_recent_verified_session' AND p.role='admin' LIMIT 1").bind(signed.subject).first();
   }else{
    member=await env.DB.prepare("SELECT p.id,p.role,p.name FROM auth_clerk_links l JOIN profiles p ON p.id=l.profile_id JOIN auth_identity_links proof ON proof.profile_id=l.profile_id AND proof.provider=l.evidence_provider AND proof.provider_subject=l.evidence_subject WHERE l.clerk_user_id=? AND l.link_method='migration_confirmed' AND l.verified_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM qa_member_access a WHERE a.profile_id=p.id AND a.blocked=1) LIMIT 1").bind(signed.subject).first();
   }
  }catch{return ownerReply({error:"Vinculación no disponible"},503);}
  if(!member||!["admin","socio","puerta"].includes(member.role))return ownerReply({error:"Acceso de socio no disponible"},403);
  if(path==="/v1/qa/member/me")return ownerReply({authenticated:true,profile:{name:String(member.name||"").slice(0,80),role:member.role},adminSessionAuthorized:false});
  if(path==="/v1/qa/member/events"){
   try{
    const result=await env.DB.prepare("SELECT name,date_label,location,description,start_time FROM events WHERE active=1 AND lower(trim(name))<>'prueba' ORDER BY date_label DESC LIMIT 30").all();
    return ownerReply({events:(result.results||[]).map(e=>({name:String(e.name||"").slice(0,120),date_label:String(e.date_label||"").slice(0,60),location:String(e.location||"").slice(0,140),description:String(e.description||"").slice(0,450),start_time:typeof e.start_time==="string"?e.start_time.slice(0,10):""}))});
   }catch{return ownerReply({error:"Calendario no disponible"},503);}
  }
  return qaMediaPublishedRoute(request,env,member);
 }
 if(path==="/premium/"){
  // Compatibilidad con enlaces antiguos: Premium ya no existe en la cuenta.
  return new Response(null,{status:302,headers:{"Location":"/mi-cuenta/","Cache-Control":"no-store"}});
 }
 const pages=["/mi-cuenta/","/administracion/","/tarjeta/","/perfil/","/eventos/","/premios/","/entradas/"];
 // Diagnostic non-sensitive of backend dependencies (never JWTs, IDs or balances).
 if(path==="/__qa/auth-health"){
  if(request.method!=="GET")return ownerReply({error:"Método no permitido"},405);
  if(!ownerReady(request,env))return ownerReply({error:"No disponible"},404);
  let dbOK=false,jwksOK=false,source="none";
  try{dbOK=(await env.DB.prepare("SELECT 1 AS ok").first())?.ok===1;}catch{}
  // Preferir la clave pública fijada; evita subrequests repetidas y falsas
  // alarmas cuando el Worker no logra alcanzar el JWKS externo.
  try{
   const pin=JSON.parse(env.CLERK_JWKS_JSON||"null");
   jwksOK=pin?.issuer==="https://clerk.bellaquitas.fr"&&
    Array.isArray(pin.keys)&&pin.keys.some(k=>k.kty==="RSA"&&
    k.alg==="RS256"&&k.use==="sig"&&typeof k.n==="string"&&typeof k.e==="string");
   if(jwksOK)source="pinned";
  }catch{}
  if(!jwksOK){
   try{
    const result=await fetch("https://clerk.bellaquitas.fr/.well-known/jwks.json",{
     headers:{"Accept":"application/json"},signal:AbortSignal.timeout(4500),redirect:"error"
    });
    if(result.ok){
     const len=Number(result.headers.get("Content-Length")||0);
     if(len<=65536){
      const data=await result.json();
      jwksOK=Array.isArray(data?.keys)&&data.keys.some(k=>k.kty==="RSA"&&k.alg==="RS256");
      if(jwksOK)source="remote";
     }
    }
   }catch{}
  }
  return ownerReply({ok:dbOK&&jwksOK,database:dbOK?"ok":"unavailable",clerkKeys:jwksOK?"ok":"unavailable",source},dbOK&&jwksOK?200:503);
 }
 const apis=["/v1/qa/owner/me","/v1/qa/owner/catalog","/v1/qa/owner/members","/v1/qa/owner/role-draft","/v1/qa/owner/adjust","/v1/qa/owner/update-profile","/v1/qa/owner/moderation-drafts","/v1/qa/owner/moderation-draft","/v1/qa/owner/media-status","/v1/qa/owner/roulette-config","/v1/qa/owner/roulette-preview","/v1/qa/owner/ticket-config","/v1/qa/owner/media-items","/v1/qa/owner/media-file","/v1/qa/owner/media-upload","/v1/qa/owner/media-delete","/v1/qa/owner/media-publish","/v1/qa/owner/lfs-status","/v1/qa/owner/member-access"];
 if(!pages.includes(path)&&!apis.includes(path))return null;
 if(!ownerReady(request,env))return ownerReply({error:"No disponible"},404);
 if(pages.includes(path)){
  if(!["GET","HEAD"].includes(request.method))return ownerReply({error:"Método no permitido"},405);
  const nonce=btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
  const csp=[
   "default-src 'none'","script-src 'self' 'nonce-"+nonce+"' https://clerk.bellaquitas.fr",
   "style-src 'self' 'unsafe-inline' https://clerk.bellaquitas.fr https://fonts.googleapis.com",
   "connect-src 'self' https://clerk.bellaquitas.fr https://accounts.bellaquitas.fr",
   "frame-src 'self' https://accounts.bellaquitas.fr https://clerk.bellaquitas.fr"+(path==="/entradas/"?" https://shotgun.live":""),
   "img-src 'self' data: blob: https:","media-src 'self' blob:","font-src 'self' data: https: https://fonts.gstatic.com",
   "form-action 'self' https://accounts.bellaquitas.fr",
   "base-uri 'none'","object-src 'none'","frame-ancestors 'none'"
  ].join("; ");
  return new Response(request.method==="HEAD"?null:ownerPage(nonce,path),{
   status:200,headers:{...QA_OWNER_HEADERS,"Content-Type":"text/html; charset=utf-8",
    "Content-Security-Policy":csp}
  });
 }
 if(["/v1/qa/owner/me","/v1/qa/owner/catalog","/v1/qa/owner/members","/v1/qa/owner/moderation-drafts","/v1/qa/owner/media-status","/v1/qa/owner/roulette-config"].includes(path)&&request.method!=="GET")return ownerReply({error:"Método no permitido"},405);
 if(["/v1/qa/owner/adjust","/v1/qa/owner/update-profile","/v1/qa/owner/role-draft","/v1/qa/owner/moderation-draft","/v1/qa/owner/member-access"].includes(path)&&request.method!=="POST")return ownerReply({error:"Método no permitido"},405);
 if(["/v1/qa/owner/adjust","/v1/qa/owner/update-profile","/v1/qa/owner/role-draft","/v1/qa/owner/moderation-draft","/v1/qa/owner/member-access"].includes(path)&&(request.headers.get("Origin")!==QA_OWNER_ORIGIN||
    (request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin")))
  return ownerReply({error:"Origen no autorizado"},403);
 let owner;
 try{owner=await readOwner(request,env,verify);}
 catch{return ownerReply({error:"Identidad no disponible"},503);}
 if(!owner)return ownerReply({error:"Sesión Clerk no autorizada"},403);
 if(path==="/v1/qa/owner/media-status")return mediaConnection(env);
 if(path==="/v1/qa/owner/lfs-status"){if(request.method!=="GET")return ownerReply({error:"Método no permitido"},405);return ownerReply(await lfsStatus(env));}
 if(["/v1/qa/owner/media-items","/v1/qa/owner/media-file","/v1/qa/owner/media-upload","/v1/qa/owner/media-delete","/v1/qa/owner/media-publish"].includes(path))return qaMediaRoute(request,env,owner);
 if(path==="/v1/qa/owner/roulette-config")return ownerReply(rouletteConfig());
 if(path==="/v1/qa/owner/roulette-preview"){
  if(request.method!=="POST")return ownerReply({error:"Método no permitido"},405);
  if(request.headers.get("Origin")!==QA_OWNER_ORIGIN||(request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin"))return ownerReply({error:"Origen no autorizado"},403);
  if(request.body!==null)return ownerReply({error:"La simulación no acepta datos"},400);
  return ownerReply(qaRoulettePreview());
 }
 if(path==="/v1/qa/owner/ticket-config"){
  if(request.method==="GET"){try{return ownerReply(await readTicketSettings(env,owner.id));}catch{return ownerReply({error:"Configuración no disponible"},503);}}
  if(request.method!=="POST")return ownerReply({error:"Método no permitido"},405);
  if(request.headers.get("Origin")!==QA_OWNER_ORIGIN)return ownerReply({error:"Origen inválido"},403);
  if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))return ownerReply({error:"Se requiere JSON"},415);
  try{const bytes=await qaMediaRead(request.body,2048);const input=ticketSettings(JSON.parse(new TextDecoder().decode(bytes)));if(!input)return ownerReply({error:"Configuración inválida"},400);
   await env.DB.prepare("INSERT INTO qa_ticket_settings(owner_id,organizer_url,event_url,event_title,points_per_ticket,preview_enabled) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET organizer_url=excluded.organizer_url,event_url=excluded.event_url,event_title=excluded.event_title,points_per_ticket=excluded.points_per_ticket,preview_enabled=excluded.preview_enabled,updated_at=datetime('now')").bind(owner.id,input.organizer_url,input.event_url,input.event_title,input.points_per_ticket,input.preview_enabled?1:0).run();
   return ownerReply({ok:true,simulation:true});
  }catch{return ownerReply({error:"Configuración no guardada"},400);}
 }
 if(path==="/v1/qa/owner/me")
  return ownerReply({authenticated:true,profile:{name:owner.name,role:owner.role,
   member_code:owner.member_code,points:owner.points,
   lifetime_points:owner.lifetime_points,visits:owner.visits}});

 if(path==="/v1/qa/owner/members"){
  // Sólo el propietario verificado puede consultar esta vista administrativa.
  // El modo QA no cambia roles de usuarios existentes.
  try{
   const [totals,listed]=await Promise.all([
    env.DB.prepare("SELECT role, COUNT(*) AS n FROM profiles GROUP BY role").all(),
    env.DB.prepare(
     "SELECT p.id,p.name,p.role,p.points,p.visits,d.proposed_role,COALESCE(a.blocked,0) AS qa_blocked,CASE WHEN EXISTS(SELECT 1 FROM auth_clerk_links l JOIN auth_identity_links proof ON proof.profile_id=l.profile_id AND proof.provider=l.evidence_provider AND proof.provider_subject=l.evidence_subject WHERE l.profile_id=p.id AND l.link_method='migration_confirmed' AND l.verified_at IS NOT NULL) OR EXISTS(SELECT 1 FROM auth_clerk_owner_admins b WHERE b.profile_id=p.id AND b.evidence_type='clerk_recent_verified_session' AND p.role='admin') THEN 1 ELSE 0 END AS clerk_linked "+
     "FROM profiles p LEFT JOIN qa_role_drafts d ON d.profile_id=p.id LEFT JOIN qa_member_access a ON a.profile_id=p.id "+
     "ORDER BY p.created_at DESC LIMIT 100"
    ).all()
   ]);
   const roles={admin:0,socio:0,puerta:0};
   for(const r of totals.results||[]){if(Object.hasOwn(roles,r.role))roles[r.role]=Number(r.n)||0;}
   const users=(listed.results||[]).map(p=>({
    id:String(p.id||""),name:String(p.name||"").slice(0,80),
    role:p.role,points:Number(p.points)||0,visits:Number(p.visits)||0,
    proposed_role:p.proposed_role||null,own:p.id===owner.id,qa_blocked:Number(p.qa_blocked)===1,clerk_linked:Number(p.clerk_linked)===1
   }));
   return ownerReply({total:roles.admin+roles.socio+roles.puerta,roles,users});
  }catch{return ownerReply({error:"No se pudo consultar la lista de socios"},503);}
 }
 if(path==="/v1/qa/owner/moderation-drafts"){
  try{
   const data=await env.DB.prepare("SELECT profile_id,proposed_banned FROM qa_moderation_drafts WHERE requested_by=? ORDER BY updated_at DESC LIMIT 100").bind(owner.id).all();
   return ownerReply({simulation:true,drafts:(data.results||[]).map(d=>({member_id:String(d.profile_id),banned:Number(d.proposed_banned)===1}))});
  }catch{return ownerReply({error:"Moderación QA no disponible"},503);}
 }
 if(path==="/v1/qa/owner/catalog"){
  // Catálogo de sólo lectura, después de comprobar JWT de Clerk y vínculo
  // del propietario. No se exponen fichas, identidades ni reservas de socios.
  try{
   const [eventsResult,rewardsResult]=await Promise.all([
    env.DB.prepare("SELECT name,date_label,location,description,start_time "+
     "FROM events WHERE active=1 AND lower(trim(name))<>'prueba' "+
     "ORDER BY date_label DESC LIMIT 30").all(),
    env.DB.prepare("SELECT name,cost,description "+
     "FROM rewards WHERE active=1 ORDER BY cost ASC LIMIT 25").all()
   ]);
   const events=(eventsResult?.results||[]).map(e=>({
    name:String(e.name||"").slice(0,120),
    date_label:String(e.date_label||"").slice(0,60),
    location:String(e.location||"").slice(0,140),
    description:String(e.description||"").slice(0,450),
    start_time:typeof e.start_time==="string"?e.start_time.slice(0,10):""
   }));
   const rewards=(rewardsResult?.results||[]).map(e=>({
    name:String(e.name||"").slice(0,140),
    description:String(e.description||"").slice(0,450),
    cost:Number.isSafeInteger(e.cost)?e.cost:null
   }));
   return ownerReply({events,rewards});
  }catch{return ownerReply({error:"No se ha podido consultar el calendario"},503);}
 }
 if(!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")||""))
  return ownerReply({error:"Se requiere JSON"},415);
 if(Number(request.headers.get("Content-Length")||0)>1024)
  return ownerReply({error:"Solicitud demasiado grande"},413);
 let body;
 try{const raw=await request.text();if(raw.length>1024)throw Error("size");body=JSON.parse(raw);}
 catch{return ownerReply({error:"JSON inválido"},400);}

 if(path==="/v1/qa/owner/member-access"){
  const id=typeof body?.member_id==="string"?body.member_id.trim():"",reason=typeof body?.reason==="string"?body.reason.trim():"";
  if(!body||Object.keys(body).length!==4||body.confirm!==true||! /^[A-Za-z0-9_-]{6,128}$/.test(id)||typeof body.blocked!=="boolean"||reason.length<5||reason.length>100||/[\x00-\x1f\x7f]/.test(reason))return ownerReply({error:"Solicitud inválida"},400);
  if(id===owner.id)return ownerReply({error:"Cuenta protegida"},403);
  try{
   // Atomic guard: an administrator or a protected owner mapping can never be blocked.
   const result=await env.DB.prepare("INSERT INTO qa_member_access(profile_id,blocked,changed_by,reason) SELECT p.id,?,?,? FROM profiles p WHERE p.id=? AND p.role IN ('socio','puerta') AND NOT EXISTS(SELECT 1 FROM auth_clerk_owner_admins b WHERE b.profile_id=p.id) ON CONFLICT(profile_id) DO UPDATE SET blocked=excluded.blocked,changed_by=excluded.changed_by,reason=excluded.reason,changed_at=datetime('now')").bind(body.blocked?1:0,owner.id,reason,id).run();
   if(result.meta?.changes!==1)return ownerReply({error:"Cuenta protegida o inexistente"},403);
   return ownerReply({ok:true,blocked:body.blocked,scope:"staging_member"});
  }catch{return ownerReply({error:"No se pudo actualizar el acceso de pruebas"},503);}
 }
 if(path==="/v1/qa/owner/moderation-draft"){
  const id=typeof body?.member_id==="string"?body.member_id.trim():"";
  const reason=typeof body?.reason==="string"?body.reason.trim():"";
  if(!/^[A-Za-z0-9_-]{6,128}$/.test(id)||typeof body?.banned!=="boolean"||reason.length<5||reason.length>100)
   return ownerReply({error:"Solicitud de moderación inválida"},400);
  if(id===String(owner.id))return ownerReply({error:"Cuenta protegida"},403);
  try{
   const target=await env.DB.prepare("SELECT id,role FROM profiles WHERE id=? LIMIT 1").bind(id).first();
   if(!target)return ownerReply({error:"Socio no encontrado"},404);
   if(target.role==="admin")return ownerReply({error:"Cuenta protegida"},403);
   const count=await env.DB.prepare("SELECT COUNT(*) AS n FROM qa_moderation_drafts WHERE requested_by=? AND updated_at>=datetime('now','-1 minute')").bind(owner.id).first();
   if((Number(count?.n)||0)>=12)return ownerReply({error:"Demasiadas propuestas recientes"},429);
   await env.DB.prepare("INSERT INTO qa_moderation_drafts(profile_id,proposed_banned,requested_by,reason) VALUES (?,?,?,?) ON CONFLICT(profile_id) DO UPDATE SET proposed_banned=excluded.proposed_banned,requested_by=excluded.requested_by,reason=excluded.reason,updated_at=datetime('now')").bind(id,body.banned?1:0,owner.id,reason).run();
   return ownerReply({ok:true,simulation:true,member_id:id,proposed_banned:body.banned});
  }catch{return ownerReply({error:"No se pudo guardar la propuesta QA"},503);}
 }
 if(path==="/v1/qa/owner/role-draft"){
  // Solo registra una propuesta separada. JAMÁS actualiza profiles.role.
  const id=typeof body?.member_id==="string"?body.member_id.trim():"";
  const role=body?.role;
  if(!/^[A-Za-z0-9_-]{6,128}$/.test(id)||
     !["admin","puerta","socio"].includes(role))
   return ownerReply({error:"Solicitud de rango no válida"},400);
  if(id===owner.id)return ownerReply({error:"No se puede modificar tu propio rango"},403);
  try{
   const target=await env.DB.prepare(
    "SELECT id,role FROM profiles WHERE id=? LIMIT 1"
   ).bind(id).first();
   if(!target)return ownerReply({error:"Socio no encontrado"},404);
   const count=await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM qa_role_drafts WHERE requested_by=?"
   ).bind(owner.id).first();
   if((Number(count?.n)||0)>=100&&role!==target.role)
    return ownerReply({error:"Se ha alcanzado el límite de pruebas"},429);
   if(role===target.role){
    await env.DB.prepare(
     "DELETE FROM qa_role_drafts WHERE profile_id=? AND requested_by=?"
    ).bind(id,owner.id).run();
   }else{
    await env.DB.prepare(
     "INSERT INTO qa_role_drafts(profile_id,proposed_role,requested_by) "+
     "VALUES (?,?,?) ON CONFLICT(profile_id) DO UPDATE SET "+
     "proposed_role=excluded.proposed_role,requested_by=excluded.requested_by,"+
     "updated_at=datetime('now')"
    ).bind(id,role,owner.id).run();
   }
   return ownerReply({ok:true,member_id:id,actual_role:target.role,
    proposed_role:role===target.role?null:role,simulation:true});
  }catch{return ownerReply({error:"No se pudo guardar la propuesta sin modificar los roles reales"},503);}
 }
 if(path==="/v1/qa/owner/update-profile"){
  const name=typeof body?.name==="string"?body.name.trim().replace(/\s+/g," "):"";
  if(name.length<2||name.length>80||/[\x00-\x1f\x7f]/.test(name)||
     typeof body?.reason!=="string"||body.reason.trim().length<5||body.reason.length>100)
   return ownerReply({error:"Nombre no válido"},400);
  if(name===owner.name)return ownerReply({ok:true,unchanged:true,profile:{
   name:owner.name,role:owner.role,member_code:owner.member_code,
   points:owner.points,lifetime_points:owner.lifetime_points,visits:owner.visits
  }});
  try{
   const recently=await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM admin_member_changes WHERE admin_id=? "+
    "AND created_at>=datetime('now','-1 minute')").bind(owner.id).first();
   if((recently?.n||0)>=12)return ownerReply({error:"Demasiados cambios seguidos"},429);
   const before={name:owner.name,role:owner.role,points:owner.points,
    lifetime_points:owner.lifetime_points,visits:owner.visits};
   const after={...before,name};
   await env.DB.prepare(
    "INSERT INTO admin_member_changes(id,member_id,admin_id,before_data,after_data,reason) "+
    "VALUES (?,?,?,?,?,?)"
   ).bind(crypto.randomUUID(),owner.id,owner.id,JSON.stringify(before),JSON.stringify(after),body.reason.trim()).run();
   const updated=await env.DB.prepare(
    "SELECT name,role,member_code,points,lifetime_points,visits FROM profiles WHERE id=?"
   ).bind(owner.id).first();
   return ownerReply({ok:true,profile:updated});
  }catch{return ownerReply({error:"No se pudo guardar el nombre con seguridad"},409);}
 }
 if(!body||Array.isArray(body)||typeof body!=="object"||
    !Number.isSafeInteger(body.points)||body.points<0||body.points>100000||
    !Number.isSafeInteger(body.visits)||body.visits<0||body.visits>10000||
    (body.reset!==undefined&&typeof body.reset!=="boolean")||
    typeof body.reason!=="string"||body.reason.trim().length<5||body.reason.length>100)
  return ownerReply({error:"Datos no válidos"},400);
 const reset=body.reset===true;
 if(reset&&(body.points!==0||body.visits!==0))
  return ownerReply({error:"Restablecimiento inválido"},400);
 const before={name:owner.name,role:owner.role,points:owner.points,
  lifetime_points:owner.lifetime_points,visits:owner.visits};
 const after={name:owner.name,role:"admin",points:body.points,
  lifetime_points:reset?0:Math.max(owner.lifetime_points,body.points),visits:body.visits};
 if(before.points===after.points&&before.lifetime_points===after.lifetime_points&&
    before.visits===after.visits)return ownerReply({ok:true,unchanged:true,
   profile:{...after,member_code:owner.member_code}});
 try{
  const recently=await env.DB.prepare(
   "SELECT COUNT(*) AS n FROM admin_member_changes WHERE admin_id=? "+
   "AND created_at>=datetime('now','-1 minute')").bind(owner.id).first();
  if((recently?.n||0)>=12)return ownerReply({error:"Demasiados cambios seguidos"},429);
  // El trigger comprueba los datos anteriores, la identidad admin,
  // actualiza el saldo y genera auditoría de forma atómica.
  await env.DB.prepare(
   "INSERT INTO admin_member_changes(id,member_id,admin_id,before_data,after_data,reason) "+
   "VALUES (?,?,?,?,?,?)"
  ).bind(crypto.randomUUID(),owner.id,owner.id,
   JSON.stringify(before),JSON.stringify(after),body.reason.trim()).run();
  const updated=await env.DB.prepare(
   "SELECT name,role,member_code,points,lifetime_points,visits FROM profiles WHERE id=?"
  ).bind(owner.id).first();
  return ownerReply({ok:true,profile:updated});
 }catch{return ownerReply({error:"No se pudo guardar con seguridad"},409);}
}
