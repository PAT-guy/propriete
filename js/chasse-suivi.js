/**
 * Page Chasse : consignes signées, déclarations après la chasse et carte des animaux marqués.
 * Utilise les listes de chasse.js. Chaque partie reste cachée tant que la base n'a pas été mise à jour.
 */

let signaturesCache = null;       // null : base pas encore mise à jour
let reglageDeclaration = null;
let declarationsPossibles = false;
let animauxSaison = [];
let carteChasse = null;
let coucheChasse = null;

async function chargerSuiviChasse() {
    if (await colonneExiste("consignes_signees", "id")) {
        const { data } = await clientSupabase.from("consignes_signees").select();
        signaturesCache = data || [];
    }
    declarationsPossibles = await colonneExiste("prelevements", "declare_le");
    if (declarationsPossibles) reglageDeclaration = await lireReglageDeclaration();
    document.querySelectorAll("[data-signatures]").forEach((e) => { e.hidden = signaturesCache === null; });
    document.querySelectorAll("[data-declarations]").forEach((e) => { e.hidden = !declarationsPossibles; });
    document.querySelectorAll("[data-animaux]").forEach((e) => { e.hidden = !signaturesCache; });
}

// ----------------------------------------------------------------------------
// Consignes signées
// ----------------------------------------------------------------------------

function celluleSignature(chasseur) {
    if (signaturesCache === null) return "";
    const s = signaturesCache.find((x) => x.chasseur_id === chasseur.id && x.saison === saisonCourante());
    return `<td data-etiquette="Consignes">${s
        ? `Signées le ${dateFrancaise(s.date_signature)} <button type="button" class="bouton bouton-secondaire" data-clic="annulerSignature('${s.id}')">Annuler</button>`
        : `<button type="button" class="bouton bouton-secondaire" data-clic="noterSignature('${chasseur.id}')">Signées aujourd'hui</button>`}</td>`;
}

async function noterSignature(idChasseur) {
    const ligne = { chasseur_id: idChasseur, saison: saisonCourante(), date_signature: aujourdhuiISO() };
    const { data, error } = await clientSupabase.from("consignes_signees").insert(ligne).select().single();
    if (error) return;
    signaturesCache.push(data);
    remplirTableauChasseurs();
}

async function annulerSignature(id) {
    await clientSupabase.from("consignes_signees").delete().eq("id", id);
    signaturesCache = signaturesCache.filter((s) => s.id !== id);
    remplirTableauChasseurs();
}

// ----------------------------------------------------------------------------
// Déclarations après la chasse
// ----------------------------------------------------------------------------

function afficherDeclarations() {
    const zone = document.getElementById("zone-declarations");
    if (!zone || !declarationsPossibles) return;
    const attendues = declarationsAttendues(prelevementsCache, reglageDeclaration);
    const jour = aujourdhuiISO();
    zone.innerHTML = attendues.length ? `<ul class="alertes-battue">${attendues.map(({ prelevement: p, limite }) => `<li>
        <strong>À déclarer ${limite < jour ? "depuis" : "avant"} le ${dateFrancaise(limite)}</strong> :
        ${echapper(nomGibierDe(p, categoriesCache, especesCache))} du ${dateFrancaise(p.date_prelevement)}${p.bracelet ? ", bracelet " + echapper(p.bracelet) : ""}.
        <button type="button" class="bouton bouton-secondaire" data-clic="marquerDeclare('${p.id}')">Déclaré</button></li>`).join("")}</ul>` : "";

    document.getElementById("champ-delai-declaration").value = (reglageDeclaration && reglageDeclaration.heures) || "";
    const choisies = (reglageDeclaration && reglageDeclaration.categories) || [];
    document.getElementById("categories-declaration").innerHTML = categoriesCache.map((c) =>
        `<label><input type="checkbox" value="${c.id}" ${choisies.includes(c.id) ? "checked" : ""}> ${echapper(c.nom)}</label>`).join("");
}

async function marquerDeclare(id) {
    if (!await ecrireLigne("prelevements", { declare_le: aujourdhuiISO() }, id)) return;
    await rechargerPlanEtPrelevements();
}

async function enregistrerReglageDeclaration() {
    const heures = parseInt(document.getElementById("champ-delai-declaration").value, 10);
    const categories = [...document.querySelectorAll("#categories-declaration input:checked")].map((c) => c.value);
    const config = { heures: heures > 0 ? heures : null, categories, depuis: (reglageDeclaration && reglageDeclaration.depuis) || aujourdhuiISO() };
    const existant = reglageDeclaration && reglageDeclaration.id;
    if (!await ecrireLigne("modeles_impression", { type: "declaration", nom: "declaration", config }, existant)) return;
    reglageDeclaration = await lireReglageDeclaration();
    document.getElementById("message-declaration").textContent = "Réglage enregistré. Il porte sur les prélèvements à partir du " + dateFrancaise(config.depuis) + ".";
    afficherDeclarations();
}

// ----------------------------------------------------------------------------
// Carte des animaux de la saison
// ----------------------------------------------------------------------------

async function afficherCarteAnimaux() {
    const { data } = await clientSupabase.from("animaux").select();
    animauxSaison = (data || []).filter(deLaSaison);
    const resume = document.getElementById("resume-animaux");
    const parEtat = Object.entries(ETATS_ANIMAL).map(([v, e]) => ({ e, n: animauxSaison.filter((a) => a.etat === v).length })).filter((x) => x.n);
    resume.innerHTML = parEtat.map((x) => `<span><i class="pastille-etat" style="background:${x.e.couleur};"></i>${x.e.libelle} : ${x.n}</span>`).join("")
        || "Aucun animal marqué. Les repères se posent depuis la saisie rapide d'une battue.";
    try {
        if (!carteChasse) {
            carteChasse = L.map("carte-gibier").setView([46.6, 2.5], 6);
            brancherBoutonsFondCarte(carteChasse, creerFondsCarteIGN(), "bouton-fond-plan-gibier", "bouton-fond-satellite-gibier");
            coucheChasse = L.featureGroup().addTo(carteChasse);
        }
        carteChasse.invalidateSize();
        coucheChasse.clearLayers();
        animauxSaison.forEach((a) => L.circleMarker([a.lat, a.lng], { radius: 9, color: "#fff", weight: 2, fillColor: (ETATS_ANIMAL[a.etat] || {}).couleur, fillOpacity: 1 })
            .bindPopup(echapper(`${nomGibierDe(a, categoriesCache, especesCache)}, ${dateFrancaise(a.date_tir)} : ${(ETATS_ANIMAL[a.etat] || {}).libelle}`)).addTo(coucheChasse));
        if (animauxSaison.length) carteChasse.fitBounds(coucheChasse.getBounds(), { maxZoom: 16, padding: [30, 30] });
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
    }
}
