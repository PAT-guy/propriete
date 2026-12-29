/**
 * Module Travaux forestiers : chantiers (avec carte des points à signaler)
 * et prestataires.
 */

let prestatairesCache = [];
let parcellesPourChantierCache = [];
let chantiersCache = [];
let complements = false;            // vente de bois : colonnes ajoutées après coup à la base
let parcelleDuRappel = null;        // chantier créé depuis « prochaine intervention » d'une parcelle
let chasseCache = { battues: [], traques: [], postes: [] };

let carteChantier = null;
let couchePointsChantier = null;
let coucheContourParcelleChantier = null;
let pointsInteretEnAttente = [];
let chantierEnEditionId = null;
let prestataireEnEditionId = null;

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/travaux.html");
    afficherBandeauDemoSiBesoin();

    complements = await montrerComplements();
    await chargerPrestataires();
    await chargerParcellesPourChantier();
    await chargerBattuesAVenir();
    await chargerChantiers();

    document.getElementById("formulaire-chantier").addEventListener("submit", enregistrerChantier);
    document.getElementById("formulaire-prestataire").addEventListener("submit", enregistrerPrestataire);
    document.getElementById("champ-filtre-statut").addEventListener("change", afficherChantiers);
    document.getElementById("champ-parcelle-chantier").addEventListener("change", afficherContourParcelleChantier);

    const demande = new URLSearchParams(window.location.search);
    if (demande.get("chantier")) ouvrirModificationChantier(demande.get("chantier"));
    if (demande.get("nouveau")) ouvrirChantierPourParcelle(demande.get("nouveau"));
})();

function onChangementOnglet(idOnglet) {
    if (idOnglet === "onglet-prestataires") chargerPrestataires();
    if (idOnglet === "onglet-chantiers") chargerChantiers();
}

// ----------------------------------------------------------------------------
// Prestataires
// ----------------------------------------------------------------------------

async function chargerPrestataires() {
    const { data } = await clientSupabase.from("prestataires").select().order("nom");
    prestatairesCache = data || [];
    remplirTableauPrestataires();
    remplirSelectionPrestataires();
}

function remplirTableauPrestataires() {
    const corps = document.getElementById("corps-tableau-prestataires");
    if (prestatairesCache.length === 0) {
        corps.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#888;">Aucun prestataire</td></tr>`;
        return;
    }
    corps.innerHTML = prestatairesCache.map((p) => `
        <tr>
            <td data-etiquette="Nom">${echapper(p.nom)}</td>
            <td data-etiquette="Spécialité">${echapper(p.specialite)}</td>
            <td data-etiquette="Contact">${echapper(p.contact)}</td>
            <td data-etiquette="Téléphone">${echapper(p.telephone)}</td>
            <td data-etiquette="">
                <button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="ouvrirModificationPrestataire('${p.id}')">Modifier</button>
                <button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerPrestataire('${p.id}')">Supprimer</button>
            </td>
        </tr>
    `).join("");
}

function remplirSelectionPrestataires() {
    document.getElementById("champ-prestataire-chantier").innerHTML =
        '<option value="">Non précisé</option>' +
        prestatairesCache.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join("");
}

function ouvrirCreationPrestataire() {
    prestataireEnEditionId = null;
    document.getElementById("titre-modale-prestataire").textContent = "Nouveau prestataire";
    document.getElementById("formulaire-prestataire").reset();
    document.getElementById("message-modale-prestataire").innerHTML = "";
    ouvrirModale("modale-prestataire");
}

function ouvrirModificationPrestataire(id) {
    const prestataire = prestatairesCache.find((p) => p.id === id);
    if (!prestataire) return;
    prestataireEnEditionId = id;
    document.getElementById("titre-modale-prestataire").textContent = "Modifier le prestataire";
    document.getElementById("message-modale-prestataire").innerHTML = "";
    document.getElementById("champ-nom-prestataire").value = prestataire.nom || "";
    document.getElementById("champ-specialite-prestataire").value = prestataire.specialite || "";
    document.getElementById("champ-contact-prestataire").value = prestataire.contact || "";
    document.getElementById("champ-telephone-prestataire").value = prestataire.telephone || "";
    ouvrirModale("modale-prestataire");
}

