/**
 * Page d'impression d'une battue : livret A4 plié (?doc=livret, par défaut) ou fiche de gestion A4 (?doc=fiche).
 * Un panneau permet de choisir les blocs de chaque face, leur ordre, leurs réglages et l'apparence ;
 * l'aperçu est à l'échelle réelle (mm) et se met à jour en direct. Les mises en page se
 * conservent dans la table modeles_impression ; le travail en cours est aussi gardé dans ce
 * navigateur pour ne rien perdre en quittant la page.
 */

let ctx = null;
let typeDoc = "livret";
let config = null;
let modeles = [];
let modeleCourantId = "defaut";
let referenceJSON = "";
let tableAbsente = false;
let blocsOuverts = new Set();
let minuterieApercu = null;
let attenteCartes = Promise.resolve();
let pileAnnuler = [];
let pileRefaire = [];
let etatCourantJSON = "";
let dernierGroupe = null;
let dernierInstant = 0;

const FACES = { recto: "Recto", verso: "Verso", page1: "Page 1 (couverture)", page2: "Page 2 (intérieur gauche)", page3: "Page 3 (intérieur droite)", page4: "Page 4 (dos)" };
let ongletPanneau = "contenu";   // « contenu » (blocs, page par page) ou « apparence »
const clesFacesDoc = () => clesFaces(typeDoc);

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/battues.html");
    afficherBandeauDemoSiBesoin();

    const parametres = new URLSearchParams(window.location.search);
    const idBattue = parametres.get("id");
    typeDoc = parametres.get("doc") === "fiche" ? "fiche" : "livret";   // les anciens liens « carton » ouvrent le livret
    const zoneChargement = document.getElementById("zone-chargement");
    if (!idBattue) { zoneChargement.textContent = "Aucune battue indiquée."; return; }

    const { data: battue } = await clientSupabase.from("battues").select().eq("id", idBattue).single();
    if (!battue || battue.est_modele) { zoneChargement.textContent = "Battue introuvable (les modèles de battue ne s'impriment pas : créez d'abord une battue datée)."; return; }

    const [chasseurs, participants, parcelles, especes, plans, prelevements, traques, categories] = await Promise.all([
        clientSupabase.from("chasseurs").select(),
        clientSupabase.from("participants_battue").select().eq("battue_id", idBattue),
        clientSupabase.from("parcelles").select(),
        clientSupabase.from("especes_gibier").select().order("nom"),
        clientSupabase.from("plans_chasse").select(),
        clientSupabase.from("prelevements").select(),
        clientSupabase.from("traques").select().eq("battue_id", idBattue).order("numero"),
        clientSupabase.from("categories_chasse").select(),
    ]);
    const listeTraques = traques.data || [];
    let postes = [];
    if (listeTraques.length > 0) {
        const { data } = await clientSupabase.from("postes_traque").select().in("traque_id", listeTraques.map((t) => t.id));
        postes = data || [];
    }
    ctx = {
        battue, chasseurs: chasseurs.data || [], participants: participants.data || [], parcelles: parcelles.data || [],
        especes: especes.data || [], plans: plans.data || [], prelevements: prelevements.data || [],
        traques: listeTraques, postes,
        categories: ((categories && categories.data) || []).sort((a, b) => (a.ordre || 0) - (b.ordre || 0)),
    };

    ctx.signatures = (await clientSupabase.from("consignes_signees").select()).data || [];
    ctx.identite = await lireIdentite(clientSupabase);
    await chargerModeles();
    choisirConfigInitiale();
    etatCourantJSON = JSON.stringify(config);
    document.addEventListener("keydown", raccourcisHistorique);

    const dateTexte = ctx.battue.date_battue ? parseDate(ctx.battue.date_battue).toLocaleDateString("fr-FR") : "";
    document.getElementById("titre-page").textContent = { fiche: "Fiche de gestion (A4)", livret: "Livret de battue (A4 plié)" }[typeDoc];
    document.getElementById("sous-titre-page").textContent = `${dateTexte}${battue.secteur ? ", " + battue.secteur : ""}`;
    document.getElementById("lien-plan").href = `plan-battue.html?id=${idBattue}`;
    document.getElementById("lien-fiche").href = `impression.html?id=${idBattue}&doc=fiche`;
    document.getElementById("lien-livret").href = `impression.html?id=${idBattue}&doc=livret`;
    const lienActif = document.getElementById({ fiche: "lien-fiche", livret: "lien-livret" }[typeDoc]);
    lienActif.classList.add("bouton-principal");
    lienActif.classList.remove("bouton-secondaire");
    document.getElementById("aide-impression").textContent = {
        fiche: "Feuille A4 en recto-verso (retournement sur le bord long), à 100 %, sans marges ni mise à l'échelle.",
        livret: "Feuille A4 en paysage, recto-verso, à 100 %, sans marges ni mise à l'échelle. Plie ensuite la feuille en deux : couverture devant, consignes et plan de chasse à l'intérieur, cartes au dos.",
    }[typeDoc];
    document.title = { fiche: "Fiche de gestion", livret: "Livret de battue" }[typeDoc];
    if (typeDoc === "livret") {
        const st = document.createElement("style");
        st.textContent = "@page { size: A4 landscape; margin: 0; } @media print { .ib-echelle { width: 297mm !important; } }";
        document.head.appendChild(st);
        preparerRetournement();
    }

    document.getElementById("bouton-imprimer").addEventListener("click", imprimer);
    window.addEventListener("resize", ajusterEchelle);

    zoneChargement.style.display = "none";
    document.getElementById("zone-contenu").style.display = "block";
    construirePanneau();
    rendreApercu();
})();

// ----------------------------------------------------------------------------
// Mises en page enregistrées
// ----------------------------------------------------------------------------

function lireStockage(cle) {
    try { return localStorage.getItem(cle); } catch (e) { return null; }
}

function ecrireStockage(cle, valeur) {
    try { localStorage.setItem(cle, valeur); } catch (e) { /* stockage indisponible */ }
}

