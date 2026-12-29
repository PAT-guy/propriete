/**
 * Le terrain : équipements du domaine sur la carte, avec leur état, leur dernière vérification,
 * leurs photos et ce qu'il reste à faire.
 */

let equipementsCache = [];
let carteTerrain = null;
let coucheTerrain = null;
let carteSaisie = null;
let coucheSaisie = null;
let pointsSaisis = [];        // [[lat, lng], ...] : un seul pour un point
let equipementEnEdition = null;
let photosAjoutees = [];
let photosRetirees = [];
let carteCadree = false;
let limitesParcelles = null;

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/equipements.html");
    afficherBandeauDemoSiBesoin();
    if (!await colonneExiste("equipements", "id")) {
        document.getElementById("base-ancienne").hidden = false;
        document.getElementById("contenu-terrain").hidden = true;
        return;
    }

    const options = TYPES_EQUIPEMENT.map((t) => `<option>${t.nom}</option>`).join("");
    const etats = Object.entries(ETATS_EQUIPEMENT).map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    document.getElementById("filtre-type").insertAdjacentHTML("beforeend", options);
    document.getElementById("filtre-etat").insertAdjacentHTML("beforeend", etats);
    document.getElementById("champ-type-equipement").innerHTML = options;
    document.getElementById("champ-etat-equipement").innerHTML = etats;
    document.getElementById("formulaire-equipement").addEventListener("submit", enregistrerEquipement);
    document.getElementById("champ-type-equipement").addEventListener("change", changerType);
    document.getElementById("champ-photo-equipement").addEventListener("change", ajouterPhotos);
    document.getElementById("filtre-type").addEventListener("change", afficherTerrain);
    document.getElementById("filtre-etat").addEventListener("change", afficherTerrain);

    await initialiserCarteTerrain();
    await chargerEquipements();
    const demande = new URLSearchParams(window.location.search).get("id");
    if (demande) ouvrirEquipement(demande);
})();

async function initialiserCarteTerrain() {
    try {
        carteTerrain = L.map("carte-terrain").setView([46.6, 2.5], 6);
        brancherBoutonsFondCarte(carteTerrain, creerFondsCarteIGN(), "bouton-fond-plan", "bouton-fond-satellite");
        const { data } = await clientSupabase.from("parcelles").select();
        const contours = (data || []).filter((p) => (p.contour || []).length > 2)
            .map((p) => L.polygon(p.contour, { color: "#5a7d4a", weight: 1, fillOpacity: 0.06, interactive: false }).addTo(carteTerrain));
        limitesParcelles = contours.length ? L.featureGroup(contours).getBounds() : null;
        if (limitesParcelles) carteTerrain.fitBounds(limitesParcelles, { padding: [20, 20] });
        coucheTerrain = L.featureGroup().addTo(carteTerrain);
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
        carteTerrain = null;
        document.getElementById("carte-terrain").innerHTML = '<div class="message-alerte" style="margin:0;">Carte indisponible (connexion internet nécessaire).</div>';
    }
}

async function chargerEquipements() {
    const { data } = await clientSupabase.from("equipements").select().order("nom");
    equipementsCache = data || [];
    afficherTerrain();
}

/** La forme Leaflet d'un équipement : rond pour un point, trait ou surface sinon. */
function dessinEquipement(type, points, etat) {
    const t = typeEquipement(type);
    const couleur = etat === "bon" || !etat ? t.couleur : "#c92a2a";
    if (t.forme === "point" || points.length === 1) {
        return L.circleMarker(points[0], { radius: 9, color: "#fff", weight: 2, fillColor: couleur, fillOpacity: 1 });
    }
    const style = { color: couleur, weight: 4, dashArray: etat && etat !== "bon" ? "8 6" : null };
    return t.forme === "surface" && points.length > 2 ? L.polygon(points, { ...style, fillOpacity: 0.3 }) : L.polyline(points, style);
}

function pointsDe(equipement) {
    if ((equipement.forme || []).length) return equipement.forme;
    return equipement.lat === null || equipement.lat === undefined ? [] : [[equipement.lat, equipement.lng]];
}