async function enregistrerPrestataire(evenement) {
    evenement.preventDefault();
    const nom = document.getElementById("champ-nom-prestataire").value.trim();
    if (!nom) {
        document.getElementById("message-modale-prestataire").innerHTML = '<div class="message-alerte">Le nom est obligatoire.</div>';
        return;
    }
    const valeurs = {
        nom,
        specialite: document.getElementById("champ-specialite-prestataire").value.trim() || null,
        contact: document.getElementById("champ-contact-prestataire").value.trim() || null,
        telephone: document.getElementById("champ-telephone-prestataire").value.trim() || null,
    };
    if (!await ecrireLigne("prestataires", valeurs, prestataireEnEditionId)) return;
    fermerModale("modale-prestataire");
    await chargerPrestataires();
}

async function supprimerPrestataire(id) {
    if (!confirm("Supprimer ce prestataire ?")) return;
    await clientSupabase.from("prestataires").delete().eq("id", id);
    await chargerPrestataires();
}

// ----------------------------------------------------------------------------
// Parcelles (pour le formulaire chantier) + carte des points à signaler
// ----------------------------------------------------------------------------

async function chargerParcellesPourChantier() {
    const { data } = await clientSupabase.from("parcelles").select().order("nom");
    parcellesPourChantierCache = data || [];
    document.getElementById("champ-parcelle-chantier").innerHTML =
        '<option value="">Non précisé</option>' +
        parcellesPourChantierCache.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join("");
}

function initialiserCarteChantierSiBesoin() {
    if (carteChantier) return;
    carteChantier = L.map("carte-chantier").setView([46.6, 2.5], 6);
    const fonds = creerFondsCarteIGN();
    brancherBoutonsFondCarte(carteChantier, fonds, "bouton-fond-plan-chantier", "bouton-fond-satellite-chantier");
    couchePointsChantier = L.featureGroup().addTo(carteChantier);
    coucheContourParcelleChantier = L.featureGroup().addTo(carteChantier);

    carteChantier.on("click", (evenement) => {
        const nom = prompt("Que signale ce point ? (ex : accès engins, dépôt de grumes)", "Accès engins");
        if (!nom) return;
        pointsInteretEnAttente.push({ nom, lat: evenement.latlng.lat, lng: evenement.latlng.lng });
        redessinerPointsInteret();
    });
}

function redessinerPointsInteret() {
    couchePointsChantier.clearLayers();
    pointsInteretEnAttente.forEach((point) => {
        couchePointsChantier.addLayer(L.marker([point.lat, point.lng]).bindPopup(echapper(point.nom)));
    });
    const liste = document.getElementById("liste-points-interet");
    if (pointsInteretEnAttente.length === 0) {
        liste.innerHTML = '<em style="color:#888;">Aucun point placé. Cliquez sur la carte pour en ajouter.</em>';
    } else {
        liste.innerHTML = pointsInteretEnAttente.map((p, i) =>
            `${echapper(p.nom)} <button type="button" class="bouton bouton-danger" style="padding:2px 6px; margin-left:6px;" data-clic="retirerPointInteret(${i})">×</button>`
        ).join("<br>");
    }
}

function retirerPointInteret(index) {
    pointsInteretEnAttente.splice(index, 1);
    redessinerPointsInteret();
}

function afficherContourParcelleChantier() {
    coucheContourParcelleChantier.clearLayers();
    const parcelle = parcellesPourChantierCache.find((p) => p.id === document.getElementById("champ-parcelle-chantier").value);
    if (!parcelle || !parcelle.contour) return;
    const polygone = L.polygon(parcelle.contour, { color: "#5a7d4a", weight: 2, fillOpacity: 0.15 });
    coucheContourParcelleChantier.addLayer(polygone);
    carteChantier.fitBounds(polygone.getBounds(), { maxZoom: 15, padding: [20, 20] });
}

