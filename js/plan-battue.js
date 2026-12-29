/**
 * Plan de battue : une grande carte pour toute la journée.
 *
 * Étape 1, on choisit un outil (point, ligne, courbe, polygone). Étape 2, on dessine
 * sur la carte. Étape 3, on décrit ce qu'on vient de tracer (poste, parking, accès,
 * mouvement, sens de la battue, zone...) et on le rattache à une traque.
 *
 * Données : chaque traque porte ses postes (postes_traque), ses parkings et accès
 * (listes de points) et ses tracés libres (traques.elements, voir dessin-carte.js).
 */

let equipementsCache = [];      // miradors abîmés signalés sur les postes
let battueCourante = null;
let chasseursCache = [];
const vehiculesConnus = new Set();
let parcellesCache = [];
let especesCache = [];
let postesChasseCache = [];
let traquesEtat = [];
let traqueActiveCle = null;
let compteurCle = 0;
let modifie = false;
let idsTraquesASupprimer = [];
let empreinteBase = null;          // état en base connu de cet éditeur, pour repérer une modification faite ailleurs
let idParCle = new Map();            // clé locale d'une traque -> identifiant en base (pour l'annulation)
let idsEnBase = new Set();          // identifiants des traques existant en base (pour l'annulation)
let pileAnnuler = [];
let pileRefaire = [];
let dernierGroupeAnnuler = null;
let dernierInstantAnnuler = 0;

let carte = null;
let coucheParcelles = null;
let coucheElements = null;
let coucheEdition = null;
let coucheApercu = null;
let coucheGps = null;

let outil = null;             // "point" | "ligne" | "courbe" | "polygone" | null
let pointsEnCours = [];
let positionSouris = null;
let edition = null;           // élément ouvert dans la fenêtre de description
let editionForme = null;      // élément dont on déplace les points

const AIDES_OUTIL = {
    point: "Outil Point : cliquez sur la carte pour placer un poste, un parking, un accès ou un autre repère. Échap pour arrêter.",
    ligne: "Outil Ligne : cliquez chaque angle du tracé. Double-clic ou « Terminer » pour finir.",
    courbe: "Outil Courbe : cliquez quelques points, la courbe lissée passe par chacun. Double-clic ou « Terminer » pour finir.",
    polygone: "Outil Polygone : cliquez chaque sommet. Cliquez sur le premier point, double-clic ou « Terminer » pour fermer la zone.",
};

const TYPES_POINT = {
    poste:   { libelle: "Poste" },
    parking: { libelle: "Parking" },
    acces:   { libelle: "Accès" },
    autre:   { libelle: "Autre" },   // enregistré avec les accès, marqué « autre »
};

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/battues.html");
    afficherBandeauDemoSiBesoin();

    const idBattue = new URLSearchParams(window.location.search).get("id");
    if (!idBattue) {
        document.getElementById("zone-chargement").textContent = "Aucune battue indiquée.";
        return;
    }

    const { data: battue } = await clientSupabase.from("battues").select().eq("id", idBattue).single();
    if (!battue) {
        document.getElementById("zone-chargement").textContent = "Battue introuvable.";
        return;
    }
    battueCourante = battue;

    const [chasseurs, parcelles, especes, postesChasse, traquesExistantes] = await Promise.all([
        clientSupabase.from("chasseurs").select().order("nom"),
        clientSupabase.from("parcelles").select().order("nom"),
        clientSupabase.from("especes_gibier").select().order("nom"),
        clientSupabase.from("postes_chasse").select().order("nom"),
        clientSupabase.from("traques").select().eq("battue_id", idBattue).order("numero"),
    ]);
    await chargerCategories();
    equipementsCache = (await clientSupabase.from("equipements").select()).data || [];
    try {
        const toutes = await clientSupabase.from("traques").select("vehicules");
        (toutes.data || []).forEach((r) => vehiculesDepuisTexte(r.vehicules).forEach((v) => v.nom && vehiculesConnus.add(v.nom)));
    } catch (e) { /* facultatif */ }
    chasseursCache = chasseurs.data || [];
    parcellesCache = parcelles.data || [];
    especesCache = especes.data || [];
    postesChasseCache = postesChasse.data || [];

    prepareEntete(battue);

    document.getElementById("zone-chargement").style.display = "none";
    document.getElementById("zone-contenu").style.display = "block";

    for (const t of traquesExistantes.data || []) {
        await ajouterTraqueDepuisDB(t);
    }
    try { empreinteBase = empreinte(await lireEnBase()); } catch (e) { empreinteBase = null; }

    // Un brouillon non enregistré pour cette battue (coupure réseau, fermeture accidentelle de l'onglet) :
    // on propose de le reprendre avant de continuer.
    const cleBrouillonCourant = cleBrouillonPlan(idBattue);
    const brouillon = lireStockage(cleBrouillonCourant);
    if (brouillon) {
        try {
            const etatBrouillon = JSON.parse(brouillon);
            const dateBrouillon = new Date(etatBrouillon.date).toLocaleString("fr-FR");
            if (confirm(`Un brouillon non enregistré du ${dateBrouillon} a été trouvé pour cette battue (coupure réseau ou fermeture imprévue probable). Le reprendre ?\n\n« Annuler » propose de le supprimer.`)) {
                traquesEtat = etatBrouillon.traques || [];
                traqueActiveCle = etatBrouillon.active || null;
                idsTraquesASupprimer = etatBrouillon.aSupprimer || [];
                idParCle = new Map(etatBrouillon.idParCle || []);
                // le brouillon est parti d'un état plus ancien : c'est à celui-là qu'il faut comparer
                if (etatBrouillon.base) empreinteBase = etatBrouillon.base;
                const idsPresents = new Set(traquesEtat.map((t) => t.id).filter(Boolean));
                idsEnBase.forEach((id) => { if (!idsPresents.has(id) && !idsTraquesASupprimer.includes(id)) idsTraquesASupprimer.push(id); });
                marquerModifie();
            } else if (confirm("Supprimer définitivement ce brouillon ?")) {
                effacerStockage(cleBrouillonCourant);
            }
        } catch (erreur) {
            effacerStockage(cleBrouillonCourant);
        }
    }

    if (traquesEtat.length === 0) nouvelleTraque();
    traqueActiveCle = traquesEtat.some((t) => t.cle === traqueActiveCle) ? traqueActiveCle : traquesEtat[0].cle;

    try {
        initialiserCarte();
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
        document.getElementById("carte-plan").innerHTML =
            '<div class="message-alerte" style="margin:0;">Carte indisponible (connexion internet nécessaire pour charger le fond de carte). Rien n\'est perdu : revenez quand vous avez du réseau.</div>';
        document.querySelectorAll("#outils-dessin .outil").forEach((b) => { b.disabled = true; });
        carte = null;
    }

    brancherEvenements();
    redessinerTout();
    if (carte) ajusterVue();
    if (traquesExistantes.data && traquesExistantes.data.length > 0) modifie = false;
})();

function prepareEntete(battue) {
    const titre = document.getElementById("titre-page");
    if (battue.est_modele) {
        titre.textContent = `Modèle de battue : ${battue.nom_modele || ""}`;
        // un modèle ne s'imprime pas et n'a pas de saisie
        document.getElementById("menu-imprimer").remove();
        document.getElementById("lien-saisie").remove();
        return;
    }
    const dateFormatee = new Date(battue.date_battue + "T00:00:00").toLocaleDateString("fr-FR");
    titre.textContent = `Plan de battue, ${dateFormatee}${battue.secteur ? ", " + battue.secteur : ""}`;
    document.getElementById("lien-saisie").href = `saisie.html?id=${battue.id}`;
    document.querySelectorAll(".lien-impression").forEach((a) => {
        a.href = `impression.html?id=${battue.id}&doc=${a.dataset.doc}`;
        a.addEventListener("click", (e) => {
            if (modifie && !confirm("Le plan a des modifications non enregistrées. Imprimer quand même la dernière version enregistrée ?")) e.preventDefault();
        });
    });
}

function nomAffichePersonne(personne) {
    return personne.prenom ? `${personne.prenom} ${personne.nom}` : personne.nom;
}

function nouvelleCle() {
    compteurCle += 1;
    return `k${compteurCle}`;
}

function saisonPourDate(dateStr) {
    const d = new Date(dateStr);
    const annee = d.getFullYear();
    return d.getMonth() + 1 >= 7 ? `${annee}-${annee + 1}` : `${annee - 1}-${annee}`;
}

function marquerModifie() {
    modifie = true;
    sauvegarderBrouillon();
}

window.addEventListener("beforeunload", (e) => {
    if (modifie) { e.preventDefault(); e.returnValue = ""; }
});

// ----------------------------------------------------------------------------
// Brouillon local : une copie du plan en cours de modification, gardée dans ce navigateur.
// Sert de filet quand le réseau manque (terrain) ou que la page se ferme avant l'enregistrement :
// sans lui, du travail fait sur la carte (par exemple des points pris au GPS) peut disparaître sans recours.
// ----------------------------------------------------------------------------

function lireStockage(cle) { try { return localStorage.getItem(cle); } catch (e) { return null; } }
function ecrireStockage(cle, valeur) { try { localStorage.setItem(cle, valeur); } catch (e) { /* stockage indisponible */ } }
function effacerStockage(cle) { try { localStorage.removeItem(cle); } catch (e) { /* stockage indisponible */ } }

function cleBrouillonPlan(idBattue) {
    return `foret_brouillon_plan_${idBattue}`;
}

function sauvegarderBrouillon() {
    if (!battueCourante) return;
    ecrireStockage(cleBrouillonPlan(battueCourante.id), JSON.stringify({
        date: new Date().toISOString(),
        traques: traquesEtat, active: traqueActiveCle, aSupprimer: idsTraquesASupprimer,
        idParCle: Array.from(idParCle.entries()), base: empreinteBase,
    }));
}

function effacerBrouillon() {
    if (battueCourante) effacerStockage(cleBrouillonPlan(battueCourante.id));
}

// ----------------------------------------------------------------------------
// Traques (état en mémoire)
// ----------------------------------------------------------------------------

function nouvelEtatTraque() {
    const numero = traquesEtat.reduce((max, t) => Math.max(max, t.numero), 0) + 1;
    return {
        cle: nouvelleCle(), id: null, numero, nom: null, parcelle_id: null, notes: null,
        conducteur: null, chef_de_ligne: null, vehicules: null, plan_jour: null,
        elements: [], parkings: [], acces: [], postes: [],
    };
}

function nouvelleTraque() {
    const etat = nouvelEtatTraque();
    // la nouvelle traque garde la parcelle de la battue, ou celle de la dernière traque
    const derniere = traquesEtat[traquesEtat.length - 1];
    etat.parcelle_id = (battueCourante && battueCourante.parcelle_id) || (derniere && derniere.parcelle_id) || null;
    traquesEtat.push(etat);
    return etat;
}