async function chargerModeles() {
    const { data, error } = await clientSupabase.from("modeles_impression").select().eq("type", typeDoc);
    tableAbsente = !!error;
    modeles = (data || []).sort((a, b) => (a.nom || "").localeCompare(b.nom || "", "fr"));
}

/** Remplace les cartes d'une face par une carte par traque (côte à côte, deux par ligne). */
function uneCartePourChaqueTraque(cfg, face) {
    const traques = (ctx && ctx.traques) || [];
    if (traques.length < 2) return;
    const autres = cfg.faces[face].filter((b) => b.bloc !== "carte");
    const modele = cfg.faces[face].find((b) => b.bloc === "carte");
    const cartes = traques.map((t, i) => {
        const b = nouveauBloc("carte", { options: { ...(modele ? modele.options : {}), traques: [t.numero], cadrage: null }, generaux: { taille: "remplir", largeur: "moitie" } });
        // un nombre impair de traques : la dernière occupe toute la largeur
        if (i === traques.length - 1 && traques.length % 2 === 1) b.largeur = "pleine";
        return b;
    });
    cfg.faces[face] = [...autres, ...cartes];
}

/** Réduit une photo (côté max en pixels) et la renvoie en JPEG, pour rester légère dans la mise en page enregistrée. */
function reduireImage(fichier, coteMax) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(fichier);
        const img = new Image();
        img.onload = () => {
            const k = Math.min(1, coteMax / Math.max(img.width, img.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * k);
            canvas.height = Math.round(img.height * k);
            canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL("image/jpeg", 0.82));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image illisible")); };
        img.src = url;
    });
}

/** Livret : une carte par traque, toutes sur la page 4 (dos), l'une sous l'autre. */
function repartirCartesLivret(cfg) {
    const traques = (ctx && ctx.traques) || [];
    if (traques.length < 2) return;
    const modele = cfg.faces.page4.find((b) => b.bloc === "carte");
    const carte = (t) => nouveauBloc("carte", { options: { ...(modele ? modele.options : {}), traques: [t.numero], cadrage: null }, generaux: { taille: "remplir" } });
    cfg.faces.page4 = [...cfg.faces.page4.filter((b) => b.bloc !== "carte"), ...traques.map(carte)];
}

/** Les mises en page fournies ne s'écrasent pas : on les enregistre sous un autre nom. */
function estFourni(id) {
    return id === "defaut" || id === "registre";
}

function configDuModele(id) {
    if (id === "registre" && typeDoc === "livret") return normaliserConfig(configRegistre((ctx && ctx.traques) || []), typeDoc);
    if (id === "defaut") {
        const c = normaliserConfig(configParDefaut(typeDoc), typeDoc);
        if (typeDoc === "livret") repartirCartesLivret(c);
        return c;
    }
    const m = modeles.find((x) => x.id === id);
    return m ? normaliserConfig(m.config, typeDoc) : null;
}

function choisirConfigInitiale() {
    const idMemorise = lireStockage(`foret_impression_modele_${typeDoc}`) || "defaut";
    modeleCourantId = idMemorise === "defaut" || (idMemorise === "registre" && typeDoc === "livret") || modeles.some((m) => m.id === idMemorise) ? idMemorise : "defaut";
    referenceJSON = instantaneConfig(configDuModele(modeleCourantId));
    let brouillon = null;
    try { brouillon = JSON.parse(lireStockage(`foret_impression_brouillon_${typeDoc}`)); } catch (e) { /* aucun brouillon */ }
    config = brouillon && brouillon.faces ? normaliserConfig(brouillon, typeDoc) : configDuModele(modeleCourantId);
}

function sauverBrouillon() {
    ecrireStockage(`foret_impression_brouillon_${typeDoc}`, JSON.stringify(config));
    ecrireStockage(`foret_impression_modele_${typeDoc}`, modeleCourantId);
}

/** Représentation comparable d'une configuration : les identifiants de blocs (uid) sont régénérés à chaque chargement. */
function instantaneConfig(c) {
    return JSON.stringify(c, (cle, valeur) => (cle === "uid" ? undefined : valeur));
}

function estModifie() {
    return instantaneConfig(config) !== referenceJSON;
}

function chargerConfig(id) {
    const c = configDuModele(id);
    if (!c) return;
    modeleCourantId = id;
    config = c;
    referenceJSON = instantaneConfig(c);
    noterChangement();
    sauverBrouillon();
    construirePanneau();
    rendreApercu();
}

async function enregistrerModele() {
    if (estFourni(modeleCourantId)) return enregistrerSous();
    const { error } = await clientSupabase.from("modeles_impression").update({ config, nom: config.nom }).eq("id", modeleCourantId);
    if (error) return;
    referenceJSON = instantaneConfig(config);
    await chargerModeles();
    construirePanneau();
}

async function enregistrerSous() {
    const nom = prompt("Nom de cette mise en page :", estFourni(modeleCourantId) ? "Ma mise en page" : `${config.nom} (copie)`);
    if (!nom || !nom.trim()) return;
    config.nom = nom.trim();
    const { data, error } = await clientSupabase.from("modeles_impression").insert({ type: typeDoc, nom: config.nom, config }).select().single();
    if (error || !data) return;
    await chargerModeles();
    modeleCourantId = data.id;
    referenceJSON = instantaneConfig(config);
    sauverBrouillon();
    construirePanneau();
}

async function supprimerModele() {
    if (estFourni(modeleCourantId)) return;
    const modele = modeles.find((m) => m.id === modeleCourantId);
    if (!confirm(`Supprimer la mise en page « ${modele ? modele.nom : ""} » ?`)) return;
    await clientSupabase.from("modeles_impression").delete().eq("id", modeleCourantId);
    await chargerModeles();
    chargerConfig("defaut");
}

// ----------------------------------------------------------------------------
// Panneau de réglages
// ----------------------------------------------------------------------------