// ----------------------------------------------------------------------------
// Chantiers
// ----------------------------------------------------------------------------

async function chargerBattuesAVenir() {
    const lire = async (table) => (await clientSupabase.from(table).select()).data || [];
    const [battues, traques, postes] = await Promise.all(["battues", "traques", "postes_traque"].map(lire));
    chasseCache = { battues: battues.filter((b) => !b.est_modele && b.date_battue && b.date_battue >= aujourdhuiISO())
        .sort((a, b) => a.date_battue.localeCompare(b.date_battue)), traques, postes };
}

/** En retard d'abord, puis en cours, puis planifiés du plus proche au plus lointain, enfin les terminés récents. */
function trierChantiers(chantiers) {
    const rang = (c) => (retardChantier(c) ? 0 : { "En cours": 1, "Planifié": 2, "Terminé": 3 }[c.statut] || 4);
    const debut = (c) => c.date_debut || "";
    return [...chantiers].sort((a, b) => rang(a) - rang(b)
        || (rang(a) < 3 ? (debut(a) || "9999").localeCompare(debut(b) || "9999") : debut(b).localeCompare(debut(a))));
}

async function chargerChantiers() {
    const { data } = await clientSupabase.from("chantiers").select();
    chantiersCache = trierChantiers(data || []);
    afficherChantiers();
    afficherCouts();
}

/** Coûts de chaque année, d'après la fin du chantier, à défaut son début. Les chantiers annulés ne comptent pas. */
function afficherCouts() {
    const annees = new Map();
    chantiersCache.filter((c) => c.statut !== "Annulé").forEach((c) => {
        const annee = String(c.date_fin_reelle || c.date_debut || c.date_fin_prevue || "").slice(0, 4) || "Sans date";
        const a = annees.get(annee) || { nombre: 0, prevu: 0, reel: 0, bois: 0, recette: 0 };
        a.nombre += 1;
        a.prevu += Number(c.cout_estime) || 0;
        a.reel += Number(c.cout_reel) || 0;
        a.bois += Number(c.volume_bois_m3) || 0;
        a.recette += Number(c.recette_bois) || 0;
        annees.set(annee, a);
    });
    const lignes = [...annees].sort(([a], [b]) => (a === "Sans date") - (b === "Sans date") || b.localeCompare(a));
    document.getElementById("couts-travaux").innerHTML = lignes.length ? `
        <div class="carte" style="margin-top:14px;"><h2 style="font-size:20px; margin-top:0;">Coûts par année</h2>
        <table class="tableau-donnees"><thead><tr><th>Année</th><th>Chantiers</th><th>Prévu</th><th>Dépensé</th>${complements ? "<th>Bois vendu</th><th>Recettes</th><th>Résultat</th>" : ""}</tr></thead><tbody>
        ${lignes.map(([annee, a]) => `<tr><td data-etiquette="Année"><strong>${annee}</strong></td><td data-etiquette="Chantiers">${a.nombre}</td>
            <td data-etiquette="Prévu">${euros(a.prevu)}</td><td data-etiquette="Dépensé">${euros(a.reel)}</td>
            ${complements ? `<td data-etiquette="Bois vendu">${a.bois.toLocaleString("fr-FR")} m³</td><td data-etiquette="Recettes">${euros(a.recette)}</td>
            <td data-etiquette="Résultat"><strong${a.recette < a.reel ? ' style="color:#a3442f;"' : ""}>${euros(a.recette - a.reel)}</strong></td>` : ""}</tr>`).join("")}
        </tbody></table></div>` : "";
}