async function ajouterTraqueDepuisDB(ligne) {
    const etat = nouvelEtatTraque();
    etat.id = ligne.id;
    idsEnBase.add(ligne.id);
    idParCle.set(etat.cle, ligne.id);
    etat.numero = ligne.numero;
    etat.nom = ligne.nom;
    etat.parcelle_id = ligne.parcelle_id;
    etat.notes = ligne.notes;
    etat.conducteur = ligne.conducteur;
    etat.chef_de_ligne = ligne.chef_de_ligne;
    etat.vehicules = ligne.vehicules;
    etat.plan_jour = ligne.plan_jour || null;
    etat.elements = elementsDeTraque(ligne).map((e) => ({ ...e, cle: nouvelleCle() }));
    etat.parkings = (ligne.parkings || []).map((p) => ({ ...p, cle: nouvelleCle() }));
    etat.acces = (ligne.acces || []).map((a) => ({ ...a, cle: nouvelleCle() }));
    const { data: postes } = await clientSupabase.from("postes_traque").select().eq("traque_id", ligne.id);
    etat.postes = trierPostesParNom(postes).map((p) => ({
        cle: nouvelleCle(), id: p.id, poste_id: p.poste_id, nom: p.nom, lat: p.lat, lng: p.lng, chasseur_id: p.chasseur_id,
    }));
    traquesEtat.push(etat);
}

function traqueActive() {
    return traquesEtat.find((t) => t.cle === traqueActiveCle) || traquesEtat[0];
}

function libelleTraque(t) {
    if (t.nom) return t.nom;
    const rang = traquesEtat.indexOf(t);
    return `Traque ${rang >= 0 ? rang + 1 : t.numero}`;
}

// ----------------------------------------------------------------------------
// Carte et événements
// ----------------------------------------------------------------------------

function initialiserCarte() {
    carte = L.map("carte-plan", { doubleClickZoom: true }).setView([46.6, 2.5], 6);
    const fonds = creerFondsCarteIGN();
    brancherBoutonsFondCarte(carte, fonds, "bouton-fond-plan", "bouton-fond-satellite");
    coucheParcelles = L.featureGroup().addTo(carte);
    coucheElements = L.featureGroup().addTo(carte);
    coucheApercu = L.featureGroup().addTo(carte);
    coucheGps = L.featureGroup().addTo(carte);
    coucheEdition = L.featureGroup().addTo(carte);

    carte.on("click", (e) => clicCarte(e.latlng));
    carte.on("dblclick", () => { if (outil && outil !== "point") terminerDessin(); });
    carte.on("mousemove", (e) => {
        if (!outil || outil === "point" || pointsEnCours.length === 0) return;
        positionSouris = [e.latlng.lat, e.latlng.lng];
        redessinerApercu();
    });
    setTimeout(() => carte.invalidateSize(), 150);
}

function brancherEvenements() {
    document.querySelectorAll("#outils-dessin .outil").forEach((bouton) => {
        bouton.addEventListener("click", () => choisirOutil(bouton.dataset.outil));
    });
    document.getElementById("bouton-partager-plan").addEventListener("click", ouvrirPartagePlan);
    document.getElementById("bouton-lien-consultation").addEventListener("click", ouvrirLienConsultation);
    document.getElementById("bouton-regenerer-lien-consultation").addEventListener("click", regenererLienConsultation);
    document.getElementById("bouton-ma-position").addEventListener("click", utiliserMaPosition);
    document.getElementById("bouton-terminer-dessin").addEventListener("click", terminerDessin);
    document.getElementById("bouton-annuler-point").addEventListener("click", annulerDernierPoint);
    document.getElementById("bouton-abandonner-dessin").addEventListener("click", abandonnerDessin);
    document.getElementById("bouton-fin-edition-forme").addEventListener("click", terminerEditionForme);
    document.getElementById("bouton-enregistrer-plan").addEventListener("click", enregistrerPlan);
    document.getElementById("bouton-versions").addEventListener("click", ouvrirVersions);
    document.getElementById("bouton-creer-version").addEventListener("click", creerVersion);
    document.getElementById("bouton-annuler-action").addEventListener("click", annulerAction);
    document.getElementById("bouton-refaire-action").addEventListener("click", refaireAction);
    document.getElementById("bouton-traque-existante").addEventListener("click", ouvrirTraquesExistantes);
    document.getElementById("bouton-reprendre-traques").addEventListener("click", reprendreTraquesChoisies);
    document.getElementById("recherche-traques").addEventListener("input", afficherTraquesExistantes);
    document.getElementById("bouton-ajouter-traque").addEventListener("click", () => {
        memoriser();
        const t = nouvelleTraque();
        traqueActiveCle = t.cle;
        marquerModifie();
        redessinerTout();
    });
    document.getElementById("formulaire-element").addEventListener("submit", validerElement);
    document.getElementById("bouton-annuler-element").addEventListener("click", fermerElementSansValider);
    document.getElementById("bouton-supprimer-element").addEventListener("click", supprimerElementEnEdition);
    document.getElementById("bouton-modifier-forme").addEventListener("click", () => {
        const element = edition && edition.item;
        fermerModale("modale-element");
        edition = null;
        if (element) demarrerEditionForme(element);
    });
    document.getElementById("bouton-inverser-element").addEventListener("click", () => {
        if (edition && edition.points) edition.points = edition.points.slice().reverse();
        document.getElementById("message-modale-element").innerHTML = '<div class="message-info">Sens inversé.</div>';
    });
    document.addEventListener("keydown", (e) => {
        const enSaisie = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || "");
        if (enSaisie) return;
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
            const touche = e.key.toLowerCase();
            if (touche === "z" && !e.shiftKey) { e.preventDefault(); annulerAction(); return; }
            if (touche === "y" || (touche === "z" && e.shiftKey)) { e.preventDefault(); refaireAction(); return; }
        }
        if (e.key === "Escape") { if (editionForme) terminerEditionForme(); else abandonnerDessin(); }
        if (e.key === "Enter" && outil && outil !== "point") terminerDessin();
        if (e.key === "Backspace" && outil && pointsEnCours.length) { e.preventDefault(); annulerDernierPoint(); }
    });
}

function majEtape(numero) {
    [1, 2, 3].forEach((n) => {
        const li = document.getElementById(`etape-${n}`);
        li.classList.toggle("actif", n === numero);
        li.classList.toggle("fait", n < numero);
    });
}

function definirAide(texte) {
    document.getElementById("texte-aide").textContent = texte;
}

// ----------------------------------------------------------------------------
// Dessin
// ----------------------------------------------------------------------------

function choisirOutil(nom) {
    if (!carte) return;
    if (editionForme) terminerEditionForme();
    if (outil === nom) { abandonnerDessin(); return; }
    outil = nom;
    pointsEnCours = [];
    positionSouris = null;
    coucheApercu.clearLayers();
    document.querySelectorAll("#outils-dessin .outil").forEach((b) => b.classList.toggle("actif", b.dataset.outil === nom));
    document.getElementById("carte-plan").classList.add("dessin-actif");
    carte.doubleClickZoom.disable();
    document.getElementById("actions-dessin").style.display = nom === "point" ? "none" : "";
    definirAide(AIDES_OUTIL[nom]);
    majEtape(2);
}

function quitterOutil() {
    outil = null;
    pointsEnCours = [];
    majBoutonsHistorique();
    positionSouris = null;
    if (carte) {
        coucheApercu.clearLayers();
        carte.doubleClickZoom.enable();
    }
    document.querySelectorAll("#outils-dessin .outil").forEach((b) => b.classList.remove("actif"));
    document.getElementById("carte-plan").classList.remove("dessin-actif");
    document.getElementById("actions-dessin").style.display = "none";
    definirAide("Choisissez un outil ci-dessus pour dessiner. Cliquez sur un élément déjà dessiné pour le modifier.");
    majEtape(1);
}

function abandonnerDessin() {
    if (outil) quitterOutil();
}

function distancePixels(a, b) {
    const pa = carte.latLngToContainerPoint(a);
    const pb = carte.latLngToContainerPoint(b);
    return pa.distanceTo(pb);
}

function clicCarte(latlng, depuisGps = false) {
    if (!outil || editionForme) return;
    const point = [latlng.lat, latlng.lng];
    if (outil === "point") {
        ouvrirDescription({ nouveau: true, forme: "point", points: [point] });
        return;
    }
    const dernier = pointsEnCours[pointsEnCours.length - 1];
    if (!depuisGps && dernier && distancePixels(dernier, latlng) < 5) return;   // 2e clic d'un double-clic
    if (!depuisGps && outil === "polygone" && pointsEnCours.length >= 3 && distancePixels(pointsEnCours[0], latlng) < 12) {
        terminerDessin();
        return;
    }
    pointsEnCours.push(point);
    redessinerApercu();
}

// Lien de consultation (lecture seule, sans connexion) : voir pages/consultation.html.
function nouvelIdentifiant() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
    });
}

function adresseConsultation() {
    const base = new URL("consultation.html", window.location.href);
    return `${base.origin}${base.pathname}?${DEMO_VITRINE ? "demo=1&" : ""}battue=${battueCourante.id}&jeton=${battueCourante.jeton_lecture}`;
}

async function ouvrirLienConsultation() {
    document.getElementById("message-lien-consultation").textContent = "";
    if (!battueCourante.jeton_lecture) {
        // Battue créée avant l'existence de ce lien : on lui en attribue un maintenant.
        const jeton = nouvelIdentifiant();
        await clientSupabase.from("battues").update({ jeton_lecture: jeton }).eq("id", battueCourante.id);
        battueCourante.jeton_lecture = jeton;
    }
    document.getElementById("champ-lien-consultation").value = adresseConsultation();
    document.getElementById("bouton-copier-lien-consultation").onclick = async () => {
        const champ = document.getElementById("champ-lien-consultation");
        const message = document.getElementById("message-lien-consultation");
        try { await navigator.clipboard.writeText(champ.value); message.textContent = "Lien copié : partage-le aux chasseurs concernés."; }
        catch (e) { champ.focus(); champ.select(); message.textContent = "Sélectionnez le lien et copiez-le (appui long, puis Copier)."; }
    };
    ouvrirModale("modale-lien-consultation");
}

async function regenererLienConsultation() {
    if (!confirm("L'ancien lien de consultation cessera de fonctionner immédiatement. Continuer ?")) return;
    const nouveauJeton = nouvelIdentifiant();
    const { error } = await clientSupabase.from("battues").update({ jeton_lecture: nouveauJeton }).eq("id", battueCourante.id);
    const message = document.getElementById("message-lien-consultation");
    if (error) { message.textContent = "Impossible de générer un nouveau lien : " + error.message; return; }
    battueCourante.jeton_lecture = nouveauJeton;
    document.getElementById("champ-lien-consultation").value = adresseConsultation();
    message.textContent = "Nouveau lien généré : l'ancien ne fonctionne plus.";
}

// Envoi de la battue (plan compris) à un autre appareil, par lien ou par fichier (voir echange.js).
let paquetPartage = null;