function genererChampOption(def, valeur, uid) {
    const id = `opt-${uid}-${def.cle}`;
    if (def.type === "bool") {
        return `<label class="etiquette" style="font-weight:400;"><input type="checkbox" data-uid="${uid}" data-opt="${def.cle}" ${valeur ? "checked" : ""}> ${echapper(def.libelle)}</label>`;
    }
    if (def.type === "image") {
        return `<label class="etiquette">${echapper(def.libelle)}</label>
            ${valeur ? `<div><img src="${echapper(valeur)}" alt="" style="max-width:100%; max-height:90px; border-radius:4px; display:block; margin-bottom:4px;"></div>` : ""}
            <input type="file" accept="image/*" data-image-uid="${uid}" data-image-opt="${def.cle}">
            ${valeur ? `<button type="button" class="bouton bouton-secondaire" style="padding:2px 8px; font-size:12px; margin-top:4px;" data-image-retirer="${uid}" data-image-opt="${def.cle}">Retirer la photo</button>` : ""}`;
    }
    if (def.type === "traques") {
        const cochees = Array.isArray(valeur) ? valeur : [];
        return `<label class="etiquette">${echapper(def.libelle)}</label>
            <div>${ctx.traques.length === 0 ? '<em style="color:#888; font-size:12px;">Aucune traque.</em>' : ctx.traques.map((t) =>
                `<label style="display:inline-block; margin-right:12px; font-weight:400; font-size:12px;"><input type="checkbox" data-uid="${uid}" data-opt-traque="${def.cle}" value="${t.numero}" ${cochees.includes(t.numero) ? "checked" : ""}> ${echapper(libelleTraqueImpression(t))}</label>`).join("")}</div>
            <small style="color:#888;">Aucune case cochée = toutes les traques.</small>`;
    }
    if (def.type === "traque") {
        return `<label class="etiquette" for="${id}">${echapper(def.libelle)}</label>
            <select id="${id}" data-uid="${uid}" data-opt="${def.cle}">
                <option value="">Toutes les traques</option>
                ${ctx.traques.map((t) => `<option value="${t.numero}" ${String(valeur || "") === String(t.numero) ? "selected" : ""}>${echapper(libelleTraqueImpression(t))}</option>`).join("")}
            </select>`;
    }
    if (def.type === "cadrage") {
        return `<label class="etiquette">${echapper(def.libelle)}</label>
            <div class="cadrage-ui" data-uid="${uid}" style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <span class="cadrage-etat" style="font-size:12px; flex:1;">${valeur ? "Cadrage figé" : "Cadrage automatique"}</span>
                <button type="button" class="bouton bouton-secondaire" data-cadrer="${uid}" style="padding:3px 8px;">Cadrer</button>
                <button type="button" class="bouton bouton-secondaire" data-auto="${uid}" style="padding:3px 8px;" ${valeur ? "" : "disabled"}>Automatique</button>
            </div>
            <small style="color:#888;">Cadrer : déplacez et zoomez la carte dans l'aperçu (souris, molette ou doigt), puis cliquez sur « Figer ».</small>`;
    }
    const etiquette = `<label class="etiquette" for="${id}">${echapper(def.libelle)}</label>`;
    if (def.type === "texte") return `${etiquette}<input type="text" id="${id}" data-uid="${uid}" data-opt="${def.cle}" value="${echapper(valeur)}">`;
    if (def.type === "zone") return `${etiquette}<textarea id="${id}" rows="3" data-uid="${uid}" data-opt="${def.cle}">${echapper(valeur)}</textarea>`;
    if (def.type === "nombre") return `${etiquette}<input type="number" id="${id}" data-uid="${uid}" data-opt="${def.cle}" value="${def.zeroVide && !Number(valeur) ? "" : echapper(valeur)}" min="${def.min ?? ""}" max="${def.max ?? ""}" step="${def.pas ?? 1}" ${def.zeroVide ? 'placeholder="automatique"' : ""}>`;
    return `${etiquette}<select id="${id}" data-uid="${uid}" data-opt="${def.cle}">${def.choix.map(([v, l]) => `<option value="${echapper(v)}" ${String(valeur) === String(v) ? "selected" : ""}>${echapper(l)}</option>`).join("")}</select>`;
}

/** Réglages de taille et de disposition, présentés après ceux du contenu. */
const estOptionTaille = (opt) => /^(taille|hauteur|colonnes$)/.test(opt.cle);

/** « Carte (plan des postes…) » devient « Carte » ; une traque choisie est rappelée à côté du nom. */
function nomCourtBloc(bloc) {
    const def = BLOCS[bloc.bloc];
    const numeros = def.options.filter((o) => o.type === "traque" || o.type === "traques").flatMap((o) => bloc.options[o.cle] || []).map(String);
    const noms = ctx.traques.filter((t) => numeros.includes(String(t.numero))).map(libelleTraqueImpression);
    return `${echapper(def.libelle.replace(/\s*\(.*\)$/, ""))}${noms.length ? ` <small>${echapper(noms.join(", "))}</small>` : ""}`;
}

