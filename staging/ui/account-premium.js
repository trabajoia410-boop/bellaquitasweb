/* Bellaquitas Fest — ampliación visual no destructiva para la cuenta QA.
   No concede permisos, no altera saldos ni habilita subidas sin backend. */
(() => {
  "use strict";
  const doc = document;
  const root = doc.getElementById("account-root");
  if (!root || doc.getElementById("bf-premium-installed")) return;
  const marker = doc.createElement("span");
  marker.id = "bf-premium-installed";
  marker.hidden = true;
  root.prepend(marker);
  const texts = {
    es: {
      kicker:"BELLAQUITAS FEST · CLUB PRIVADO", headline:"Tu espacio. Tu noche.",
      intro:"Tu tarjeta, los mejores momentos y las próximas experiencias. Todo lo que te conecta con Bellaquitas, en un solo lugar.",
      openCard:"Explorar mi tarjeta", openMoments:"Bellaquitas Moments",
      momentsKicker:"RECUERDOS QUE SE QUEDAN", momentsTitle:"Las noches se viven. Los momentos se guardan.",
      momentsIntro:"Descubre las fotografías oficiales de nuestros eventos y revive lo mejor de cada fiesta.",
      momentTag:["FIESTAS","RECUERDOS","COMUNIDAD"],
      adminMomentTitle:"Bellaquitas Moments", adminMomentIntro:"Prepara tus álbumes y revisa las fotos para publicarlas desde la administración.",
      adminMomentSafety:"La subida permanente sigue bloqueada en este entorno: el servidor de fotos todavía no se ha migrado. Aquí puedes organizar y previsualizar imágenes sin modificar datos reales.",
      publicAlbums:"Galerías publicadas", noAlbums:"Todavía no hay álbumes publicados.",
      uploadTitle:"Preparar fotos del próximo evento", selectPhotos:"Selecciona fotografías (JPG, PNG o WebP)",
      previewNote:"Las imágenes seleccionadas se muestran solo en este navegador. No se han subido ni publicado.",
      checkPhoto:"Solo se admiten JPG, PNG o WebP, de hasta 8 MB por foto.",
      banTitle:"Bloquear acceso", banUnavailable:"Pendiente de la protección de cuentas en el servidor. No se elimina ningún socio.",
      adminMembersNote:"El bloqueo reversible de socios se activará con una comprobación segura en el servidor. No basta con ocultar su cuenta desde la interfaz.",
      openingGallery:"Abrir galería oficial", warning:"Solo lectura",
      memories:"Fotografías oficiales", photoAlbum:"Álbum", photos:"fotos"
    },
    fr: {
      kicker:"BELLAQUITAS FEST · CLUB PRIVÉ", headline:"Votre espace. Votre soirée.",
      intro:"Votre carte, vos meilleurs souvenirs et les prochaines expériences. Toute la communauté Bellaquitas au même endroit.",
      openCard:"Découvrir ma carte", openMoments:"Bellaquitas Moments",
      momentsKicker:"DES SOUVENIRS INOUBLIABLES", momentsTitle:"Les soirées se vivent. Les souvenirs restent.",
      momentsIntro:"Découvrez les photos officielles de nos événements et revivez vos meilleurs moments.",
      momentTag:["SOIRÉES","SOUVENIRS","COMMUNAUTÉ"],
      adminMomentTitle:"Bellaquitas Moments", adminMomentIntro:"Préparez vos albums et prévisualisez les photos depuis l’administration.",
      adminMomentSafety:"L’envoi définitif est désactivé en test : le stockage des photos n’est pas encore migré. Vous pouvez prévisualiser sans modifier les données.",
      publicAlbums:"Galeries publiées", noAlbums:"Aucun album publié pour le moment.",
      uploadTitle:"Préparer les photos du prochain événement", selectPhotos:"Choisir des photos (JPG, PNG ou WebP)",
      previewNote:"Les photos sont affichées uniquement dans ce navigateur. Elles ne sont ni envoyées ni publiées.",
      checkPhoto:"JPG, PNG ou WebP uniquement, 8 Mo maximum par photo.",
      banTitle:"Bloquer l’accès", banUnavailable:"En attente de contrôles côté serveur. Aucun membre ne sera supprimé.",
      adminMembersNote:"Le blocage réversible des membres nécessite une vérification côté serveur : masquer un compte à l’écran ne suffit pas.",
      openingGallery:"Voir la galerie officielle", warning:"Lecture seule",
      memories:"Photos officielles", photoAlbum:"Album", photos:"photos"
    }
  };
  function language() {
    try { return localStorage.getItem("bellaquitas-lang") === "fr" ? "fr" : "es"; }
    catch { return "es"; }
  }
  function t(key) { return texts[language()][key]; }
  function elt(tag, cls, txt) {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function link(label, href, cls) {
    const a = elt("a", cls || "btn btn-secondary");
    a.href = href;
    a.textContent = label;
    return a;
  }
  const cardArt = "/espejo/assets/tarjeta-conejita-frente.webp";
  const gallery = "/espejo/#/moments";
  const sidebar = doc.querySelector(".qa-account-shell .side-group");
  const profileLink = sidebar && sidebar.querySelector('[data-page-link="profile"]');
  let sidebarMoment = null;
  if (profileLink) {
    sidebarMoment = elt("a", "side-link bf-moments-link");
    sidebarMoment.href = gallery;
    const ico = elt("span", "ico", "▧");
    ico.setAttribute("aria-hidden", "true");
    const title = elt("span", "", "Bellaquitas Moments");
    sidebarMoment.append(ico, title);
    profileLink.insertAdjacentElement("afterend", sidebarMoment);
  }
  const home = root.querySelector('[data-panel="home"]');
  let introCopy = null, introHeadline = null, heroButton = null, momentsIntro = null, momentsTitle = null;
  if (home) {
    const hero = elt("section", "qa-premium-hero");
    hero.setAttribute("aria-label", "Bellaquitas Club");
    const copy = elt("div", "qa-premium-copy");
    const eyebrow = elt("span", "qa-premium-kicker");
    eyebrow.dataset.premiumText = "kicker";
    introHeadline = elt("h2");
    introCopy = elt("p");
    const actions = elt("div", "qa-premium-buttons");
    heroButton = link(t("openCard"), "/tarjeta/", "btn btn-primary");
    const momentButton = link("Bellaquitas Moments", gallery, "btn btn-secondary");
    actions.append(heroButton, momentButton);
    copy.append(eyebrow, introHeadline, introCopy, actions);
    const artwork = elt("div", "qa-premium-art");
    const image = elt("img");
    image.src = cardArt;
    image.alt = "Tarjeta Bellaquitas Fest con la conejita";
    image.loading = "eager";
    artwork.append(image);
    hero.append(copy, artwork);
    home.insertAdjacentElement("afterbegin", hero);

    const myCard = home.querySelector('.pane .section-title h2');
    if (myCard && /tu tarjeta|votre carte/i.test(myCard.textContent)) {
      const container = myCard.closest(".pane");
      if (container) {
        const existing = container.querySelector("#member-code");
        const imageLink = elt("a");
        imageLink.href = "/tarjeta/";
        imageLink.setAttribute("aria-label", t("openCard"));
        const preview = elt("img", "qa-dashboard-card-preview");
        preview.src = cardArt; preview.loading = "lazy";
        preview.alt = "Diseño de la tarjeta con la conejita Bellaquitas";
        imageLink.append(preview);
        if (existing) existing.parentElement.insertAdjacentElement("afterend", imageLink);
      }
    }

    const teaser = elt("section", "qa-moments-teaser");
    const h = elt("header");
    const text = elt("div");
    const kicker = elt("span", "qa-premium-kicker");
    kicker.dataset.premiumText = "momentsKicker";
    momentsTitle = elt("h2");
    momentsIntro = elt("p");
    text.append(kicker, momentsTitle, momentsIntro);
    const teaserLink = link(t("openingGallery"), gallery, "btn btn-secondary");
    teaserLink.dataset.premiumText = "openingGallery";
    h.append(text, teaserLink);
    const photoRow = elt("div", "qa-moments-visual");
    for (let i = 0; i < 3; i++) {
      const tile = elt("div");
      const word = elt("span");
      word.dataset.premiumTile = String(i);
      tile.append(word);
      photoRow.append(tile);
    }
    teaser.append(h, photoRow);
    home.append(teaser);
  }

  // El panel nuevo conserva su protección Clerk; solo se ofrece una vista
  // preliminar de Moments hasta que exista almacenamiento autorizado.
  const adminPanel = root.querySelector('[data-panel="admin"]');
  let adminTitle = null, adminIntro = null, adminSafety = null, albumsLabel = null, adminUpload = null, photoNote = null;
  let adminTab = null;
  if (adminPanel) {
    const tabbar = adminPanel.querySelector(".qa-admin-tabbar");
    if (tabbar) {
      adminTab = elt("button", "btn btn-secondary", "Bellaquitas Moments");
      adminTab.type = "button";
      adminTab.setAttribute("data-admin-view", "moments");
      adminTab.setAttribute("aria-pressed", "false");
      tabbar.append(adminTab);
    }
    const section = elt("section", "qa-moments-admin");
    section.dataset.adminSection = "moments";
    section.hidden = true;
    const heading = elt("header");
    const headingText = elt("div");
    const badge = elt("span", "qa-state-tag", "BELLAQUITAS · MOMENTS");
    adminTitle = elt("h2");
    adminIntro = elt("p");
    headingText.append(badge, adminTitle, adminIntro);
    heading.append(headingText, link(t("openingGallery"), gallery, "btn btn-secondary"));
    adminSafety = elt("p", "qa-moments-note");
    albumsLabel = elt("h3", "", t("publicAlbums"));
    const albums = elt("div", "qa-moments-list");
    albums.id = "bf-moments-albums";
    const upload = elt("div", "qa-moments-prep");
    adminUpload = elt("h3", "", t("uploadTitle"));
    const label = elt("label");
    label.htmlFor = "bf-moments-file";
    label.dataset.premiumText = "selectPhotos";
    const input = elt("input");
    input.id = "bf-moments-file";
    input.type = "file"; input.accept = "image/jpeg,image/png,image/webp"; input.multiple = true;
    photoNote = elt("p", "qa-moments-note");
    const preview = elt("div", "qa-moments-file-preview");
    upload.append(adminUpload, label, input, photoNote, preview);
    section.append(heading, adminSafety, albumsLabel, albums, upload);
    adminPanel.append(section);
    if (adminTab) {
      adminTab.addEventListener("click", () => {
        adminPanel.querySelectorAll("[data-admin-view]").forEach(btn => {
          const selected = btn === adminTab;
          btn.setAttribute("aria-pressed", String(selected));
          btn.classList.toggle("btn-primary", selected);
          btn.classList.toggle("btn-secondary", !selected);
        });
        adminPanel.querySelectorAll("[data-admin-section]").forEach(p => { p.hidden = p !== section; });
        section.hidden = false;
      });
    }
    let urls = [];
    input.addEventListener("change", () => {
      for (const u of urls) URL.revokeObjectURL(u);
      urls = [];
      preview.replaceChildren();
      const files = Array.from(input.files || []).slice(0,12);
      for (const file of files) {
        if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 8*1024*1024) {
          const warning = elt("span", "qa-moments-note", t("checkPhoto"));
          preview.append(warning); continue;
        }
        const img = elt("img");
        const url = URL.createObjectURL(file);
        urls.push(url); img.src = url; img.alt = file.name;
        preview.append(img);
      }
      photoNote.textContent = t("previewNote");
    });
    fetch("/v1/moments", {cache:"no-store",credentials:"same-origin",headers:{"Accept":"application/json"}})
      .then(r => r.ok ? r.json() : Promise.reject(Error("moments unavailable")))
      .then(data => {
        albums.replaceChildren();
        const items = Array.isArray(data.items) ? data.items : [];
        if (!items.length) { albums.append(elt("p", "", t("noAlbums"))); return; }
        for (const item of items.slice(0,24)) {
          const tile = elt("article", "qa-moments-item");
          const title = elt("strong", "", String(item.title || "Bellaquitas Moments"));
          const date = elt("small", "", String(item.event_date || ""));
          tile.append(title,date);
          albums.append(tile);
        }
      }).catch(() => albums.append(elt("p", "", t("noAlbums"))));
  }

  // Una propuesta de bloqueo NO debe presentarse como un bloqueo verdadero.
  // La interfaz informa del control pendiente sin alterar cuentas reales.
  const members = doc.getElementById("qa-member-list");
  let note = null;
  if (members) {
    note = elt("p", "qa-moments-note");
    members.insertAdjacentElement("beforebegin", note);
    function markAccessControl() {
      members.querySelectorAll(".qa-admin-member").forEach(row => {
        if (row.querySelector(".qa-member-ban")) return;
        const actions = row.querySelector(".qa-admin-member-controls");
        if (!actions) return;
        const button = elt("button", "btn btn-secondary btn-mini qa-member-ban", t("banTitle"));
        button.type = "button"; button.disabled = true;
        button.title = t("banUnavailable");
        actions.append(button);
      });
    }
    new MutationObserver(markAccessControl).observe(members, {childList:true,subtree:true});
    markAccessControl();
  }

  function updateText() {
    const dict = texts[language()];
    doc.querySelectorAll("[data-premium-text]").forEach(n => {
      const key = n.dataset.premiumText;
      if (typeof dict[key] === "string") n.textContent = dict[key];
    });
    doc.querySelectorAll("[data-premium-tile]").forEach(n => {
      n.textContent = dict.momentTag[Number(n.dataset.premiumTile)] || "";
    });
    if (introHeadline) introHeadline.textContent = t("headline");
    if (introCopy) introCopy.textContent = t("intro");
    if (heroButton) heroButton.textContent = t("openCard");
    if (momentsTitle) momentsTitle.textContent = t("momentsTitle");
    if (momentsIntro) momentsIntro.textContent = t("momentsIntro");
    if (adminTitle) adminTitle.textContent = t("adminMomentTitle");
    if (adminIntro) adminIntro.textContent = t("adminMomentIntro");
    if (adminSafety) adminSafety.textContent = t("adminMomentSafety");
    if (albumsLabel) albumsLabel.textContent = t("publicAlbums");
    if (adminUpload) adminUpload.textContent = t("uploadTitle");
    if (photoNote) photoNote.textContent = t("previewNote");
    if (note) note.textContent = t("adminMembersNote");
    if (members) members.querySelectorAll(".qa-member-ban").forEach(b => {
      b.textContent = t("banTitle"); b.title = t("banUnavailable");
    });
  }
  updateText();
  for (const id of ["lang-es","lang-fr"]) {
    doc.getElementById(id)?.addEventListener("click", () => setTimeout(updateText,0));
  }
})();