async function ouvrirPartagePlan() {
    const message = document.getElementById("message-partage-plan");
    message.textContent = "";
    ouvrirModale("modale-partage-plan");
    document.getElementById("resume-partage-plan").textContent = "Préparation…";
    try {
        if (modifie) await enregistrerPlan();
        const idBattue = new URLSearchParams(window.location.search).get("id");
        const [battue, chasseurs, traques, prelevements] = await Promise.all([
            clientSupabase.from("battues").select().eq("id", idBattue).single(),
            clientSupabase.from("chasseurs").select(),
            clientSupabase.from("traques").select().eq("battue_id", idBattue).order("numero"),
            clientSupabase.from("prelevements").select().eq("battue_id", idBattue),
        ]);
        const listeTraques = traques.data || [];
        const postes = listeTraques.length ? (await clientSupabase.from("postes_traque").select().in("traque_id", listeTraques.map((t) => t.id))).data || [] : [];
        const categories = (await clientSupabase.from("categories_chasse").select()).data || [];
        paquetPartage = construirePaquet({ battue: battue.data, chasseurs: chasseurs.data || [], traques: listeTraques, postes, prelevements: prelevements.data || [] }, categories, true);
        const code = await encoderPaquet(paquetPartage);
        const lien = adresseEchange(code);
        document.getElementById("champ-lien-partage-plan").value = lien;
        document.getElementById("resume-partage-plan").innerHTML = `${accorder(listeTraques.length, "traque")}, ${accorder(postes.length, "poste")}, ${accorder(paquetPartage.prelevements.length, "prélèvement")}.`;
        const taille = document.getElementById("taille-partage-plan");
        const long = lien.length > LIMITE_LIEN_CONFORTABLE;
        taille.textContent = `Lien de ${lien.length} caractères.` + (long ? " C'est long : une messagerie peut le couper. Préfère « Partager le fichier »." : "");
        taille.style.color = long ? "#a3442f" : "#6b6b60";
    } catch (e) {
        document.getElementById("resume-partage-plan").textContent = "Impossible de préparer l'envoi : " + (e.message || e);
        return;
    }
    document.getElementById("bouton-copier-lien-plan").onclick = async () => {
        const champ = document.getElementById("champ-lien-partage-plan");
        try { await navigator.clipboard.writeText(champ.value); message.textContent = "Lien copié : collez-le dans un message."; }
        catch (e) { champ.focus(); champ.select(); message.textContent = "Sélectionnez le lien et copiez-le (appui long, puis Copier)."; }
    };
    const fichier = () => new File([JSON.stringify(paquetPartage)], `foret-echange-${paquetPartage.battue.date_battue}.json`, { type: "application/json" });
    document.getElementById("bouton-partager-fichier-plan").onclick = async () => {
        const f = fichier();
        if (navigator.canShare && navigator.canShare({ files: [f] })) {
            try { await navigator.share({ files: [f], title: "Battue " + paquetPartage.battue.date_battue }); } catch (e) { /* partage annulé */ }
        } else {
            message.textContent = "Le partage de fichier n'est pas disponible ici : utilisez « Enregistrer un fichier ».";
        }
    };
    document.getElementById("bouton-telecharger-plan").onclick = () => {
        const f = fichier();
        const a = document.createElement("a");
        a.href = URL.createObjectURL(f); a.download = f.name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        message.textContent = "Fichier enregistré : envoyez-le, puis ouvrez-le dans « Importer d'un autre appareil » sur l'autre appareil.";
    };
}