function afficherChantiers() {
    const statutFiltre = document.getElementById("champ-filtre-statut").value;
    const visibles = chantiersCache.filter((c) => !statutFiltre || c.statut === statutFiltre);
    const corps = document.getElementById("corps-tableau-chantiers");
    if (visibles.length === 0) {
        corps.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#888;">Aucun chantier</td></tr>`;
        return;
    }

    corps.innerHTML = visibles.map((chantier) => {
        const parcelle = parcellesPourChantierCache.find((p) => p.id === chantier.parcelle_id);
        const debut = dateFrancaise(chantier.date_debut);
        const cout = chantier.cout_reel === null || chantier.cout_reel === undefined ? "" : euros(chantier.cout_reel);
        const retard = retardChantier(chantier);
        const battues = chasseCache.battues.filter((b) => chantiersPendantBattue(b, { ...chasseCache, chantiers: [chantier], parcelles: parcellesPourChantierCache }).length);
        return `
            <tr>
                <td data-etiquette="Titre"><strong>${echapper(chantier.titre)}</strong>
                    ${battues.length ? `<span class="a-surveiller">Battue pendant ce chantier : ${battues.map((b) => dateFrancaise(b.date_battue)).join(", ")}</span>` : ""}</td>
                <td data-etiquette="Type">${echapper(chantier.type_travaux)}</td>
                <td data-etiquette="Statut">${echapper(chantier.statut)}${retard ? `<span class="a-surveiller">${retard}</span>` : ""}</td>
                <td data-etiquette="Parcelle">${parcelle ? echapper(parcelle.nom) : ""}</td>
                <td data-etiquette="Début">${debut}</td>
                <td data-etiquette="Coût">${cout}</td>
                <td data-etiquette="">
                    <a class="bouton bouton-secondaire" style="padding:4px 8px;" href="../chantier-impression.html?id=${chantier.id}" target="_blank">Carte à imprimer</a>
                    <button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="ouvrirModificationChantier('${chantier.id}')">Modifier</button>
                    <button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerChantier('${chantier.id}')">Supprimer</button>
                </td>
            </tr>
        `;
    }).join("");
}

function ouvrirCreationChantier() {
    chantierEnEditionId = null;
    parcelleDuRappel = null;
    document.getElementById("titre-modale-chantier").textContent = "Nouveau chantier";
    document.getElementById("formulaire-chantier").reset();
    document.getElementById("message-modale-chantier").innerHTML = "";
    pointsInteretEnAttente = [];

    ouvrirModale("modale-chantier");
    try {
        initialiserCarteChantierSiBesoin();
        setTimeout(() => { carteChantier.invalidateSize(); redessinerPointsInteret(); }, 150);
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
        document.getElementById("carte-chantier").innerHTML =
            '<div class="message-alerte" style="margin:0;">Carte indisponible (connexion internet nécessaire). Les points déjà enregistrés sont conservés.</div>';
    }
}

/** La prochaine intervention notée sur une parcelle devient un chantier. */
function ouvrirChantierPourParcelle(id) {
    const parcelle = parcellesPourChantierCache.find((p) => p.id === id);
    if (!parcelle) return;
    ouvrirCreationChantier();
    parcelleDuRappel = id;
    const travail = parcelle.prochaine_intervention || "";
    const types = [...document.getElementById("champ-type-chantier").options].map((o) => o.value);
    document.getElementById("champ-titre-chantier").value = travail ? `${travail}, ${parcelle.nom}` : parcelle.nom;
    document.getElementById("champ-type-chantier").value = types.find((t) => travail.toLowerCase().includes(t.toLowerCase())) || "Autre";
    document.getElementById("champ-parcelle-chantier").value = id;
    document.getElementById("champ-date-debut-chantier").value = parcelle.prochaine_intervention_date || "";
}