function afficherTerrain() {
    const type = document.getElementById("filtre-type").value;
    const etat = document.getElementById("filtre-etat").value;
    const visibles = equipementsCache.filter((e) => (!type || e.type === type) && (!etat || e.etat === etat));

    if (carteTerrain) {
        coucheTerrain.clearLayers();
        visibles.filter((e) => pointsDe(e).length).forEach((e) => {
            const dessin = dessinEquipement(e.type, pointsDe(e), e.etat)
                .bindTooltip(echapper(`${e.nom} : ${ETATS_EQUIPEMENT[e.etat] || ""}`));
            dessin.on("click", () => ouvrirEquipement(e.id));
            coucheTerrain.addLayer(dessin);
        });
        if (!carteCadree && coucheTerrain.getLayers().length) {
            // le premier affichage montre les parcelles et tous les équipements
            const limites = coucheTerrain.getBounds();
            if (limitesParcelles) limites.extend(limitesParcelles);
            carteTerrain.fitBounds(limites, { maxZoom: 16, padding: [25, 25], animate: false });
            carteCadree = true;
        }
    }

    const corps = document.getElementById("corps-equipements");
    if (!visibles.length) {
        corps.innerHTML = `<tr><td colspan="6" style="text-align:center; color:#888;">${equipementsCache.length ? "Rien avec ce filtre" : "Aucun équipement. « Ajouter » pour placer votre premier mirador."}</td></tr>`;
        return;
    }
    const urgence = (e) => ({ interdit: 0, a_reparer: 1 }[e.etat] ?? 2);
    const jour = aujourdhuiISO();
    corps.innerHTML = [...visibles].sort((a, b) => urgence(a) - urgence(b)).map((e) => `
        <tr>
            <td data-etiquette="Nom"><strong>${echapper(e.nom)}</strong></td>
            <td data-etiquette="Type">${echapper(e.type)}</td>
            <td data-etiquette="État">${e.etat === "bon" ? ETATS_EQUIPEMENT.bon : `<span class="a-surveiller">${ETATS_EQUIPEMENT[e.etat] || ""}</span>`}</td>
            <td data-etiquette="Vérifié le">${dateFrancaise(e.date_verification)}</td>
            <td data-etiquette="Prochaine action">${echapper(e.prochaine_action)}${e.prochaine_action_date ? ` <span class="${e.prochaine_action_date < jour ? "a-surveiller" : ""}">${dateFrancaise(e.prochaine_action_date)}</span>` : ""}</td>
            <td data-etiquette="">
                <button class="bouton bouton-secondaire" data-clic="marquerVerifie('${e.id}')">Vérifié aujourd'hui</button>
                <button class="bouton bouton-secondaire" data-clic="ouvrirEquipement('${e.id}')">Modifier</button>
                <button class="bouton bouton-danger" data-clic="supprimerEquipement('${e.id}')">Supprimer</button>
            </td>
        </tr>`).join("");
}

async function marquerVerifie(id) {
    if (!await ecrireLigne("equipements", { date_verification: aujourdhuiISO() }, id)) return;
    await chargerEquipements();
}

async function supprimerEquipement(id) {
    const e = equipementsCache.find((x) => x.id === id);
    if (!e || !confirm(`Supprimer « ${e.nom} » et ses photos ?`)) return;
    await clientSupabase.from("equipement_photos").delete().eq("equipement_id", id);
    await clientSupabase.from("equipements").delete().eq("id", id);
    await chargerEquipements();
}

// ----------------------------------------------------------------------------
// Fiche d'un équipement
// ----------------------------------------------------------------------------

async function ouvrirEquipement(id) {
    const e = typeof id === "string" ? equipementsCache.find((x) => x.id === id) : null;
    equipementEnEdition = e ? e.id : null;
    photosAjoutees = [];
    photosRetirees = [];
    document.getElementById("formulaire-equipement").reset();
    document.getElementById("message-modale-equipement").innerHTML = "";
    document.getElementById("titre-modale-equipement").textContent = e ? e.nom : "Nouvel équipement";
    const champs = { type: e?.type || document.getElementById("filtre-type").value || "Mirador", nom: e?.nom, etat: e?.etat || "bon",
        verification: e?.date_verification, annee: e?.annee_pose, action: e?.prochaine_action, "date-action": e?.prochaine_action_date, notes: e?.notes };
    Object.entries(champs).forEach(([nom, valeur]) => { document.getElementById(`champ-${nom}-equipement`).value = valeur ?? ""; });
    pointsSaisis = e ? pointsDe(e).map((p) => [...p]) : [];
    document.getElementById("photos-equipement").innerHTML = "";
    ouvrirModale("modale-equipement");
    ouvrirCarteSaisie();
    changerType();

    if (e) {
        const { data } = await clientSupabase.from("equipement_photos").select().eq("equipement_id", e.id);
        if (equipementEnEdition === e.id) afficherPhotos(data || []);
    }
}

function ouvrirCarteSaisie() {
    try {
        if (!carteSaisie) {
            carteSaisie = L.map("carte-equipement").setView([46.6, 2.5], 6);
            brancherBoutonsFondCarte(carteSaisie, creerFondsCarteIGN(), "bouton-fond-plan-equipement", "bouton-fond-satellite-equipement");
            coucheSaisie = L.featureGroup().addTo(carteSaisie);
            carteSaisie.on("click", (ev) => ajouterSommet(ev.latlng.lat, ev.latlng.lng));
        }
        setTimeout(() => {
            carteSaisie.invalidateSize();
            if (pointsSaisis.length) carteSaisie.fitBounds(L.latLngBounds(pointsSaisis), { maxZoom: 17, padding: [30, 30] });
            else if (carteTerrain && carteCadree) carteSaisie.setView(carteTerrain.getCenter(), carteTerrain.getZoom());
            redessinerSaisie();
        }, 150);
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
        document.getElementById("carte-equipement").innerHTML = '<div class="message-alerte" style="margin:0;">Carte indisponible. L\'emplacement déjà enregistré est conservé.</div>';
    }
}