// Position GPS : place le point (ou le sommet du tracé en cours) là où l'on se trouve.
// Sans outil actif, centre simplement la carte et montre la précision.
function utiliserMaPosition() {
    if (!carte) return;
    if (!navigator.geolocation) {
        definirAide("Ce navigateur ne sait pas donner la position GPS.");
        return;
    }
    const bouton = document.getElementById("bouton-ma-position");
    bouton.disabled = true;
    definirAide("Recherche de votre position GPS, patientez quelques secondes en terrain dégagé.");
    navigator.geolocation.getCurrentPosition((pos) => {
        bouton.disabled = false;
        const latlng = L.latLng(pos.coords.latitude, pos.coords.longitude);
        const precision = Math.round(pos.coords.accuracy);
        coucheGps.clearLayers();
        coucheGps.addLayer(L.circle(latlng, { radius: pos.coords.accuracy, color: "#1a73e8", weight: 1, fillOpacity: 0.12, interactive: false }));
        coucheGps.addLayer(L.circleMarker(latlng, { radius: 6, color: "#fff", weight: 2, fillColor: "#1a73e8", fillOpacity: 1, interactive: false }));
        carte.setView(latlng, Math.max(carte.getZoom(), 18));
        if (!outil || editionForme) {
            definirAide(`Position trouvée, précision d'environ ${precision} m. Choisissez un outil puis cliquez sur « Ma position » pour y placer un point.`);
            return;
        }
        if (precision > 25 && !confirm(`La précision GPS n'est que de ${precision} m. Placer quand même le point ici ?`)) {
            definirAide(AIDES_OUTIL[outil]);
            return;
        }
        clicCarte(latlng, true);
        if (outil && outil !== "point") definirAide(`Sommet ajouté à votre position (précision ${precision} m). ${AIDES_OUTIL[outil]}`);
    }, (erreur) => {
        bouton.disabled = false;
        const motifs = { 1: "Autorisation refusée : activez la localisation pour ce site dans le navigateur.", 2: "Position indisponible (pas de signal).", 3: "Délai dépassé, réessayez en terrain dégagé." };
        definirAide(motifs[erreur.code] || "Position impossible à obtenir.");
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
}

function annulerDernierPoint() {
    pointsEnCours.pop();
    redessinerApercu();
}

function redessinerApercu() {
    majBoutonsHistorique();
    coucheApercu.clearLayers();
    if (pointsEnCours.length === 0) return;
    const avecSouris = positionSouris ? [...pointsEnCours, positionSouris] : pointsEnCours;
    const style = { color: "#222", weight: 3, dashArray: "4 6" };
    if (outil === "polygone" && avecSouris.length >= 3) {
        coucheApercu.addLayer(L.polygon(avecSouris, { ...style, fillOpacity: 0.1 }));
    } else if (avecSouris.length >= 2) {
        const trace = outil === "courbe" ? lisserPoints(avecSouris) : avecSouris;
        coucheApercu.addLayer(L.polyline(trace, style));
    }
    pointsEnCours.forEach((p, i) => {
        coucheApercu.addLayer(L.circleMarker(p, {
            radius: i === 0 && outil === "polygone" ? 7 : 5, color: "#222", weight: 2,
            fillColor: i === 0 ? "#f5c542" : "#fff", fillOpacity: 1, interactive: false,
        }));
    });
}

function terminerDessin() {
    if (!outil || outil === "point") return;
    const minimum = outil === "polygone" ? 3 : 2;
    if (pointsEnCours.length < minimum) {
        definirAide(`Il faut au moins ${minimum} points. ${AIDES_OUTIL[outil]}`);
        return;
    }
    const forme = outil;
    const points = pointsEnCours.slice();
    coucheApercu.clearLayers();
    pointsEnCours = [];
    positionSouris = null;
    ouvrirDescription({ nouveau: true, forme, points });
}

// ----------------------------------------------------------------------------
// Étape 3 : description de l'élément (fenêtre)
// ----------------------------------------------------------------------------

/** Retrouve un élément (poste, parking, accès ou tracé) et sa traque à partir de sa clé. */
function trouverItem(cle) {
    for (const t of traquesEtat) {
        for (const [categorie, liste] of [["poste", t.postes], ["parking", t.parkings], ["acces", t.acces], ["element", t.elements]]) {
            const item = liste.find((x) => x.cle === cle);
            if (item) return { traque: t, categorie, liste, item };
        }
    }
    return null;
}

function ouvrirDescriptionItem(cle) {
    const trouve = trouverItem(cle);
    if (!trouve) return;
    const { traque, categorie, item } = trouve;
    const forme = categorie === "element" ? item.forme : "point";
    const type = categorie === "element" ? item.type : categorie === "acces" && item.autre ? "autre" : categorie;
    const points = categorie === "element" ? item.points.map((p) => [...p]) : [[item.lat, item.lng]];
    ouvrirDescription({ nouveau: false, item, categorie, forme, type, points, traque, ancienneTraque: traque });
}

function ouvrirDescription(contexte) {
    edition = contexte;
    majEtape(3);
    const traque = contexte.traque || traqueActive();
    const forme = contexte.forme;
    const choix = forme === "point" ? Object.keys(TYPES_POINT) : typesPourForme(forme);
    const typeInitial = contexte.type || choix[0];

    document.getElementById("titre-modale-element").textContent = contexte.nouveau ? "Décrire ce que vous venez de tracer" : "Modifier cet élément";
    document.getElementById("message-modale-element").innerHTML = "";
    document.getElementById("choix-type").innerHTML = choix.map((cle) => {
        const libelle = (forme === "point" ? TYPES_POINT : TYPES_ELEMENT)[cle].libelle;
        return `<label><input type="radio" name="type-element" value="${cle}" ${cle === typeInitial ? "checked" : ""}>${libelle}</label>`;
    }).join("");
    document.querySelectorAll('input[name="type-element"]').forEach((r) => r.addEventListener("change", majChampsSelonType));

    document.getElementById("champ-traque-element").innerHTML = traquesEtat.map((t) =>
        `<option value="${t.cle}" ${t.cle === traque.cle ? "selected" : ""}>${echapper(libelleTraque(t))}</option>`).join("");
    document.getElementById("champ-chasseur-element").innerHTML = '<option value="">Non affecté</option>' +
        chasseursCache.filter((c) => c.actif).map((c) =>
            `<option value="${c.id}">${echapper(nomAffichePersonne(c))}</option>`).join("");

    const item = contexte.item || {};
    document.getElementById("champ-nom-element").value = item.nom || "";
    document.getElementById("champ-notes-element").value = item.notes || "";
    document.getElementById("champ-chasseur-element").value = item.chasseur_id || "";
    document.getElementById("champ-bibliotheque-element").checked = false;
    document.getElementById("champ-fleche-element").checked = contexte.nouveau
        ? !!(TYPES_ELEMENT[typeInitial] || {}).fleche
        : !!item.fleche;

    document.getElementById("bouton-supprimer-element").style.display = contexte.nouveau ? "none" : "";
    document.getElementById("bouton-modifier-forme").style.display = !contexte.nouveau && forme !== "point" ? "" : "none";
    majChampsSelonType(true);
    ouvrirModale("modale-element");
    setTimeout(() => document.getElementById("champ-nom-element").focus(), 50);
}

function typeChoisi() {
    const coche = document.querySelector('input[name="type-element"]:checked');
    return coche ? coche.value : null;
}

function majChampsSelonType(initial) {
    const type = typeChoisi();
    const estPoint = edition.forme === "point";
    const estLigne = edition.forme === "ligne" || edition.forme === "courbe";
    document.getElementById("bloc-chasseur-element").style.display = type === "poste" || type === "poste_mouvant" ? "" : "none";
    document.getElementById("bloc-bibliotheque-element").style.display = type === "poste" && edition.nouveau ? "" : "none";
    document.getElementById("bloc-fleche-element").style.display = estLigne ? "" : "none";
    document.getElementById("champ-notes-element").previousElementSibling.style.display = estPoint && type !== "poste" ? "none" : "";
    document.getElementById("champ-notes-element").style.display = estPoint && type !== "poste" ? "none" : "";
    const champNom = document.getElementById("champ-nom-element");
    if (initial !== true && edition.nouveau && estLigne) {
        document.getElementById("champ-fleche-element").checked = !!(TYPES_ELEMENT[type] || {}).fleche;
    }
    if (estPoint) {
        const traque = traquesEtat.find((t) => t.cle === document.getElementById("champ-traque-element").value) || traqueActive();
        const nombre = type === "poste" ? traque.postes.length : type === "parking" ? traque.parkings.length : traque.acces.filter((a) => !!a.autre === (type === "autre")).length;
        champNom.placeholder = type === "autre" ? "ex : Mirador, point d'eau, maison (facultatif)" : `${TYPES_POINT[type].libelle} ${nombre + (edition.nouveau ? 1 : 0)}`;
    } else {
        champNom.placeholder = "ex : battue du matin, zone sud (facultatif)";
    }
}

function fermerElementSansValider() {
    fermerModale("modale-element");
    const etaitNouveau = edition && edition.nouveau;
    edition = null;
    if (etaitNouveau && outil === "point") { majEtape(2); return; }
    if (!outil) majEtape(1);
}

function validerElement(evenement) {
    evenement.preventDefault();
    if (!edition) return;
    memoriser();
    const type = typeChoisi();
    const traqueCible = traquesEtat.find((t) => t.cle === document.getElementById("champ-traque-element").value) || traqueActive();
    const nomSaisi = document.getElementById("champ-nom-element").value.trim();
    const notes = document.getElementById("champ-notes-element").value.trim() || null;
    const forme = edition.forme;

    // En modification, on retire l'ancien élément puis on le recrée : permet de changer de type ou de traque.
    const ancien = edition.item || {};
    if (!edition.nouveau) {
        const trouve = trouverItem(ancien.cle);
        if (trouve) trouve.liste.splice(trouve.liste.indexOf(ancien), 1);
    }

    if (forme === "point") {
        const [lat, lng] = edition.points[0];
        if (type === "poste") {
            const nom = nomSaisi || `Poste ${traqueCible.postes.length + 1}`;
            const poste = {
                cle: ancien.cle || nouvelleCle(), id: ancien.id || null, poste_id: ancien.poste_id || null, nom, lat, lng,
                chasseur_id: document.getElementById("champ-chasseur-element").value || null,
            };
            traqueCible.postes.push(poste);
            if (edition.nouveau && document.getElementById("champ-bibliotheque-element").checked) enregistrerNouveauPosteBibliotheque(poste);
        } else {
            const liste = type === "parking" ? traqueCible.parkings : traqueCible.acces;
            const rang = liste.filter((a) => !!a.autre === (type === "autre")).length + 1;
            liste.push({ cle: ancien.cle || nouvelleCle(), nom: nomSaisi || (type === "autre" ? null : `${TYPES_POINT[type].libelle} ${rang}`), lat, lng, ...(type === "autre" ? { autre: true } : {}) });
        }
    } else {
        traqueCible.elements.push({
            cle: ancien.cle || nouvelleCle(), id: ancien.id || `e${Date.now()}${compteurCle}`,
            type, forme, points: edition.points, nom: nomSaisi || null, notes,
            fleche: forme !== "polygone" && document.getElementById("champ-fleche-element").checked,
            chasseur_id: type === "poste_mouvant" ? (document.getElementById("champ-chasseur-element").value || null) : null,
        });
    }

    const etaitNouveauPoint = edition.nouveau && forme === "point";
    traqueActiveCle = traqueCible.cle;
    fermerModale("modale-element");
    edition = null;
    marquerModifie();
    if (etaitNouveauPoint && outil === "point") majEtape(2);
    else { quitterOutil(); majEtape(1); }
    redessinerTout();
}

function supprimerElementEnEdition() {
    if (!edition || edition.nouveau) return;
    if (!confirm("Supprimer cet élément ?")) return;
    memoriser();
    const trouve = trouverItem(edition.item.cle);
    if (trouve) trouve.liste.splice(trouve.liste.indexOf(edition.item), 1);
    fermerModale("modale-element");
    edition = null;
    marquerModifie();
    majEtape(1);
    redessinerTout();
}

// ----------------------------------------------------------------------------
// Modification de la forme (déplacer, ajouter, retirer des points)
// ----------------------------------------------------------------------------

function demarrerEditionForme(element) {
    if (!carte) return;
    quitterOutil();
    editionForme = element;
    document.getElementById("actions-edition-forme").style.display = "";
    definirAide("Déplacez les points noirs. Cliquez un point pâle pour en ajouter un, double-cliquez un point noir pour le retirer.");
    majEtape(2);
    redessinerPoignees();
}

function terminerEditionForme() {
    if (!editionForme) return;
    editionForme = null;
    coucheEdition.clearLayers();
    document.getElementById("actions-edition-forme").style.display = "none";
    definirAide("Choisissez un outil ci-dessus pour dessiner. Cliquez sur un élément déjà dessiné pour le modifier.");
    majEtape(1);
}

function redessinerPoignees() {
    coucheEdition.clearLayers();
    if (!editionForme) return;
    const element = editionForme;
    const icone = (milieu) => L.divIcon({ className: `poignee-forme${milieu ? " milieu" : ""}`, html: "<span></span>", iconSize: milieu ? [10, 10] : [14, 14], iconAnchor: milieu ? [5, 5] : [7, 7] });
    const minimum = element.forme === "polygone" ? 3 : 2;

    element.points.forEach((p, i) => {
        const poignee = L.marker(p, { icon: icone(false), draggable: true, bubblingMouseEvents: false });
        poignee.on("dragstart", () => memoriser());
        poignee.on("drag", (e) => {
            element.points[i] = [e.latlng.lat, e.latlng.lng];
            marquerModifie();
            redessinerElements();
        });
        poignee.on("dblclick", () => {
            if (element.points.length <= minimum) return;
            memoriser();
            element.points.splice(i, 1);
            marquerModifie();
            redessinerElements();
            redessinerPoignees();
        });
        coucheEdition.addLayer(poignee);
    });

    const nbSegments = element.forme === "polygone" ? element.points.length : element.points.length - 1;
    for (let i = 0; i < nbSegments; i++) {
        const a = element.points[i];
        const b = element.points[(i + 1) % element.points.length];
        const milieu = L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { icon: icone(true), bubblingMouseEvents: false });
        milieu.on("click", () => {
            memoriser();
            element.points.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
            marquerModifie();
            redessinerElements();
            redessinerPoignees();
        });
        coucheEdition.addLayer(milieu);
    }
}

// ----------------------------------------------------------------------------
// Rendu de la carte et du panneau
// ----------------------------------------------------------------------------

function redessinerTout() {
    redessinerElements();
    redessinerPanneau();
    redessinerLegende();
}

function marqueurPoint(item, icone, texte, categorie) {
    const marqueur = L.marker([item.lat, item.lng], { icon: icone, draggable: true, bubblingMouseEvents: false })
        .bindTooltip(echapper(texte), { direction: "top", offset: [0, -12] });
    marqueur.on("click", () => {
        if (outil) { clicCarte(marqueur.getLatLng()); return; }
        ouvrirDescriptionItem(item.cle);
    });
    marqueur.on("dragstart", () => memoriser());
    marqueur.on("dragend", () => {
        const pos = marqueur.getLatLng();
        item.lat = pos.lat;
        item.lng = pos.lng;
        marquerModifie();
    });
    return marqueur;
}

function redessinerElements() {
    if (!carte) return;
    coucheParcelles.clearLayers();
    coucheElements.clearLayers();

    const parcellesVues = new Set();
    const idsParcelles = [battueCourante.parcelle_id, ...traquesEtat.map((t) => t.parcelle_id)].filter(Boolean);
    idsParcelles.forEach((id) => {
        if (parcellesVues.has(id)) return;
        parcellesVues.add(id);
        const parcelle = parcellesCache.find((p) => p.id === id);
        if (!parcelle || !parcelle.contour) return;
        const polygone = L.polygon(parcelle.contour, { color: "#5a7d4a", weight: 2, fillOpacity: 0.06, interactive: false });
        polygone.bindTooltip(echapper(parcelle.nom), { sticky: true });
        coucheParcelles.addLayer(polygone);
    });

    // Éléments de la traque active en dernier (donc au-dessus).
    const ordre = [...traquesEtat.filter((t) => t.cle !== traqueActiveCle), ...traquesEtat.filter((t) => t.cle === traqueActiveCle)];
    ordre.forEach((t) => {
        const indices = indicesMouvants(t.elements);
        t.elements.forEach((element) => {
            const groupe = dessinerElement(coucheElements, element, t.numero, { numeroMouvant: indices[element.id || element.cle] });
            if (!groupe) return;
            groupe.on("click", () => { if (!outil && !editionForme) ouvrirDescriptionItem(element.cle); });
        });
        t.parkings.forEach((p) => coucheElements.addLayer(marqueurPoint(p, iconePointCarte("🅿️", "#3a6b8a"), p.nom, "parking")));
        t.acces.forEach((a) => {
            const m = marqueurPoint(a, iconeAcces(a), a.nom, "acces");
            coucheElements.addLayer(a.autre ? nomSurCarte(m.unbindTooltip(), a) : m);
        });
        t.postes.forEach((poste, index) => {
            const chasseur = chasseursCache.find((c) => c.id === poste.chasseur_id);
            const texte = chasseur ? `${poste.nom} : ${nomAffichePersonne(chasseur)}` : poste.nom;
            coucheElements.addLayer(marqueurPoint(poste, iconePosteAssigne(index + 1, !!poste.chasseur_id), texte, "poste"));
        });
    });
}

function ajusterVue() {
    const groupe = L.featureGroup();
    coucheElements.eachLayer((c) => groupe.addLayer(c));
    coucheParcelles.eachLayer((c) => groupe.addLayer(c));
    if (groupe.getLayers().length > 0) carte.fitBounds(groupe.getBounds(), { maxZoom: 16, padding: [30, 30] });
}

function redessinerLegende() {
    const zone = document.getElementById("legende-plan");
    const traces = traquesEtat.map((t) => `<span><i style="border-color:${couleurTraque(t.numero)}"></i>${echapper(libelleTraque(t))}</span>`).join("");
    const types = new Set();
    traquesEtat.forEach((t) => t.elements.forEach((e) => types.add(e.type)));
    zone.innerHTML = traces +
        '<span><i style="border-color:#222; border-top-width:5px"></i>Sens de la battue</span>' +
        '<span><i style="border-color:#444; border-top-style:dashed"></i>Rabatteurs</span>' +
        (types.has("poste_mouvant") ? '<span><i style="border-color:#c2410c; border-top-width:5px; border-top-style:dotted"></i>Poste mouvant (M1, M2…)</span>' : "") +
        (types.has("rapproche") ? '<span><i style="border-color:#d97706; border-top-style:dashed"></i>Zone de rapproché</span>' : "") +
        (types.has("interdite") ? '<span><span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:#b00020;vertical-align:middle;margin-right:3px;"></span>Zone interdite de tir</span>' : "") +
        symbolesLegendeHtml(traquesEtat.some((t) => t.acces.some((a) => a.autre)));
}

function libelleItem(categorie, item) {
    if (categorie === "poste") return item.nom || "Poste";
    if (categorie === "parking" || categorie === "acces") {
        const type = categorie === "parking" ? "Parking" : item.autre ? "Autre" : "Accès";
        return !item.nom ? type : item.nom.startsWith(type) ? item.nom : `${type} : ${item.nom}`;
    }
    if (item.type === "poste_mouvant") return `Poste mouvant${item.nom ? " : " + item.nom : ""}`;
    return `${(TYPES_ELEMENT[item.type] || {}).libelle || "Tracé"}${item.nom ? " : " + item.nom : ""}`;
}

function redessinerPanneau() {
    // Liste des traques
    document.getElementById("liste-traques").innerHTML = traquesEtat.map((t) =>
        `<button type="button" class="pastille-traque ${t.cle === traqueActiveCle ? "actif" : ""}" data-clic="choisirTraque('${t.cle}')">
            <i style="background:${couleurTraque(t.numero)}"></i>${echapper(libelleTraque(t))}</button>`).join("");

    const t = traqueActive();
    const optionsParcelles = '<option value="">Non précisé</option>' +
        parcellesCache.map((p) => `<option value="${p.id}" ${t.parcelle_id === p.id ? "selected" : ""}>${echapper(p.nom)}</option>`).join("");
    const lignes = [
        ...t.postes.map((x) => ["poste", x]), ...t.parkings.map((x) => ["parking", x]),
        ...t.acces.map((x) => ["acces", x]), ...t.elements.map((x) => ["element", x]),
    ];
    const optionsEspeces = optionsCategories();
    const optionsChasseurs = '<option value="">Non précisé</option>' +
        chasseursCache.filter((c) => c.actif).map((c) => `<option value="${c.id}">${echapper(nomAffichePersonne(c))}</option>`).join("");
    const estModele = !!battueCourante.est_modele;

    const surMirador = postesSurMiradorDefaillant(t.postes, equipementsCache);
    document.getElementById("fiche-traque").innerHTML = `
        <div class="titre-bloc">${echapper(libelleTraque(t))}</div>
        ${surMirador.length ? `<ul class="alertes-battue">${surMirador.map(({ poste, mirador }) =>
            `<li><strong>${echapper(poste.nom)}</strong> est sur « ${echapper(mirador.nom)} » : ${ETATS_EQUIPEMENT[mirador.etat].toLowerCase()}.</li>`).join("")}</ul>` : ""}
        <label class="etiquette" style="margin-top:0;">Nom de la traque</label>
        <input type="text" value="${echapper(t.nom)}" placeholder="Traque ${t.numero}" data-saisie="majChampTraque('nom', this.value)">
        <label class="etiquette">Parcelle / secteur</label>
        <select data-change="majChampTraque('parcelle_id', this.value)">${optionsParcelles}</select>

        <div class="titre-bloc" style="margin-top:14px;">Équipe de la traque</div>
        <label class="etiquette" style="margin-top:0;">Conducteurs</label>
        ${champMulti("conducteur", t.conducteur, "Nom du conducteur", true, "Ajouter un conducteur")}
        <label class="etiquette">Chef ou cheffe de ligne</label>
        <input type="text" list="liste-noms-chasseurs" value="${echapper(t.chef_de_ligne)}" data-saisie="majChampTraque('chef_de_ligne', this.value)">
        <label class="etiquette">Véhicules</label>
        ${champVehicules(t)}
        ${pastillesVehicules(t)}
        <datalist id="liste-noms-chasseurs">${chasseursCache.map((c) => `<option value="${echapper(nomAffichePersonne(c))}"></option>`).join("")}</datalist>

        <div class="titre-bloc" style="margin-top:14px;">Plan de chasse de cette traque</div>
        <label style="display:flex; align-items:center; gap:8px; font-weight:400; margin:0;">
            <input type="checkbox" class="case-plan-traque" ${t.plan_jour ? "checked" : ""} data-change="basculerPlanJourTraque(this.checked)">
            Plan différent de celui de la battue
        </label>
        <div id="zone-plan-jour-traque" style="margin-top:6px; ${t.plan_jour ? "" : "display:none;"}">
            ${rendrePlanJourTraque(t.plan_jour)}
        </div>
        <small style="color:#888;">Sans case cochée, cette traque suit le plan de chasse du jour défini dans la fiche de la battue.</small>

        <div class="titre-bloc" style="margin-top:14px;">Contenu de cette traque</div>
        <div class="liste-elements">
            ${lignes.length === 0 ? '<em style="color:#888;">Rien de dessiné pour l\'instant.</em>' : lignes.map(([categorie, item]) => `
                <div class="ligne-element" data-clic="ouvrirDescriptionItem('${item.cle}')">
                    <span class="libelle">${echapper(libelleItem(categorie, item))}</span>
                    ${categorie === "poste" || item.type === "poste_mouvant" ? `<select data-clic="" data-change="affecterChasseur('${item.cle}', this.value)">
                        <option value="">Chasseur</option>
                        ${chasseursCache.filter((c) => c.actif || c.id === item.chasseur_id).map((c) => `<option value="${c.id}" ${item.chasseur_id === c.id ? "selected" : ""}>${echapper(nomAffichePersonne(c))}</option>`).join("")}
                    </select>` : ""}
                </div>`).join("")}
        </div>

        <label class="etiquette">Poste de la bibliothèque</label>
        <div style="display:flex; gap:6px;">
            <select id="select-bibliotheque" style="flex:1;">
                <option value="">Choisir</option>
                ${postesChasseCache.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join("")}
            </select>
            <button type="button" class="bouton bouton-secondaire" data-clic="ajouterPosteDepuisBibliotheque()">Placer</button>
        </div>
        <button type="button" class="bouton bouton-secondaire" style="margin-top:6px;" data-clic="ouvrirBibliothequePostes()">Gérer la bibliothèque</button>

        <label class="etiquette">Notes pour cette traque</label>
        <textarea rows="2" data-saisie="majChampTraque('notes', this.value)">${echapper(t.notes)}</textarea>
        <button type="button" class="bouton bouton-danger" style="margin-top:8px;" data-clic="supprimerTraque()">Supprimer cette traque</button>

        ${estModele ? "" : `
        <div class="titre-bloc" style="margin-top:16px;">Prélèvements de cette traque</div>
        <div class="ligne-champs">
            <select id="champ-espece-traque">${optionsEspeces}</select>
            <select id="champ-chasseur-traque">${optionsChasseurs}</select>
        </div>
        <div class="ligne-champs" style="margin-top:6px;">
            <select id="champ-sexe-traque"><option>Indéterminé</option><option>Mâle</option><option>Femelle</option></select>
            <input type="number" step="0.1" min="0" placeholder="Poids (kg)" id="champ-poids-traque">
        </div>
        <button type="button" class="bouton bouton-secondaire" style="margin-top:6px;" data-clic="ajouterPrelevementTraque()">Enregistrer un prélèvement</button>
        <div id="tally-prelevements" style="margin-top:8px; font-size:13px;"></div>`}
    `;
    if (!estModele) rafraichirTallyPrelevements(t);
}

function choisirTraque(cle) {
    traqueActiveCle = cle;
    redessinerTout();
    const t = traqueActive();
    if (!carte) return;
    const groupe = L.featureGroup();
    t.elements.forEach((e) => (e.points || []).forEach((p) => groupe.addLayer(L.marker(p))));
    [...t.postes, ...t.parkings, ...t.acces].forEach((p) => groupe.addLayer(L.marker([p.lat, p.lng])));
    if (groupe.getLayers().length > 0) carte.fitBounds(groupe.getBounds(), { maxZoom: 16, padding: [40, 40] });
}

function majChampTraque(champ, valeur) {
    const t = traqueActive();
    memoriser(`champ:${t.cle}:${champ}`);
    t[champ] = valeur.trim ? (valeur.trim() === "" ? null : valeur) : valeur;
    if (champ === "parcelle_id") {
        t.parcelle_id = valeur || null;
        redessinerElements();
        const parcelle = parcellesCache.find((p) => p.id === t.parcelle_id);
        if (carte && parcelle && parcelle.contour) carte.fitBounds(L.polygon(parcelle.contour).getBounds(), { maxZoom: 16, padding: [30, 30] });
    }
    if (champ === "nom") {
        document.querySelectorAll(".pastille-traque.actif").forEach((b) => { b.lastChild.textContent = libelleTraque(t); });
        redessinerLegende();
    }
    marquerModifie();
}

// ----------------------------------------------------------------------------
// Plan de chasse propre à une traque (facultatif, sinon celui de la battue)
// ----------------------------------------------------------------------------

function rendrePlanJourTraque(planJour) {
    if (categoriesCache.length === 0) return '<em style="color:#888;">Aucune catégorie : ajoutez-en avec « Gérer le gibier et les sonneries ».</em>';
    const parId = new Map((planJour || []).map((l) => [l.id, l]));
    return categoriesCache.map((c) => {
        const ligne = parId.get(c.id) || {};
        const choix = ligne.choix || [];
        const precisions = c.precisions || [];
        return `<div class="ligne-plan-jour-traque" data-id="${c.id}" style="padding:4px 0; border-bottom:1px solid #eee;">
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; margin:0;">
                <input type="checkbox" class="plan-traque-autorise" ${ligne.autorise ? "checked" : ""} data-change="majPlanJourTraqueDepuisFormulaire()">
                <span style="flex:1;">${echapper(c.nom)}</span>
                <span style="font-weight:400; color:#666;">${c.sonnerie ? "sonnerie " + echapper(c.sonnerie) : "sans sonnerie"}</span>
                <input type="number" class="plan-traque-nombre" min="0" placeholder="À tirer" value="${echapper(ligne.nombre)}" style="width:80px; padding:3px 6px;" title="Nombre d'animaux à tirer (facultatif)" data-saisie="majPlanJourTraqueDepuisFormulaire()">
            </label>
            ${precisions.length ? `<div style="margin:3px 0 0 26px; font-size:12px;">${precisions.map((p) =>
                `<label style="margin-right:12px; font-weight:400;"><input type="checkbox" class="plan-traque-precision" value="${echapper(p)}" ${choix.includes(p) ? "checked" : ""} data-change="majPlanJourTraqueDepuisFormulaire()"> ${echapper(p)}</label>`).join("")}</div>` : ""}
        </div>`;
    }).join("");
}

function majPlanJourTraqueDepuisFormulaire() {
    const t = traqueActive();
    memoriser();
    const lignes = Array.from(document.querySelectorAll("#zone-plan-jour-traque .ligne-plan-jour-traque")).map((el) => ({
        id: el.dataset.id,
        autorise: el.querySelector(".plan-traque-autorise").checked,
        nombre: el.querySelector(".plan-traque-nombre").value === "" ? null : Number(el.querySelector(".plan-traque-nombre").value),
        choix: Array.from(el.querySelectorAll(".plan-traque-precision:checked")).map((c) => c.value),
    }));
    t.plan_jour = lignes;
    marquerModifie();
}

/** Active ou désactive le plan propre à la traque. À l'activation, part du plan de la battue pour l'ajuster ensuite. */
function basculerPlanJourTraque(actif) {
    const t = traqueActive();
    memoriser();
    if (actif) {
        const planBattue = battueCourante.plan_jour || [];
        t.plan_jour = categoriesCache.map((c) => {
            const ligne = planBattue.find((l) => l.id === c.id) || {};
            return { id: c.id, autorise: !!ligne.autorise, nombre: ligne.nombre ?? null, choix: ligne.choix || [] };
        });
    } else {
        t.plan_jour = null;
    }
    marquerModifie();
    redessinerPanneau();
}

function affecterChasseur(cle, chasseurId) {
    const trouve = trouverItem(cle);
    if (!trouve) return;
    memoriser();
    trouve.item.chasseur_id = chasseurId || null;
    marquerModifie();
    redessinerElements();
}

// ----------------------------------------------------------------------------
// Bibliothèque de postes
// ----------------------------------------------------------------------------

function ajouterPosteDepuisBibliotheque() {
    const select = document.getElementById("select-bibliotheque");
    const poste = postesChasseCache.find((p) => p.id === select.value);
    if (!poste) return;
    const t = traqueActive();
    memoriser();
    t.postes.push({ cle: nouvelleCle(), id: null, poste_id: poste.id, nom: poste.nom, lat: poste.lat, lng: poste.lng, chasseur_id: null });
    marquerModifie();
    redessinerTout();
}

async function enregistrerNouveauPosteBibliotheque(poste) {
    const { data } = await clientSupabase.from("postes_chasse").insert({ nom: poste.nom, lat: poste.lat, lng: poste.lng }).select().single();
    if (!data) return;
    poste.poste_id = data.id;
    postesChasseCache.push(data);
    redessinerPanneau();
}

function ouvrirBibliothequePostes() {
    rendreTableauBibliotheque();
    ouvrirModale("modale-bibliotheque");
}

function rendreTableauBibliotheque() {
    const corps = document.getElementById("corps-tableau-bibliotheque");
    if (postesChasseCache.length === 0) {
        corps.innerHTML = '<tr><td style="text-align:center; color:#888;">Aucun poste enregistré pour l\'instant. Cochez « Enregistrer dans la bibliothèque » en décrivant un poste.</td></tr>';
        return;
    }
    corps.innerHTML = postesChasseCache.map((p) => `
        <tr>
            <td>${echapper(p.nom)}</td>
            <td style="text-align:right;"><button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerPosteBibliotheque('${p.id}')">Supprimer</button></td>
        </tr>
    `).join("");
}

async function supprimerPosteBibliotheque(id) {
    if (!confirm("Supprimer ce poste de la bibliothèque ? Les postes déjà placés sur une traque restent inchangés.")) return;
    await clientSupabase.from("postes_chasse").delete().eq("id", id);
    postesChasseCache = postesChasseCache.filter((p) => p.id !== id);
    rendreTableauBibliotheque();
    redessinerPanneau();
}

// ----------------------------------------------------------------------------
// Enregistrement
// ----------------------------------------------------------------------------

async function enregistrerPlan() {
    const bouton = document.getElementById("bouton-enregistrer-plan");
    const texteInitial = bouton.textContent;
    bouton.disabled = true;
    bouton.textContent = "Enregistrement…";
    try {
        const distant = await lireEnBase();
        if (empreinteBase && empreinte(distant) !== empreinteBase) {
            if (!confirm("Ce plan a été modifié ailleurs (autre appareil ou autre onglet) depuis que vous l'avez ouvert.\n\n"
                + "OK : enregistrer quand même votre plan. L'autre version est gardée dans « Versions ».\n"
                + "Annuler : ne rien enregistrer. Rechargez la page pour voir l'autre version.")) {
                bouton.textContent = texteInitial;
                return;
            }
            const { error } = await clientSupabase.from("versions_plan").insert({
                battue_id: battueCourante.id, nom: "Avant remplacement (modifié ailleurs)", contenu: contenuDepuisBase(distant),
            });
            if (error) throw new Error(error.message);
        }
        // Une traque supprimée ailleurs est recréée : sinon sa mise à jour ne toucherait aucune ligne.
        const enBase = new Set(distant.traques.map((t) => t.id));
        traquesEtat.forEach((t) => { if (t.id && !enBase.has(t.id)) t.id = null; });
        // Traques retirées par une restauration de version : supprimées maintenant, pas avant.
        for (const id of idsTraquesASupprimer) { await supprimerTraqueEnBase(id); idsEnBase.delete(id); }
        idsTraquesASupprimer = [];
        for (const etat of traquesEtat) { await enregistrerTraque(etat); idsEnBase.add(etat.id); idParCle.set(etat.cle, etat.id); }
        empreinteBase = empreinte(await lireEnBase());
        modifie = false;
        effacerBrouillon();
        bouton.textContent = "Plan enregistré";
        redessinerPanneau();
        setTimeout(() => { bouton.textContent = texteInitial; }, 2200);
    } catch (erreur) {
        console.error(erreur);
        alert("L'enregistrement a échoué : " + (erreur.message || erreur) + "\n\nRien n'est perdu : réessayez quand le réseau est revenu.");
        // ce qui a pu être écrit avant la panne vient d'ici : ne pas le prendre pour une modification d'ailleurs
        try { empreinteBase = empreinte(await lireEnBase()); } catch (e) { /* toujours pas de réseau */ }
        sauvegarderBrouillon();
        bouton.textContent = texteInitial;
    } finally {
        bouton.disabled = false;
    }
}

const sansCle = ({ cle, ...reste }) => reste;

async function enregistrerTraque(etat) {
    const valeurs = {
        battue_id: battueCourante.id,
        numero: etat.numero,
        nom: etat.nom,
        parcelle_id: etat.parcelle_id,
        conducteur: listeDepuisTexte(etat.conducteur).join("\n") || null,
        chef_de_ligne: etat.chef_de_ligne,
        vehicules: listeDepuisTexte(etat.vehicules).join("\n") || null,
        plan_jour: etat.plan_jour,
        // Les anciens champs sont remplacés par les tracés libres (elements).
        mouvement: null,
        ligne_rabatteurs: null,
        // le nom est joint au poste mouvant : le lien des chasseurs n'a pas accès à la liste des chasseurs
        elements: etat.elements.map(sansCle).map((e) => {
            if (e.type !== "poste_mouvant") return e;
            const c = chasseursCache.find((x) => x.id === e.chasseur_id);
            return { ...e, chasseur_nom: c ? [c.prenom, c.nom].filter(Boolean).join(" ") : null };
        }),
        parkings: etat.parkings.map(sansCle),
        acces: etat.acces.map(sansCle),
        notes: etat.notes,
    };
    if (etat.id) {
        const { error } = await clientSupabase.from("traques").update(valeurs).eq("id", etat.id);
        if (error) throw new Error(error.message);
    } else {
        const { data, error } = await clientSupabase.from("traques").insert(valeurs).select().single();
        if (error || !data) throw new Error((error && error.message) || "Création de la traque impossible");
        etat.id = data.id;
    }

    await enregistrerPostes(etat);
}

/** Lève une erreur au lieu de la laisser passer inaperçue (coupure réseau comprise). */
async function exiger(requete) {
    const { data, error } = await requete;
    if (error) throw new Error(error.message);
    return data;
}

/**
 * Écrit les postes d'une traque sans jamais les effacer d'abord : on met à jour et on ajoute,
 * puis seulement on retire ceux qui n'existent plus. Une panne en route ne fait rien perdre.
 */
async function enregistrerPostes(etat) {
    const table = () => clientSupabase.from("postes_traque");
    const existants = new Set((await exiger(table().select().eq("traque_id", etat.id))).map((p) => p.id));
    const gardes = new Set();
    for (const p of etat.postes) {
        const valeurs = { traque_id: etat.id, poste_id: p.poste_id, nom: p.nom, lat: p.lat, lng: p.lng, chasseur_id: p.chasseur_id };
        if (p.id && existants.has(p.id)) await exiger(table().update(valeurs).eq("id", p.id));
        else p.id = (await exiger(table().insert(valeurs).select().single())).id;
        gardes.add(p.id);
    }
    const enTrop = [...existants].filter((id) => !gardes.has(id));
    if (enTrop.length) await exiger(table().delete().in("id", enTrop));
}

async function supprimerTraqueEnBase(id) {
    await exiger(clientSupabase.from("postes_traque").delete().eq("traque_id", id));
    await exiger(clientSupabase.from("prelevements").update({ traque_id: null }).eq("traque_id", id));
    await exiger(clientSupabase.from("traques").delete().eq("id", id));
}

// ----------------------------------------------------------------------------
// Modification faite ailleurs : comparaison avec l'état en base connu à l'ouverture
// ----------------------------------------------------------------------------

const CHAMPS_TRAQUE = ["id", "numero", "nom", "parcelle_id", "notes", "conducteur", "chef_de_ligne", "vehicules", "plan_jour", "elements", "parkings", "acces", "mouvement", "ligne_rabatteurs"];
const CHAMPS_POSTE = ["id", "traque_id", "poste_id", "nom", "lat", "lng", "chasseur_id"];

async function lireEnBase() {
    const traques = await exiger(clientSupabase.from("traques").select().eq("battue_id", battueCourante.id));
    const postes = traques.length ? await exiger(clientSupabase.from("postes_traque").select().in("traque_id", traques.map((t) => t.id))) : [];
    return { traques, postes };
}

/** Résumé court de l'état en base ; l'ordre des lignes et des clés (réécrit par la base) n'y change rien. */
function empreinte({ traques, postes }) {
    const stable = (v) => Array.isArray(v) ? v.map(stable)
        : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])]))
        : v === undefined ? null : v;
    const lignes = (liste, champs) => [...liste].sort((a, b) => String(a.id).localeCompare(String(b.id)))
        .map((l) => champs.map((c) => stable(l[c])));
    const texte = JSON.stringify([lignes(traques, CHAMPS_TRAQUE), lignes(postes, CHAMPS_POSTE)]);
    let h = 5381;
    for (let i = 0; i < texte.length; i++) h = ((h * 33) ^ texte.charCodeAt(i)) >>> 0;
    return `${texte.length}-${h}`;
}