function htmlBloc(bloc, face, index, total) {
    const def = BLOCS[bloc.bloc];
    const { uid } = bloc;
    const champ = (opt) => `<div class="${["bool", "zone", "texte", "image", "traques", "cadrage", "traque"].includes(opt.type) || (opt.choix || []).some(([, l]) => l.length > 22) ? "large" : ""}">${genererChampOption(opt, bloc.options[opt.cle], uid)}</div>`;
    const contenu = def.options.filter((o) => !estOptionTaille(o)), tailles = def.options.filter(estOptionTaille);
    const choix = (cle, valeurs) => `<select data-uid="${uid}" data-general="${cle}">${valeurs.map(([v, l]) => `<option value="${v}" ${bloc[cle] === v ? "selected" : ""}>${l}</option>`).join("")}</select>`;
    const ouvert = blocsOuverts.has(uid);
    return `<div class="ib-bloc-edit ${bloc.actif ? "" : "inactif"} ${ouvert ? "ouvert" : ""}" data-uid="${uid}">
        <div class="entete-bloc">
            <span class="ib-poignee" data-poignee="${uid}" title="Glisser pour déplacer" aria-hidden="true">⠿</span>
            <button type="button" class="nom" data-ouvrir="${uid}" aria-expanded="${ouvert}" title="${echapper(def.description)}">${nomCourtBloc(bloc)}</button>
            <input type="checkbox" class="ib-interrupteur" data-actif="${uid}" ${bloc.actif ? "checked" : ""} title="Afficher ou masquer ce bloc" aria-label="Afficher ce bloc">
        </div>
        <div class="options-bloc">
            ${contenu.length ? `<div class="ib-grille-champs">${contenu.map(champ).join("")}</div>` : ""}
            <h4>Taille et disposition</h4>
            <div class="ib-grille-champs">
                ${aTailleGenerale(bloc.bloc) ? `<div><label class="etiquette">Taille du texte (pt)</label><input type="number" min="5" max="30" step="0.5" placeholder="${echapper(config.style.tailleBase)} (document)" data-uid="${uid}" data-general="taillePt" value="${bloc.taillePt || ""}"></div>` : ""}
                ${tailles.map(champ).join("")}
                <div><label class="etiquette">Largeur du bloc</label>${choix("largeur", [["pleine", "Toute la largeur"], ["moitie", "Moitié (à côté du suivant)"]])}</div>
                <div><label class="etiquette">Hauteur du bloc</label>${choix("taille", [["auto", "Selon le contenu"], ["remplir", "Place restante"], ["fixe", "Fixe (mm)"]])}</div>
                ${bloc.taille === "fixe" ? `<div><label class="etiquette">Hauteur fixe (mm)</label><input type="number" min="5" max="280" data-uid="${uid}" data-general="hauteurMm" value="${bloc.hauteurMm}"></div>` : ""}
            </div>
            <div class="ib-actions-bloc">
                <button type="button" data-monter="${uid}" ${index === 0 ? "disabled" : ""}>Monter</button>
                <button type="button" data-descendre="${uid}" ${index === total - 1 ? "disabled" : ""}>Descendre</button>
                <select data-deplacer="${uid}" aria-label="Page où se trouve ce bloc">${clesFacesDoc().map((k) => `<option value="${k}" ${k === face ? "selected" : ""}>${FACES[k].replace(/ \(.*/, "")}</option>`).join("")}</select>
                <button type="button" class="retirer" data-supprimer="${uid}">Retirer</button>
            </div>
        </div>
    </div>`;
}

const etatMiseEnPage = (modifie) => `Mise en page${modifie ? ' <span class="ib-modifiee">modifiée, non enregistrée</span>' : ""}`;

function construirePanneau() {
    const modifie = estModifie();
    const optionsModeles = `<option value="defaut" ${modeleCourantId === "defaut" ? "selected" : ""}>Mise en page standard</option>` +
        (typeDoc === "livret" ? `<option value="registre" ${modeleCourantId === "registre" ? "selected" : ""}>Style Registre</option>` : "") +
        modeles.map((m) => `<option value="${m.id}" ${modeleCourantId === m.id ? "selected" : ""}>${echapper(m.nom)}</option>`).join("");
    const s = config.style;
    const standard = estFourni(modeleCourantId);
    const boutonSous = `<button type="button" class="bouton ${standard ? "bouton-principal" : ""}" id="bouton-enregistrer-sous" ${tableAbsente ? "disabled" : ""}>Enregistrer sous…</button>`;
    const liste = (cle, choix) => `<select data-style="${cle}">${choix.map(([v, l]) => `<option value="${v}" ${s[cle] === v ? "selected" : ""}>${echapper(l)}</option>`).join("")}</select>`;
    const apparence = (cle) => { const [, libelle, valeurs] = CHOIX_APPARENCE.find((c) => c[0] === cle); return `<div><label class="etiquette">${libelle}</label>${liste(cle, valeurs)}</div>`; };
    const enListe = (table) => Object.entries(table).map(([k, v]) => [k, v.libelle]);
    const panneau = document.getElementById("panneau");
    panneau.dataset.onglet = ongletPanneau;
    panneau.innerHTML = `
        <div class="ib-section ib-tete">
            <h3>${etatMiseEnPage(modifie)}</h3>
            <select id="select-modele" aria-label="Mise en page">${optionsModeles}</select>
            ${tableAbsente ? '<p style="font-size:12px; color:#a3442f; margin:6px 0 0;">Pour enregistrer des mises en page, recopiez schema.sql dans l\'éditeur SQL de Supabase (Run).</p>' : ""}
            <div class="ib-barre">
                ${standard ? boutonSous : `<button type="button" class="bouton bouton-principal" id="bouton-enregistrer-modele" ${tableAbsente || !modifie ? "disabled" : ""}>Enregistrer</button>`}
                <button type="button" class="ib-icone" id="bouton-annuler-action" title="Annuler la dernière modification (Ctrl+Z)" aria-label="Annuler" ${pileAnnuler.length ? "" : "disabled"}>↶</button>
                <button type="button" class="ib-icone" id="bouton-refaire-action" title="Rétablir (Ctrl+Y)" aria-label="Rétablir" ${pileRefaire.length ? "" : "disabled"}>↷</button>
                <details class="ib-menu">
                    <summary class="ib-icone" title="Autres actions" aria-label="Autres actions">⋯</summary>
                    <div>
                        ${standard ? "" : boutonSous}
                        <button type="button" class="bouton" id="bouton-reinitialiser" ${modifie ? "" : "disabled"}>Abandonner mes modifications</button>
                        ${standard ? "" : '<button type="button" class="bouton bouton-danger" id="bouton-supprimer-modele">Supprimer cette mise en page</button>'}
                    </div>
                </details>
            </div>
            <div class="ib-onglets" role="tablist">
                ${[["contenu", "Contenu"], ["apparence", "Apparence"]].map(([k, l]) => `<button type="button" role="tab" data-onglet-panneau="${k}" aria-selected="${ongletPanneau === k}">${l}</button>`).join("")}
            </div>
        </div>

        <div class="ib-section" data-pane="apparence">
            <h4>Couleurs</h4>
            <div class="ib-grille-champs">
                <div class="large"><label class="etiquette">Palette</label>${liste("palette", enListe(PALETTES))}</div>
            </div>
            ${s.palette === "perso" ? `<div class="ligne-champs" style="margin-top:6px;">
                ${[["primaire", "Principale"], ["secondaire", "Secondaire"], ["accent", "Accent"]].map(([cle, libelle]) =>
                    `<div><label class="etiquette">${libelle}</label><input type="color" data-couleur="${cle}" value="${echapper((s.couleursPerso || {})[cle])}" style="height:34px; padding:2px;"></div>`).join("")}
            </div>` : ""}
            <h4>Texte et page</h4>
            <div class="ib-grille-champs">
                <div class="large"><label class="etiquette">Police <small style="color:#888;">(selon les polices de l'appareil qui imprime)</small></label>${liste("police", enListe(POLICES))}</div>
                <div><label class="etiquette">Taille du texte (pt)</label><input type="number" min="6" max="18" step="0.5" data-style="tailleBase" value="${s.tailleBase}"></div>
                <div><label class="etiquette">Marge intérieure (mm)</label><input type="number" min="4" max="25" step="1" data-style="marge" value="${s.marge}"></div>
            </div>
            <h4>Titres</h4>
            <div class="ib-grille-champs">${apparence("titreStyle")}${apparence("titreCasse")}</div>
            <h4>Cadres et tableaux</h4>
            <div class="ib-grille-champs">${apparence("cadreStyle")}${apparence("coins")}${apparence("tableStyle")}${apparence("fond")}</div>
        </div>

        ${clesFacesDoc().map((face) => `
        <div class="ib-section" data-pane="contenu" data-page="${face}">
            <h3>${FACES[face]}</h3>
            ${config.faces[face].length === 0 ? '<p class="ib-page-vide">Page vide.</p>' : ""}
            ${config.faces[face].map((b, i) => htmlBloc(b, face, i, config.faces[face].length)).join("")}
            <details class="ib-ajout" data-ajout="${face}">
                <summary>Ajouter un bloc</summary>
                <div>${Object.entries(BLOCS).map(([k, d]) => `<button type="button" data-ajouter="${face}" data-bloc="${k}"><strong>${echapper(d.libelle)}</strong><small>${echapper(d.description || "")}</small></button>`).join("")}</div>
            </details>
            ${ctx.traques.length >= 2 && (typeDoc !== "livret" || face === "page4") ? `<button type="button" class="ib-lien" data-une-carte-par-traque="${face}">${typeDoc === "livret" ? "Mettre une carte par traque sur la page 4" : "Mettre une carte par traque"} (${ctx.traques.length})</button>` : ""}
        </div>`).join("")}
    `;
    brancherPanneau();
}

function trouverBloc(uid) {
    for (const face of clesFacesDoc()) {
        const index = config.faces[face].findIndex((b) => b.uid === uid);
        if (index >= 0) return { face, index, bloc: config.faces[face][index] };
    }
    return null;
}

function changementConfig(structure, groupe) {
    noterChangement(groupe);
    sauverBrouillon();
    if (structure) construirePanneau();
    else majIndicateurModifie();
    planifierApercu();
}

function majIndicateurModifie() {
    const titre = document.querySelector("#panneau .ib-section h3");
    if (titre) titre.innerHTML = etatMiseEnPage(estModifie());
    const modifie = estModifie();
    const enregistrer = document.getElementById("bouton-enregistrer-modele");
    if (enregistrer) enregistrer.disabled = tableAbsente || estFourni(modeleCourantId) || !modifie;
    const reinit = document.getElementById("bouton-reinitialiser");
    if (reinit) reinit.disabled = !modifie;
}

function brancherPanneau() {
    const panneau = document.getElementById("panneau");
    document.getElementById("select-modele").addEventListener("change", (e) => {
        if (estModifie() && !confirm("Vos changements non enregistrés seront perdus. Continuer ?")) { e.target.value = modeleCourantId; return; }
        chargerConfig(e.target.value);
    });
    document.getElementById("bouton-annuler-action").addEventListener("click", annulerAction);
    document.getElementById("bouton-refaire-action").addEventListener("click", refaireAction);
    const auClic = (id, action) => { const b = document.getElementById(id); if (b) b.addEventListener("click", action); };   // absents sur la mise en page standard
    auClic("bouton-enregistrer-modele", enregistrerModele);
    panneau.querySelectorAll("[data-onglet-panneau]").forEach((b) => b.addEventListener("click", () => choisirOnglet(b.dataset.ongletPanneau)));
    panneau.querySelectorAll("[data-poignee]").forEach((p) => p.addEventListener("pointerdown", demarrerGlisser));
    document.getElementById("bouton-enregistrer-sous").addEventListener("click", enregistrerSous);
    auClic("bouton-supprimer-modele", supprimerModele);
    document.getElementById("bouton-reinitialiser").addEventListener("click", () => chargerConfig(modeleCourantId));

    panneau.querySelectorAll("[data-style]").forEach((champ) => {
        champ.addEventListener(champ.type === "number" || champ.type === "text" ? "input" : "change", () => {
            const cle = champ.dataset.style;
            config.style[cle] = champ.type === "checkbox" ? champ.checked : champ.type === "number" ? Number(champ.value) : champ.value;
            changementConfig(cle === "palette", groupeDeSaisie(champ));   // la palette personnalisée affiche des sélecteurs de couleur en plus
        });
    });
    panneau.querySelectorAll("[data-couleur]").forEach((champ) => champ.addEventListener("input", () => {
        config.style.couleursPerso = { ...(config.style.couleursPerso || {}), [champ.dataset.couleur]: champ.value };
        changementConfig(false, "couleur:" + champ.dataset.couleur);
    }));
    panneau.querySelectorAll("[data-opt]").forEach((champ) => {
        champ.addEventListener(champ.type === "number" || champ.type === "text" || champ.tagName === "TEXTAREA" ? "input" : "change", () => {
            const t = trouverBloc(champ.dataset.uid);
            if (!t) return;
            t.bloc.options[champ.dataset.opt] = champ.type === "checkbox" ? champ.checked : champ.type === "number" ? Number(champ.value) : champ.value;
            changementConfig(false, groupeDeSaisie(champ));
        });
    });
    panneau.querySelectorAll("[data-image-uid]").forEach((champ) => champ.addEventListener("change", async () => {
        const t = trouverBloc(champ.dataset.imageUid);
        const fichier = champ.files && champ.files[0];
        if (!t || !fichier) return;
        try {
            t.bloc.options[champ.dataset.imageOpt] = await reduireImage(fichier, 1200);
        } catch (e) { alert("Cette image ne peut pas être lue."); return; }
        blocsOuverts.add(t.bloc.uid);
        changementConfig(true);
    }));
    panneau.querySelectorAll("[data-image-retirer]").forEach((b) => b.addEventListener("click", () => {
        const t = trouverBloc(b.dataset.imageRetirer);
        if (!t) return;
        t.bloc.options[b.dataset.imageOpt] = "";
        changementConfig(true);
    }));
    panneau.querySelectorAll("[data-opt-traque]").forEach((champ) => champ.addEventListener("change", () => {
        const t = trouverBloc(champ.dataset.uid);
        if (!t) return;
        t.bloc.options[champ.dataset.optTraque] = Array.from(panneau.querySelectorAll(`[data-uid="${champ.dataset.uid}"][data-opt-traque]:checked`)).map((c) => Number(c.value));
        changementConfig(false);
    }));
    panneau.querySelectorAll("[data-cadrer]").forEach((bouton) => bouton.addEventListener("click", () => {
        const uid = bouton.dataset.cadrer;
        const t = trouverBloc(uid);
        if (!t) return;
        if (cadrageEnCours === uid) {
            t.bloc.options.cadrage = figerCadrage(uid);
            changementConfig(false);
            return;
        }
        if (!activerCadrage(uid)) { alert("La carte n'est pas affichée (bloc désactivé, ou carte indisponible)."); return; }
        const premiere = cartesDuBloc(uid)[0];
        if (premiere) premiere.getContainer().scrollIntoView({ block: "center", behavior: "smooth" });
        majBoutonsCadrage();
    }));
    panneau.querySelectorAll("[data-auto]").forEach((bouton) => bouton.addEventListener("click", () => {
        const t = trouverBloc(bouton.dataset.auto);
        if (!t) return;
        t.bloc.options.cadrage = null;
        changementConfig(false);
    }));
    panneau.querySelectorAll("[data-general]").forEach((champ) => {
        champ.addEventListener(champ.type === "number" ? "input" : "change", () => {
            const t = trouverBloc(champ.dataset.uid);
            if (!t) return;
            t.bloc[champ.dataset.general] = champ.type === "number" ? Number(champ.value) : champ.value;
            changementConfig(champ.dataset.general === "taille", groupeDeSaisie(champ));
        });
    });
    panneau.querySelectorAll("[data-actif]").forEach((champ) => champ.addEventListener("change", () => {
        const t = trouverBloc(champ.dataset.actif);
        if (t) { t.bloc.actif = champ.checked; champ.closest(".ib-bloc-edit").classList.toggle("inactif", !champ.checked); changementConfig(false); }
    }));
    panneau.querySelectorAll("[data-ouvrir]").forEach((el) => el.addEventListener("click", () => {
        const uid = el.dataset.ouvrir;
        ouvrirBloc(blocsOuverts.has(uid) ? null : uid);
        const apercu = document.querySelector(`#racine [data-bloc-uid="${uid}"]`);
        if (apercu && blocsOuverts.has(uid) && window.innerWidth > 1000) apercu.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }));
    const deplacer = (uid, delta) => {
        const t = trouverBloc(uid);
        if (!t) return;
        const liste = config.faces[t.face];
        const cible = t.index + delta;
        if (cible < 0 || cible >= liste.length) return;
        [liste[t.index], liste[cible]] = [liste[cible], liste[t.index]];
        changementConfig(true);
    };
    panneau.querySelectorAll("[data-monter]").forEach((b) => b.addEventListener("click", () => deplacer(b.dataset.monter, -1)));
    panneau.querySelectorAll("[data-descendre]").forEach((b) => b.addEventListener("click", () => deplacer(b.dataset.descendre, 1)));
    panneau.querySelectorAll("[data-deplacer]").forEach((liste) => liste.addEventListener("change", () => placerBloc(liste.dataset.deplacer, liste.value, Infinity)));
    panneau.querySelectorAll("[data-supprimer]").forEach((b) => b.addEventListener("click", () => {
        const t = trouverBloc(b.dataset.supprimer);
        if (!t) return;
        config.faces[t.face].splice(t.index, 1);
        changementConfig(true);
    }));
    panneau.querySelectorAll("[data-une-carte-par-traque]").forEach((b) => b.addEventListener("click", () => {
        if (typeDoc === "livret") repartirCartesLivret(config); else uneCartePourChaqueTraque(config, b.dataset.uneCarteParTraque);
        changementConfig(true);
    }));
    panneau.querySelectorAll("[data-ajout]").forEach((d) => d.addEventListener("toggle", () => { if (d.open) d.scrollIntoView({ block: "nearest", behavior: "smooth" }); }));
    panneau.querySelectorAll("[data-ajouter]").forEach((b) => b.addEventListener("click", () => {
        const face = b.dataset.ajouter;
        const bloc = nouveauBloc(b.dataset.bloc);
        config.faces[face].push(bloc);
        blocsOuverts.clear();
        blocsOuverts.add(bloc.uid);
        changementConfig(true);
    }));
}

function choisirOnglet(onglet) {
    ongletPanneau = onglet;
    const panneau = document.getElementById("panneau");
    panneau.dataset.onglet = onglet;
    panneau.querySelectorAll("[data-onglet-panneau]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.ongletPanneau === onglet)));
    panneau.scrollTop = 0;
}

/** Ouvre les réglages d'un seul bloc à la fois (null : tout refermer) et l'entoure dans l'aperçu. */
function ouvrirBloc(uid) {
    blocsOuverts.clear();
    if (uid) blocsOuverts.add(uid);
    document.querySelectorAll("#panneau .ib-bloc-edit").forEach((e) => {
        e.classList.toggle("ouvert", e.dataset.uid === uid);
        e.querySelector(".nom").setAttribute("aria-expanded", String(e.dataset.uid === uid));
    });
    marquerBlocApercu();
}

function marquerBlocApercu() {
    document.querySelectorAll("#racine [data-bloc-uid]").forEach((e) => e.classList.toggle("ib-choisi", blocsOuverts.has(e.dataset.blocUid)));
}

/** Clic dans l'aperçu : ouvre les réglages du bloc cliqué. */
function clicApercu(e) {
    const bloc = e.target.closest("[data-bloc-uid]");
    if (!bloc || cadrageEnCours) return;
    if (ongletPanneau !== "contenu") choisirOnglet("contenu");
    ouvrirBloc(bloc.dataset.blocUid);
    const ligne = document.querySelector(`#panneau .ib-bloc-edit[data-uid="${bloc.dataset.blocUid}"]`);
    if (!ligne) return;
    const panneau = document.getElementById("panneau");
    if (window.innerWidth > 1000) {   // le panneau défile seul, sous sa barre fixe : la page ne bouge pas
        const haut = panneau.querySelector(".ib-tete").offsetHeight + 8;
        panneau.scrollTo({ top: panneau.scrollTop + ligne.getBoundingClientRect().top - panneau.getBoundingClientRect().top - haut, behavior: "smooth" });
    } else ligne.scrollIntoView({ block: "start", behavior: "smooth" });
}

/** Place un bloc sur une page, à un rang donné (compté sans le bloc déplacé). */
function placerBloc(uid, face, rang) {
    const t = trouverBloc(uid);
    if (!t) return;
    config.faces[t.face].splice(t.index, 1);
    config.faces[face].splice(Math.min(rang, config.faces[face].length), 0, t.bloc);
    changementConfig(true);
}

/** Glisser-déposer d'un bloc par sa poignée (souris ou doigt), d'une page à l'autre. */
function demarrerGlisser(e) {
    if (e.button) return;
    e.preventDefault();
    const poignee = e.currentTarget, uid = poignee.dataset.poignee;
    const panneau = document.getElementById("panneau");
    const ligne = poignee.closest(".ib-bloc-edit");
    const trait = document.createElement("div");
    trait.className = "ib-trait-depot";
    let cible = null, y = e.clientY, defile = null;
    ligne.classList.add("glisse");
    poignee.setPointerCapture(e.pointerId);

    const viser = () => {
        const sections = [...panneau.querySelectorAll("[data-page]")];
        const section = sections.find((s) => y <= s.getBoundingClientRect().bottom) || sections[sections.length - 1];
        const lignes = [...section.querySelectorAll(".ib-bloc-edit")].filter((l) => l !== ligne);
        const rang = lignes.findIndex((l) => { const r = l.getBoundingClientRect(); return y < r.top + r.height / 2; });
        cible = { face: section.dataset.page, rang: rang < 0 ? lignes.length : rang };
        section.insertBefore(trait, rang < 0 ? section.querySelector(".ib-ajout") : lignes[rang]);
    };
    const bouger = (ev) => { y = ev.clientY; viser(); };
    // près du haut ou du bas, le panneau défile tout seul
    defile = setInterval(() => {
        const r = panneau.getBoundingClientRect();
        const haut = Math.max(r.top, 0) + panneau.querySelector(".ib-tete").offsetHeight, bas = Math.min(r.bottom, window.innerHeight);
        const pas = y < haut + 20 ? -10 : y > bas - 40 ? 10 : 0;
        if (!pas || !cible) return;
        if (window.innerWidth > 1000) panneau.scrollTop += pas; else window.scrollBy(0, pas);
        viser();
    }, 16);
    const finir = (ev) => {
        clearInterval(defile);
        ["pointermove", "pointerup", "pointercancel"].forEach((n) => poignee.removeEventListener(n, n === "pointermove" ? bouger : finir));
        trait.remove();
        ligne.classList.remove("glisse");
        const t = trouverBloc(uid);
        if (ev.type === "pointerup" && cible && t && !(cible.face === t.face && cible.rang === t.index)) placerBloc(uid, cible.face, cible.rang);
    };
    poignee.addEventListener("pointermove", bouger);
    poignee.addEventListener("pointerup", finir);
    poignee.addEventListener("pointercancel", finir);
}

// ----------------------------------------------------------------------------
// Aperçu et impression
// ----------------------------------------------------------------------------

function planifierApercu() {
    clearTimeout(minuterieApercu);
    minuterieApercu = setTimeout(rendreApercu, 180);
}

function ajusterEchelle() {
    const boite = document.getElementById("apercu");
    const echelle = document.getElementById("echelle");
    if (!boite || !echelle) return;
    echelle.style.transform = "none";
    const largeurPage = echelle.offsetWidth;
    const facteur = Math.min(1, boite.clientWidth / largeurPage);
    echelle.style.transform = `scale(${facteur})`;
    boite.style.height = `${echelle.offsetHeight * facteur}px`;
}

/** Met à jour les boutons « Cadrer / Figer » selon l'état réel des cartes (retour à « Cadrer » après tout nouveau rendu). */
function majBoutonsCadrage() {
    document.querySelectorAll("#panneau .cadrage-ui").forEach((zone) => {
        const uid = zone.dataset.uid;
        const t = trouverBloc(uid);
        const actif = cadrageEnCours === uid;
        zone.querySelector("[data-cadrer]").textContent = actif ? "Figer le cadrage" : "Cadrer";
        zone.querySelector("[data-cadrer]").classList.toggle("bouton-principal", actif);
        zone.querySelector("[data-cadrer]").classList.toggle("bouton-secondaire", !actif);
        zone.querySelector(".cadrage-etat").textContent = actif ? "Déplacez et zoomez la carte, puis figez" : (t && t.bloc.options.cadrage ? "Cadrage figé" : "Cadrage automatique");
        zone.querySelector("[data-auto]").disabled = actif || !(t && t.bloc.options.cadrage);
    });
}

function rendreApercu() {
    terminerCadrage();
    const racine = document.getElementById("racine");
    const a = attributsRacine(config);
    racine.className = a.classes;
    racine.setAttribute("style", a.style);
    const legendes = {
        fiche: { recto: "Recto : page 1", verso: "Verso : page 2 (au dos)" },
        livret: { exterieur: "Extérieur : dos (page 4) à gauche, couverture (page 1) à droite", interieur: "Intérieur : page 2 à gauche, page 3 à droite (au dos de la même feuille)" },
    }[typeDoc];
    document.getElementById("echelle").style.width = typeDoc === "livret" ? "297mm" : "";
    racine.innerHTML = rendreDocument(config, ctx).map((f) =>
        `<div class="ib-legende-feuille ib-hors-impression">${legendes[f.nom]}</div>${f.html}`).join("");
    ajusterEchelle();
    attenteCartes = initialiserCartesImpression(racine, ctx);
    majBoutonsCadrage();
    marquerBlocApercu();
    racine.onclick = clicApercu;
    // après le chargement des polices : avec la police de secours, plus large, la page semblerait déborder
    requestAnimationFrame(async () => {
        await document.fonts.ready;
        const faces = detecterDebordements(racine);
        document.querySelectorAll("#panneau [data-page]").forEach((e) => e.classList.toggle("deborde", faces.includes(e.dataset.page)));
        const alerte = document.getElementById("alerte-debordement");
        alerte.style.display = faces.length ? "block" : "none";
        alerte.textContent = faces.length
            ? `Le ${faces.map((f) => FACES[f].toLowerCase()).join(" et le ")} dépasse la page (cadre rouge) : le bas serait coupé à l'impression. Retirez un bloc, réduisez le texte ou la hauteur des lignes.`
            : "";
        ajusterEchelle();
    });
}

/**
 * Recto-verso du livret : la plupart des imprimantes retournent la feuille sur le bord long, ce qui met l'intérieur
 * à l'envers sur une feuille en paysage. On le tourne donc de 180° à l'impression, sauf réglage « bord court ».
 */
function preparerRetournement() {
    const cle = "foret_livret_retournement";
    const select = document.getElementById("champ-retournement");
    document.getElementById("zone-retournement").style.display = "";
    select.value = lireStockage(cle) === "court" ? "court" : "long";
    const appliquer = () => document.body.classList.toggle("interieur-tourne", select.value === "long");
    select.addEventListener("change", () => { ecrireStockage(cle, select.value); appliquer(); });
    appliquer();
}

async function imprimer() {
    const bouton = document.getElementById("bouton-imprimer");
    bouton.disabled = true;
    const texte = bouton.textContent;
    bouton.textContent = "Chargement des cartes…";
    try {
        await Promise.race([attenteCartes, new Promise((r) => setTimeout(r, 10000))]);
    } finally {
        bouton.textContent = texte;
        bouton.disabled = false;
    }
    window.print();
}

// ----------------------------------------------------------------------------
// Annuler / rétablir (Ctrl+Z, Ctrl+Y)
// ----------------------------------------------------------------------------

/** Clé de regroupement d'une saisie au clavier : les frappes successives dans un même champ ne comptent que pour une action. */
function groupeDeSaisie(champ) {
    const texte = champ.tagName === "TEXTAREA" || champ.type === "text" || champ.type === "number";
    return texte ? `${champ.dataset.uid || ""}:${champ.dataset.opt || champ.dataset.style || champ.dataset.general || ""}` : undefined;
}

/** À appeler après chaque modification de la configuration : empile l'état précédent. */
function noterChangement(groupe) {
    const nouveau = JSON.stringify(config);
    if (nouveau === etatCourantJSON) return;
    const maintenant = Date.now();
    const regroupe = groupe && groupe === dernierGroupe && maintenant - dernierInstant < 2000;
    if (!regroupe) {
        pileAnnuler.push(etatCourantJSON);
        if (pileAnnuler.length > 100) pileAnnuler.shift();
    }
    pileRefaire = [];
    etatCourantJSON = nouveau;
    dernierGroupe = groupe || null;
    dernierInstant = maintenant;
    majBoutonsHistorique();
}

function majBoutonsHistorique() {
    const annuler = document.getElementById("bouton-annuler-action");
    const refaire = document.getElementById("bouton-refaire-action");
    if (annuler) annuler.disabled = pileAnnuler.length === 0;
    if (refaire) refaire.disabled = pileRefaire.length === 0;
}

function appliquerEtat(json) {
    terminerCadrage();
    config = JSON.parse(json);
    etatCourantJSON = json;
    dernierGroupe = null;
    sauverBrouillon();
    construirePanneau();
    rendreApercu();
}

function annulerAction() {
    if (pileAnnuler.length === 0) return;
    pileRefaire.push(etatCourantJSON);
    appliquerEtat(pileAnnuler.pop());
}

function refaireAction() {
    if (pileRefaire.length === 0) return;
    pileAnnuler.push(etatCourantJSON);
    appliquerEtat(pileRefaire.pop());
}

function raccourcisHistorique(e) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "")) return;   // dans un champ, Ctrl+Z annule la frappe
    const touche = e.key.toLowerCase();
    if (touche === "z" && !e.shiftKey) { e.preventDefault(); annulerAction(); }
    else if (touche === "y" || (touche === "z" && e.shiftKey)) { e.preventDefault(); refaireAction(); }
}