function formeChoisie() {
    return typeEquipement(document.getElementById("champ-type-equipement").value).forme;
}

function changerType() {
    const forme = formeChoisie();
    if (forme === "point" && pointsSaisis.length > 1) pointsSaisis = [pointsSaisis[0]];
    document.getElementById("aide-trace").textContent = forme === "point" ? "Emplacement : touchez la carte"
        : `${forme === "ligne" ? "Tracé" : "Contour"} : touchez la carte point après point`;
    redessinerSaisie();
}

function ajouterSommet(lat, lng) {
    if (formeChoisie() === "point") pointsSaisis = [[lat, lng]];
    else pointsSaisis.push([lat, lng]);
    redessinerSaisie();
}

function annulerDernierSommet() {
    pointsSaisis.pop();
    redessinerSaisie();
}

function redessinerSaisie() {
    if (!coucheSaisie) return;
    coucheSaisie.clearLayers();
    if (!pointsSaisis.length) return;
    const type = document.getElementById("champ-type-equipement").value;
    coucheSaisie.addLayer(dessinEquipement(type, pointsSaisis, "bon"));
    if (formeChoisie() !== "point") pointsSaisis.forEach((p) => coucheSaisie.addLayer(L.circleMarker(p, { radius: 4, interactive: false })));
}

function placerIci() {
    if (!navigator.geolocation) { alert("Cet appareil ne donne pas sa position."); return; }
    navigator.geolocation.getCurrentPosition((p) => {
        ajouterSommet(p.coords.latitude, p.coords.longitude);
        if (carteSaisie) carteSaisie.setView([p.coords.latitude, p.coords.longitude], 17);
    }, () => alert("Position introuvable : vérifiez que la localisation est autorisée."), { enableHighAccuracy: true, timeout: 15000 });
}

function afficherPhotos(existantes) {
    const zone = document.getElementById("photos-equipement");
    zone.dataset.existantes = "";
    zone.innerHTML = existantes.map((p) => `<figure data-photo="${p.id}"><img src="${echapper(p.image)}" alt="Photo">
        <button type="button" class="bouton bouton-danger" data-clic="retirerPhoto('${p.id}')">Retirer</button></figure>`).join("") + zone.innerHTML;
}

async function ajouterPhotos(evenement) {
    for (const fichier of evenement.target.files) {
        try {
            const image = await reduirePhoto(fichier);
            photosAjoutees.push(image);
            document.getElementById("photos-equipement").insertAdjacentHTML("beforeend", `<figure><img src="${image}" alt="Nouvelle photo"></figure>`);
        } catch (erreur) {
            alert(`Photo non ajoutée : ${erreur.message}.`);
        }
    }
    evenement.target.value = "";
}

function retirerPhoto(id) {
    photosRetirees.push(id);
    document.querySelector(`[data-photo="${id}"]`).remove();
}

async function enregistrerEquipement(evenement) {
    evenement.preventDefault();
    const lire = (nom) => document.getElementById(`champ-${nom}-equipement`).value.trim() || null;
    const forme = formeChoisie();
    const centre = pointsSaisis.length
        ? pointsSaisis.reduce(([a, b], [lat, lng]) => [a + lat / pointsSaisis.length, b + lng / pointsSaisis.length], [0, 0]) : [null, null];
    const valeurs = {
        type: lire("type"), nom: lire("nom"), etat: lire("etat"), date_verification: lire("verification"),
        annee_pose: nombreOuNull("champ-annee-equipement"), prochaine_action: lire("action"), prochaine_action_date: lire("date-action"),
        notes: lire("notes"), lat: centre[0], lng: centre[1], forme: forme === "point" ? null : pointsSaisis,
    };
    if (!valeurs.nom) {
        document.getElementById("message-modale-equipement").innerHTML = '<div class="message-alerte">Le nom est obligatoire.</div>';
        return;
    }
    let id = equipementEnEdition;
    if (id) {
        if (!await ecrireLigne("equipements", valeurs, id)) return;
    } else {
        const { data, error } = await clientSupabase.from("equipements").insert(valeurs).select().single();
        if (error) return;
        id = equipementEnEdition = data.id;
    }
    for (const photo of photosRetirees) await clientSupabase.from("equipement_photos").delete().eq("id", photo);
    photosRetirees = [];
    while (photosAjoutees.length) {
        if (!await ecrireLigne("equipement_photos", { equipement_id: id, image: photosAjoutees[0] })) return;
        photosAjoutees.shift();
    }
    fermerModale("modale-equipement");
    await chargerEquipements();
}