/** L'état en base, au format d'une version du plan. */
function contenuDepuisBase({ traques, postes }) {
    return {
        traques: [...traques].sort((a, b) => a.numero - b.numero).map((t) => ({
            numero: t.numero, nom: t.nom, parcelle_id: t.parcelle_id, notes: t.notes,
            conducteur: t.conducteur, chef_de_ligne: t.chef_de_ligne, vehicules: t.vehicules, plan_jour: t.plan_jour,
            elements: elementsDeTraque(t), parkings: t.parkings || [], acces: t.acces || [],
            postes: postes.filter((p) => p.traque_id === t.id).map((p) => ({ poste_id: p.poste_id, nom: p.nom, lat: p.lat, lng: p.lng, chasseur_id: p.chasseur_id })),
        })),
    };
}

async function supprimerTraque() {
    const etat = traqueActive();
    if (!confirm(`Supprimer « ${libelleTraque(etat)} » avec son plan et ses postes ? (Annulable avec Ctrl+Z tant que le plan n'est pas enregistré.)`)) return;
    memoriser();
    // La suppression en base n'a lieu qu'à « Enregistrer le plan » : on peut donc l'annuler (Ctrl+Z).
    if (etat.id) idsTraquesASupprimer.push(etat.id);
    traquesEtat = traquesEtat.filter((t) => t.cle !== etat.cle);
    if (traquesEtat.length === 0) nouvelleTraque();
    traqueActiveCle = traquesEtat[0].cle;
    marquerModifie();
    redessinerTout();
}