function ouvrirModificationChantier(id) {
    const chantier = chantiersCache.find((c) => c.id === id);
    if (!chantier) return;
    chantierEnEditionId = id;
    parcelleDuRappel = null;

    document.getElementById("titre-modale-chantier").textContent = "Modifier le chantier";
    document.getElementById("message-modale-chantier").innerHTML = "";
    document.getElementById("champ-titre-chantier").value = chantier.titre || "";
    document.getElementById("champ-type-chantier").value = chantier.type_travaux || "Coupe";
    if (!document.getElementById("champ-type-chantier").value) document.getElementById("champ-type-chantier").value = "Autre";
    document.getElementById("champ-statut-chantier").value = chantier.statut || "Planifié";
    document.getElementById("champ-parcelle-chantier").value = chantier.parcelle_id || "";
    document.getElementById("champ-prestataire-chantier").value = chantier.prestataire_id || "";
    document.getElementById("champ-date-debut-chantier").value = chantier.date_debut || "";
    document.getElementById("champ-date-fin-chantier").value = chantier.date_fin_prevue || "";
    document.getElementById("champ-cout-estime-chantier").value = chantier.cout_estime ?? "";
    document.getElementById("champ-cout-reel-chantier").value = chantier.cout_reel ?? "";
    document.getElementById("champ-volume-chantier").value = chantier.volume_bois_m3 ?? "";
    document.getElementById("champ-recette-chantier").value = chantier.recette_bois ?? "";
    document.getElementById("champ-description-chantier").value = chantier.description || "";

    pointsInteretEnAttente = chantier.points_interet ? [...chantier.points_interet] : [];

    ouvrirModale("modale-chantier");
    try {
        initialiserCarteChantierSiBesoin();
        setTimeout(() => {
            carteChantier.invalidateSize();
            redessinerPointsInteret();
            afficherContourParcelleChantier();
        }, 150);
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
        document.getElementById("carte-chantier").innerHTML =
            '<div class="message-alerte" style="margin:0;">Carte indisponible (connexion internet nécessaire). Les points déjà enregistrés sont conservés.</div>';
    }
}

async function enregistrerChantier(evenement) {
    evenement.preventDefault();
    const titre = document.getElementById("champ-titre-chantier").value.trim();
    if (!titre) {
        document.getElementById("message-modale-chantier").innerHTML = '<div class="message-alerte">Le titre est obligatoire.</div>';
        return;
    }

    const statut = document.getElementById("champ-statut-chantier").value;
    const valeurs = {
        titre,
        type_travaux: document.getElementById("champ-type-chantier").value,
        statut,
        parcelle_id: document.getElementById("champ-parcelle-chantier").value || null,
        prestataire_id: document.getElementById("champ-prestataire-chantier").value || null,
        date_debut: document.getElementById("champ-date-debut-chantier").value || null,
        date_fin_prevue: document.getElementById("champ-date-fin-chantier").value || null,
        cout_estime: nombreOuNull("champ-cout-estime-chantier"),
        cout_reel: nombreOuNull("champ-cout-reel-chantier"),
        description: document.getElementById("champ-description-chantier").value.trim() || null,
        points_interet: pointsInteretEnAttente,
    };
    // La date de fin se pose au passage à « Terminé » et ne bouge plus ensuite.
    const avant = chantiersCache.find((c) => c.id === chantierEnEditionId);
    if (statut !== "Terminé") valeurs.date_fin_reelle = null;
    else if (!avant || avant.statut !== "Terminé" || !avant.date_fin_reelle) valeurs.date_fin_reelle = new Date().toLocaleDateString("sv-SE");

    if (complements) {
        valeurs.volume_bois_m3 = nombreOuNull("champ-volume-chantier");
        valeurs.recette_bois = nombreOuNull("champ-recette-chantier");
    }
    if (!await ecrireLigne("chantiers", valeurs, chantierEnEditionId)) return;
    if (parcelleDuRappel) {   // l'intervention est maintenant un chantier : le rappel n'a plus lieu d'être
        await ecrireLigne("parcelles", { prochaine_intervention: null, prochaine_intervention_date: null }, parcelleDuRappel);
        parcelleDuRappel = null;
        history.replaceState(null, "", "travaux.html");
    }

    fermerModale("modale-chantier");
    await chargerChantiers();
}

async function supprimerChantier(id) {
    if (!confirm("Supprimer ce chantier ?")) return;
    await clientSupabase.from("chantiers").delete().eq("id", id);
    await chargerChantiers();
}