// ----------------------------------------------------------------------------
// Prélèvements par traque
// ----------------------------------------------------------------------------

async function ajouterPrelevementTraque() {
    const etat = traqueActive();
    if (!etat.id) {
        alert("Enregistrez d'abord le plan (bouton « Enregistrer le plan ») avant d'ajouter un prélèvement.");
        return;
    }
    const categorieId = document.getElementById("champ-espece-traque").value;
    if (!categorieId) return;

    await clientSupabase.from("prelevements").insert({
        date_prelevement: battueCourante.date_battue,
        saison: saisonPourDate(battueCourante.date_battue),
        categorie_id: categorieId,
        chasseur_id: document.getElementById("champ-chasseur-traque").value || null,
        battue_id: battueCourante.id,
        traque_id: etat.id,
        sexe: document.getElementById("champ-sexe-traque").value,
        poids_kg: parseFloat(document.getElementById("champ-poids-traque").value) || null,
    });
    document.getElementById("champ-poids-traque").value = "";
    await rafraichirTallyPrelevements(etat);
}

async function rafraichirTallyPrelevements(etat) {
    const zone = document.getElementById("tally-prelevements");
    if (!zone) return;
    if (!etat.id) {
        zone.innerHTML = '<em style="color:#888;">Enregistrez le plan pour pouvoir noter des prélèvements.</em>';
        return;
    }
    const { data } = await clientSupabase.from("prelevements").select().eq("traque_id", etat.id);
    const liste = data || [];
    if (liste.length === 0) {
        zone.innerHTML = '<em style="color:#888;">Aucun animal prélevé sur cette traque pour l\'instant.</em>';
        return;
    }
    const parEspece = {};
    liste.forEach((p) => {
        const nom = nomGibierDe(p, categoriesCache, especesCache);
        parEspece[nom] = (parEspece[nom] || 0) + 1;
    });
    zone.innerHTML = "<strong>Prélevés :</strong> " + Object.entries(parEspece).map(([nom, n]) => `${n} ${echapper(nom)}`).join(", ");
}

// ----------------------------------------------------------------------------
// Versions du plan
// ----------------------------------------------------------------------------

function instantane() {
    return {
        traques: traquesEtat.map((t) => ({
            numero: t.numero, nom: t.nom, parcelle_id: t.parcelle_id, notes: t.notes,
            conducteur: t.conducteur, chef_de_ligne: t.chef_de_ligne, vehicules: t.vehicules, plan_jour: t.plan_jour,
            elements: t.elements.map(sansCle),
            parkings: t.parkings.map(sansCle),
            acces: t.acces.map(sansCle),
            postes: t.postes.map((p) => ({ poste_id: p.poste_id, nom: p.nom, lat: p.lat, lng: p.lng, chasseur_id: p.chasseur_id })),
        })),
    };
}

function resumeVersion(contenu) {
    const traques = (contenu && contenu.traques) || [];
    const elements = traques.reduce((n, t) => n + (t.elements || []).length + (t.postes || []).length + (t.parkings || []).length + (t.acces || []).length, 0);
    return `${accorder(traques.length, "traque")}, ${accorder(elements, "élément")}`;
}

async function ouvrirVersions() {
    document.getElementById("message-versions").innerHTML = "";
    document.getElementById("champ-nom-version").value = "";
    ouvrirModale("modale-versions");
    await rafraichirVersions();
}

async function rafraichirVersions() {
    const { data } = await clientSupabase.from("versions_plan").select().eq("battue_id", battueCourante.id);
    const versions = (data || []).sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    const corps = document.getElementById("corps-versions");
    if (versions.length === 0) {
        corps.innerHTML = '<tr><td style="text-align:center; color:#888;">Aucune version enregistrée.</td></tr>';
        return;
    }
    corps.innerHTML = versions.map((v) => `
        <tr>
            <td><strong>${echapper(v.nom)}</strong><br><small style="color:#888;">${echapper(new Date(v.created_at).toLocaleString("fr-FR"))}, ${echapper(resumeVersion(v.contenu))}</small></td>
            <td style="text-align:right; white-space:nowrap;">
                <button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="restaurerVersion('${v.id}')">Rouvrir</button>
                <button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerVersion('${v.id}')">Supprimer</button>
            </td>
        </tr>`).join("");
}

async function enregistrerVersion(nom) {
    const { error } = await clientSupabase.from("versions_plan").insert({ battue_id: battueCourante.id, nom, contenu: instantane() });
    if (error) throw new Error(error.message);
}

async function creerVersion() {
    const champ = document.getElementById("champ-nom-version");
    const nom = champ.value.trim() || `Version du ${new Date().toLocaleString("fr-FR")}`;
    try {
        await enregistrerVersion(nom);
        champ.value = "";
        document.getElementById("message-versions").innerHTML = `<div class="message-info" style="background:#e8f0e2; padding:8px; border-radius:8px; margin-bottom:8px;">Version « ${echapper(nom)} » enregistrée.</div>`;
        await rafraichirVersions();
    } catch (erreur) {
        document.getElementById("message-versions").innerHTML = `<div class="message-alerte">Échec : ${echapper(erreur.message)}</div>`;
    }
}

async function supprimerVersion(id) {
    if (!confirm("Supprimer cette version ?")) return;
    await clientSupabase.from("versions_plan").delete().eq("id", id);
    await rafraichirVersions();
}

/**
 * Remplace le contenu de l'éditeur par celui d'une version. Rien n'est écrit dans les traques tant
 * que « Enregistrer le plan » n'est pas cliqué. Une traque de même numéro garde son identifiant
 * (donc ses prélèvements) ; l'état actuel est gardé automatiquement dans une version de secours.
 */
async function restaurerVersion(id) {
    const { data: version } = await clientSupabase.from("versions_plan").select().eq("id", id).single();
    if (!version) return;
    if (!confirm(`Rouvrir « ${version.nom} » ? Le contenu actuel de l'éditeur sera remplacé (une version « Avant réouverture » est gardée automatiquement).`)) return;
    try {
        await enregistrerVersion(`Avant réouverture de « ${version.nom} »`);
    } catch (erreur) {
        alert("Impossible de garder une copie de l'état actuel : " + erreur.message);
        return;
    }
    const existantes = traquesEtat;
    const nouvelles = ((version.contenu && version.contenu.traques) || []).map((vt) => {
        const correspondante = existantes.find((e) => e.numero === vt.numero && e.id);
        return {
            cle: nouvelleCle(), id: correspondante ? correspondante.id : null,
            numero: vt.numero, nom: vt.nom, parcelle_id: vt.parcelle_id, notes: vt.notes,
            conducteur: vt.conducteur || null, chef_de_ligne: vt.chef_de_ligne || null, vehicules: vt.vehicules || null, plan_jour: vt.plan_jour || null,
            elements: (vt.elements || []).map((e) => ({ ...e, cle: nouvelleCle() })),
            parkings: (vt.parkings || []).map((p) => ({ ...p, cle: nouvelleCle() })),
            acces: (vt.acces || []).map((a) => ({ ...a, cle: nouvelleCle() })),
            postes: (vt.postes || []).map((p) => ({ ...p, cle: nouvelleCle(), id: null })),
        };
    });
    memoriser();
    idsTraquesASupprimer.push(...existantes.filter((e) => e.id && !nouvelles.some((n) => n.id === e.id)).map((e) => e.id));
    traquesEtat = nouvelles;
    if (traquesEtat.length === 0) nouvelleTraque();
    traqueActiveCle = traquesEtat[0].cle;
    marquerModifie();
    fermerModale("modale-versions");
    quitterOutil();
    redessinerTout();
    if (carte) ajusterVue();
}

// ----------------------------------------------------------------------------
// Annuler / rétablir (Ctrl+Z, Ctrl+Y)
// ----------------------------------------------------------------------------

function instantanePlanEditeur() {
    return JSON.stringify({ traques: traquesEtat, active: traqueActiveCle, aSupprimer: idsTraquesASupprimer });
}

/**
 * À appeler juste AVANT une modification : garde l'état actuel pour pouvoir y revenir.
 * Avec un groupe (saisie d'un champ), les frappes successives ne comptent que pour une action.
 */
function memoriser(groupe) {
    const maintenant = Date.now();
    const regroupe = groupe && groupe === dernierGroupeAnnuler && maintenant - dernierInstantAnnuler < 2000;
    dernierGroupeAnnuler = groupe || null;
    dernierInstantAnnuler = maintenant;
    if (regroupe) return;
    pileAnnuler.push(instantanePlanEditeur());
    if (pileAnnuler.length > 100) pileAnnuler.shift();
    pileRefaire = [];
    majBoutonsHistorique();
}

function majBoutonsHistorique() {
    const annuler = document.getElementById("bouton-annuler-action");
    const refaire = document.getElementById("bouton-refaire-action");
    if (annuler) annuler.disabled = pileAnnuler.length === 0 && pointsEnCours.length === 0;
    if (refaire) refaire.disabled = pileRefaire.length === 0;
}

function restaurerInstantane(json) {
    const etat = JSON.parse(json);
    terminerEditionForme();
    traquesEtat = etat.traques;
    // Une traque enregistrée depuis cet instantané garde son identifiant en base (pas de doublon, prélèvements conservés).
    traquesEtat.forEach((t) => { if (!t.id && idParCle.has(t.cle)) t.id = idParCle.get(t.cle); });
    traqueActiveCle = traquesEtat.some((t) => t.cle === etat.active) ? etat.active : (traquesEtat[0] && traquesEtat[0].cle);
    idsTraquesASupprimer = etat.aSupprimer;
    // Une traque enregistrée depuis, absente de cet état, doit disparaître de la base au prochain enregistrement.
    const presentes = new Set(traquesEtat.map((t) => t.id).filter(Boolean));
    idsEnBase.forEach((id) => { if (!presentes.has(id) && !idsTraquesASupprimer.includes(id)) idsTraquesASupprimer.push(id); });
    if (traquesEtat.length === 0) { const t = nouvelleTraque(); traqueActiveCle = t.cle; }
    marquerModifie();
    redessinerTout();
    majBoutonsHistorique();
}

function annulerAction() {
    if (document.querySelector(".fond-modale.ouverte")) return;
    // Pendant un tracé : annuler = retirer le dernier point posé.
    if (outil && pointsEnCours.length > 0) { annulerDernierPoint(); majBoutonsHistorique(); return; }
    if (pileAnnuler.length === 0) return;
    pileRefaire.push(instantanePlanEditeur());
    dernierGroupeAnnuler = null;
    restaurerInstantane(pileAnnuler.pop());
}

function refaireAction() {
    if (document.querySelector(".fond-modale.ouverte")) return;
    if (pileRefaire.length === 0) return;
    pileAnnuler.push(instantanePlanEditeur());
    dernierGroupeAnnuler = null;
    restaurerInstantane(pileRefaire.pop());
}

// ----------------------------------------------------------------------------
// Reprendre des traques déjà dessinées dans d'autres battues ou modèles
// ----------------------------------------------------------------------------

let traquesProposees = [];   // [{ traque, postes, battue }]

async function ouvrirTraquesExistantes() {
    document.getElementById("recherche-traques").value = "";
    document.getElementById("bouton-reprendre-traques").disabled = true;
    document.getElementById("liste-traques-existantes").innerHTML = '<em style="color:#888;">Chargement…</em>';
    ouvrirModale("modale-traques-existantes");
    const [battues, traques, postes] = await Promise.all([
        clientSupabase.from("battues").select(),
        clientSupabase.from("traques").select().order("numero"),
        clientSupabase.from("postes_traque").select(),
    ]);
    const parId = new Map((battues.data || []).map((b) => [b.id, b]));
    traquesProposees = (traques.data || [])
        .filter((t) => t.battue_id !== battueCourante.id && parId.has(t.battue_id))
        .map((t) => ({ traque: t, battue: parId.get(t.battue_id), postes: (postes.data || []).filter((p) => p.traque_id === t.id) }));
    afficherTraquesExistantes();
}

function libelleSource(battue) {
    if (battue.est_modele) return `Modèle « ${battue.nom_modele || "sans nom"} »`;
    const date = battue.date_battue ? new Date(battue.date_battue + "T00:00:00").toLocaleDateString("fr-FR") : "sans date";
    return `Battue du ${date}${battue.secteur ? ", " + battue.secteur : ""}`;
}

function afficherTraquesExistantes() {
    const terme = document.getElementById("recherche-traques").value.trim().toLowerCase();
    const zone = document.getElementById("liste-traques-existantes");
    const visibles = traquesProposees.filter((x) => !terme ||
        `${x.traque.nom || ""} ${libelleSource(x.battue)} ${x.traque.numero}`.toLowerCase().includes(terme));
    if (traquesProposees.length === 0) {
        zone.innerHTML = '<em style="color:#888;">Aucune autre traque pour l\'instant : dessinez d\'abord une traque dans un autre modèle ou une autre battue.</em>';
        return;
    }
    if (visibles.length === 0) { zone.innerHTML = '<em style="color:#888;">Aucun résultat.</em>'; return; }
    // modèles d'abord, puis battues les plus récentes
    const groupes = new Map();
    visibles.forEach((x) => { if (!groupes.has(x.battue.id)) groupes.set(x.battue.id, []); groupes.get(x.battue.id).push(x); });
    const ordre = [...groupes.values()].sort((a, b) => {
        const A = a[0].battue, B = b[0].battue;
        if (!!A.est_modele !== !!B.est_modele) return A.est_modele ? -1 : 1;
        return (B.date_battue || "").localeCompare(A.date_battue || "") || (A.nom_modele || "").localeCompare(B.nom_modele || "", "fr");
    });
    zone.innerHTML = ordre.map((liste) => `
        <div style="margin-bottom:10px;">
            <div class="titre-bloc" style="margin-bottom:4px;">${echapper(libelleSource(liste[0].battue))}</div>
            ${liste.map((x) => {
                const parcelle = parcellesCache.find((p) => p.id === x.traque.parcelle_id);
                const elements = elementsDeTraque(x.traque).length;
                return `<label style="display:flex; gap:8px; align-items:flex-start; padding:5px 4px; font-weight:400; border-bottom:1px solid #eee; margin:0;">
                    <input type="checkbox" class="case-traque-existante" value="${x.traque.id}" style="margin-top:4px;">
                    <span><strong>${echapper(x.traque.nom || "Traque " + x.traque.numero)}</strong>${parcelle ? ", " + echapper(parcelle.nom) : ""}<br>
                    <small style="color:#6b6b60;">${accorder(x.postes.length, "poste")}, ${accorder(elements, "tracé")}, ${accorder((x.traque.parkings || []).length, "parking")}, ${(x.traque.acces || []).length} accès</small></span></label>`;
            }).join("")}
        </div>`).join("");
    zone.querySelectorAll(".case-traque-existante").forEach((c) => c.addEventListener("change", () => {
        document.getElementById("bouton-reprendre-traques").disabled = zone.querySelectorAll(".case-traque-existante:checked").length === 0;
    }));
}

function traqueVide(t) {
    return !t.nom && !t.notes && !t.conducteur && !t.chef_de_ligne && !t.vehicules &&
        t.elements.length === 0 && t.postes.length === 0 && t.parkings.length === 0 && t.acces.length === 0;
}

/** Recopie une traque existante dans l'éditeur : mêmes tracés, postes, parkings et accès, aucun chasseur. */
function copierTraqueExistante(source, postesSource, parcelleBattueSource) {
    const t = nouvelEtatTraque();
    t.nom = source.nom || null;
    t.parcelle_id = source.parcelle_id || parcelleBattueSource || null;
    t.notes = source.notes || null;
    t.conducteur = source.conducteur || null;
    t.chef_de_ligne = source.chef_de_ligne || null;
    t.vehicules = source.vehicules || null;
    t.elements = elementsDeTraque(source).map((e) => ({ ...e, id: `e${Date.now()}${compteurCle}`, cle: nouvelleCle(), points: e.points.map((p) => [...p]), chasseur_id: null }));
    t.parkings = (source.parkings || []).map((p) => ({ ...p, cle: nouvelleCle() }));
    t.acces = (source.acces || []).map((a) => ({ ...a, cle: nouvelleCle() }));
    t.postes = trierPostesParNom(postesSource).map((p) => ({ cle: nouvelleCle(), id: null, poste_id: p.poste_id || null, nom: p.nom, lat: p.lat, lng: p.lng, chasseur_id: null }));
    return t;
}

function reprendreTraquesChoisies() {
    const ids = Array.from(document.querySelectorAll(".case-traque-existante:checked")).map((c) => c.value);
    const choisies = traquesProposees.filter((x) => ids.includes(x.traque.id));
    if (choisies.length === 0) return;
    memoriser();
    // Une traque vide créée par défaut est remplacée plutôt que laissée à côté.
    if (traquesEtat.length === 1 && !traquesEtat[0].id && traqueVide(traquesEtat[0])) traquesEtat = [];
    let derniere = null;
    choisies.forEach((x) => {
        derniere = copierTraqueExistante(x.traque, x.postes, x.battue && x.battue.parcelle_id);
        traquesEtat.push(derniere);
    });
    traqueActiveCle = derniere.cle;
    marquerModifie();
    fermerModale("modale-traques-existantes");
    redessinerTout();
    if (carte) ajusterVue();
}

// ----------------------------------------------------------------------------
// Champs à plusieurs entrées (conducteurs, véhicules) : une valeur par ligne, enregistrées séparées par des retours à la ligne
// ----------------------------------------------------------------------------

function champMulti(champ, valeur, indication, avecNoms, libelleAjout) {
    const valeurs = String(valeur || "").split(/\r?\n/);
    if (valeurs.length === 0) valeurs.push("");
    return `<div class="liste-multi">
        ${valeurs.map((v, i) => `<div class="ligne-multi">
            <input type="text" ${avecNoms ? 'list="liste-noms-chasseurs"' : ""} value="${echapper(v)}" placeholder="${echapper(indication)}" data-saisie="majListeMulti('${champ}', ${i}, this.value)">
            ${valeurs.length > 1 ? `<button type="button" class="bouton bouton-danger" title="Retirer" data-clic="retirerListeMulti('${champ}', ${i})">×</button>` : ""}
        </div>`).join("")}
        <button type="button" class="bouton bouton-secondaire" style="padding:3px 8px; font-size:12px;" data-clic="ajouterListeMulti('${champ}')">${echapper(libelleAjout)}</button>
    </div>`;
}

/** Véhicules : un nom et les postes qu'il dépose (ex : « 1 à 8 »), une ligne par véhicule. */
function champVehicules(t) {
    // lignes brutes (une ligne vide = véhicule en cours de saisie)
    const liste = vehiculesDepuisTexte(t.vehicules, true);
    return `<div class="liste-multi">
        ${liste.map((v, i) => `<div class="ligne-multi">
            <input type="text" value="${echapper(v.nom)}" placeholder="Véhicule (ex : Hilux blanche)" data-saisie="majVehicule(${i}, 'designation', this.value)">
            <input type="text" value="${echapper(v.postes)}" placeholder="Postes (ex : 1 à 8)" style="max-width:24%;" data-saisie="majVehicule(${i}, 'postes', this.value)">
            <input type="text" list="liste-noms-chasseurs" value="${echapper(v.conducteur)}" placeholder="Qui conduit" style="max-width:24%;" data-saisie="majVehicule(${i}, 'chauffeur', this.value)">
            ${liste.length > 1 ? `<button type="button" class="bouton bouton-danger" title="Retirer" data-clic="retirerListeMulti('vehicules', ${i})">×</button>` : ""}
        </div>`).join("")}
        <button type="button" class="bouton bouton-secondaire" style="padding:3px 8px; font-size:12px;" data-clic="ajouterListeMulti('vehicules')">Ajouter un véhicule</button>
    </div>`;
}

function majVehicule(index, champ, valeur) {
    const t = traqueActive();
    memoriser(`champ:${t.cle}:vehicule:${index}:${champ}`);
    const v = vehiculesDepuisTexte(t.vehicules, true);
    while (v.length <= index) v.push({ nom: "", postes: "", conducteur: "" });
    v[index][champ === "designation" ? "nom" : champ === "chauffeur" ? "conducteur" : champ] = valeur.replace(/\|/g, "");
    t.vehicules = vehiculesVersTexte(v);
    marquerModifie();
}

function pastillesVehicules(t) {
    const actuels = new Set(vehiculesDepuisTexte(t.vehicules).map((v) => v.nom));
    [...(vehiculesDeLaBattue())].forEach((v) => v && vehiculesConnus.add(v));
    const proposes = [...vehiculesConnus].filter((v) => !actuels.has(v)).sort((a, b) => a.localeCompare(b, "fr"));
    if (proposes.length === 0) return "";
    return `<div style="margin:6px 0 10px; display:flex; flex-wrap:wrap; gap:5px; align-items:center;"><small style="color:#6b6b60;">Habituels :</small>
        ${proposes.map((v) => `<button type="button" class="bouton bouton-secondaire" style="padding:2px 9px; font-size:12px;" data-vehicule="${echapper(v)}" data-clic="ajouterVehiculeHabituel(this)">+ ${echapper(v)}</button>`).join("")}</div>`;
}

function vehiculesDeLaBattue() {
    return traquesEtat.flatMap((t) => vehiculesDepuisTexte(t.vehicules).map((v) => v.nom));
}

function ajouterVehiculeHabituel(bouton) {
    const nom = bouton.dataset.vehicule;
    const t = traqueActive();
    memoriser();
    const v = vehiculesDepuisTexte(t.vehicules);
    if (!v.some((x) => x.nom === nom)) v.push({ nom, postes: "", conducteur: "" });
    t.vehicules = vehiculesVersTexte(v);
    marquerModifie();
    redessinerPanneau();
}

function entreesMulti(champ) {
    return String(traqueActive()[champ] || "").split(/\r?\n/);
}

function majListeMulti(champ, index, valeur) {
    const t = traqueActive();
    memoriser(`champ:${t.cle}:${champ}:${index}`);
    const v = entreesMulti(champ);
    v[index] = valeur;
    t[champ] = v.join("\n");
    marquerModifie();
}

function ajouterListeMulti(champ) {
    const t = traqueActive();
    memoriser();
    const v = entreesMulti(champ);
    v.push("");
    t[champ] = v.join("\n");
    marquerModifie();
    redessinerPanneau();
    const champs = document.querySelectorAll(`#fiche-traque .liste-multi input`);
    // met le curseur dans la nouvelle ligne
    const dernieres = [...document.querySelectorAll("#fiche-traque .liste-multi")].find((bloc) => bloc.querySelector(`[data-saisie*="'${champ}'"]`));
    if (dernieres) { const inputs = dernieres.querySelectorAll("input"); inputs[inputs.length - 1].focus(); }
}

function retirerListeMulti(champ, index) {
    const t = traqueActive();
    memoriser();
    const v = entreesMulti(champ);
    v.splice(index, 1);
    t[champ] = v.join("\n");
    marquerModifie();
    redessinerPanneau();
}
