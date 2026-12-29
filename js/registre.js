/**
 * Terrain, animaux, gestion du domaine et papiers de chasse : les listes de choix et les calculs
 * partagés par plusieurs pages. Rien ici ne touche à l'écran.
 */

// forme : "point", "ligne" ou "surface" : ce qu'on dessine sur la carte.
const TYPES_EQUIPEMENT = [
    { nom: "Mirador", forme: "point", couleur: "#d9480f" },
    { nom: "Clôture", forme: "ligne", couleur: "#6b4b2a" },
    { nom: "Étang", forme: "surface", couleur: "#1c6ea4" },
    { nom: "Digue", forme: "ligne", couleur: "#0b4f71" },
    { nom: "Pont", forme: "point", couleur: "#5f3dc4" },
    { nom: "Barrière", forme: "point", couleur: "#a3442f" },
    { nom: "Allée", forme: "ligne", couleur: "#2b8a3e" },
    { nom: "Autre", forme: "point", couleur: "#495057" },
];

const ETATS_EQUIPEMENT = { bon: "Bon état", a_reparer: "À réparer", interdit: "Interdit d'accès" };

const ETATS_ANIMAL = {
    tombe: { libelle: "Tombé, à récupérer", couleur: "#e8590c" },
    recupere: { libelle: "Récupéré", couleur: "#2b8a3e" },
    blesse: { libelle: "Blessé, à rechercher", couleur: "#c92a2a" },
    non_retrouve: { libelle: "Non retrouvé", couleur: "#495057" },
};

function typeEquipement(nom) {
    return TYPES_EQUIPEMENT.find((t) => t.nom === nom) || TYPES_EQUIPEMENT[TYPES_EQUIPEMENT.length - 1];
}

/** Distance en mètres entre deux points proches (précision largement suffisante à l'échelle d'un domaine). */
function distanceMetres(a, b) {
    const rad = Math.PI / 180;
    const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
    const y = (b.lat - a.lat) * rad;
    return Math.sqrt(x * x + y * y) * 6371000;
}

/** Un poste placé à moins de 15 m d'un mirador abîmé est considéré comme ce mirador. */
const RAYON_MIRADOR_M = 15;

function postesSurMiradorDefaillant(postes, equipements) {
    const abimes = equipements.filter((e) => e.type === "Mirador" && e.etat !== "bon" && e.lat !== null && e.lng !== null);
    return postes.map((poste) => ({ poste, mirador: abimes.find((m) => distanceMetres(poste, m) <= RAYON_MIRADOR_M) }))
        .filter((x) => x.mirador);
}

function ajouterJours(dateISO, jours) {
    const [a, m, j] = String(dateISO).slice(0, 10).split("-").map(Number);
    return new Date(a, m - 1, j + jours).toLocaleDateString("sv-SE");
}

/** Même jour l'année suivante (le 29 février devient le 1er mars). */
function ajouterUnAn(dateISO) {
    const [a, m, j] = String(dateISO).slice(0, 10).split("-").map(Number);
    return new Date(a + 1, m - 1, j).toLocaleDateString("sv-SE");
}

/** Chasseurs qui n'ont pas signé les consignes pour cette saison. */
function chasseursSansSignature(chasseurs, signatures, saison) {
    const signes = new Set(signatures.filter((s) => s.saison === saison).map((s) => s.chasseur_id));
    return chasseurs.filter((c) => !signes.has(c.id));
}

/**
 * Prélèvements à déclarer, selon le réglage du domaine :
 * { heures: 72, categories: [ids], depuis: "2026-10-01" }. Sans réglage, rien n'est demandé.
 * L'heure du tir n'est pas connue : l'échéance est comptée en jours à partir du jour du tir.
 */
function declarationsAttendues(prelevements, reglage) {
    if (!reglage || !reglage.heures || !(reglage.categories || []).length) return [];
    const jours = Math.floor(reglage.heures / 24);
    return prelevements
        .filter((p) => reglage.categories.includes(p.categorie_id) && !p.declare_le && p.date_prelevement >= (reglage.depuis || ""))
        .map((prelevement) => ({ prelevement, limite: ajouterJours(prelevement.date_prelevement, jours) }))
        .sort((a, b) => a.limite.localeCompare(b.limite));
}

/**
 * Tout ce qui attend une date, dans les douze mois, en retard compris : [{ date, genre, titre, lien }].
 * « donnees » contient les lignes des tables, telles que lues.
 */
function echeancesDuDomaine(donnees, jour) {
    const fin = ajouterUnAn(jour);
    const liste = [];
    const ajouter = (date, genre, titre, lien) => { if (date && date <= fin) liste.push({ date, genre, titre, lien }); };
    (donnees.chantiers || []).filter((c) => c.statut === "Planifié" || c.statut === "En cours").forEach((c) => {
        const date = c.statut === "En cours" ? c.date_fin_prevue : c.date_debut;
        ajouter(date, "Travaux", `${c.statut === "En cours" ? "Fin prévue" : "Début"} : ${c.titre}`, `travaux.html?chantier=${c.id}`);
    });
    (donnees.parcelles || []).forEach((p) => ajouter(p.prochaine_intervention_date, "Parcelle",
        `${p.prochaine_intervention || "Intervention"} sur ${p.nom}`, `travaux.html?nouveau=${p.id}`));
    (donnees.equipements || []).forEach((e) => {
        const lien = `equipements.html?id=${e.id}`;
        ajouter(e.prochaine_action_date, "Terrain", `${e.prochaine_action || "À prévoir"} : ${e.nom}`, lien);
        // un mirador se vérifie chaque année
        if (e.type === "Mirador") ajouter(e.date_verification ? ajouterUnAn(e.date_verification) : jour, "Terrain", `Vérifier : ${e.nom}`, lien);
    });
    (donnees.baux_chasse || []).forEach((b) => {
        if (b.date_fin && b.date_fin >= ajouterJours(jour, -60)) ajouter(b.date_fin, "Bail", `Fin du bail ${b.nature || ""} : ${b.locataire}`, "gestion.html?onglet=baux");
    });
    (donnees.chasseurs || []).filter((c) => c.actif !== false).forEach((c) => {
        // seulement à l'approche : sinon les assurances de tous les invités noieraient le reste
        if (c.assurance_validite && c.assurance_validite >= ajouterJours(jour, -60) && c.assurance_validite <= ajouterJours(jour, 60)) {
            ajouter(c.assurance_validite, "Assurance", `Assurance de chasse de ${c.prenom ? c.prenom + " " : ""}${c.nom}`, "chasse.html");
        }
    });
    (donnees.echeances || []).forEach((e) => ajouter(e.date_echeance, "Échéance", e.titre, `gestion.html?echeance=${e.id}`));
    declarationsAttendues(donnees.prelevements || [], donnees.reglageDeclaration).forEach(({ prelevement, limite }) =>
        ajouter(limite, "Déclaration", `Déclarer le prélèvement du ${dateFrancaise(prelevement.date_prelevement)}`, "chasse.html?onglet=prelevements"));
    return liste.sort((a, b) => a.date.localeCompare(b.date) || a.titre.localeCompare(b.titre, "fr"));
}

/**
 * Recettes et dépenses d'une année civile, par poste : { postes: [{poste, recettes, depenses}], recettes, depenses }.
 * Chantiers : année de fin, à défaut de début. Baux : loyer annuel, au prorata des mois couverts dans l'année.
 */
function bilanAnnuel(annee, { chantiers = [], baux = [], operations = [] }) {
    const postes = new Map();
    const ajouter = (poste, recettes, depenses) => {
        if (!recettes && !depenses) return;
        const p = postes.get(poste) || { poste, recettes: 0, depenses: 0 };
        p.recettes += recettes;
        p.depenses += depenses;
        postes.set(poste, p);
    };
    chantiers.filter((c) => c.statut !== "Annulé" && String(c.date_fin_reelle || c.date_debut || c.date_fin_prevue || "").startsWith(annee))
        .forEach((c) => {
            ajouter("Travaux forestiers", 0, Number(c.cout_reel) || 0);
            ajouter("Vente de bois", Number(c.recette_bois) || 0, 0);
        });
    baux.forEach((b) => {
        const debut = b.date_debut || `${annee}-01-01`;
        const fin = b.date_fin || `${annee}-12-31`;
        if (debut > `${annee}-12-31` || fin < `${annee}-01-01`) return;
        const premier = debut < `${annee}-01-01` ? 1 : Number(debut.slice(5, 7));
        const dernier = fin > `${annee}-12-31` ? 12 : Number(fin.slice(5, 7));
        ajouter(`Loyers (${(b.nature || "Chasse").toLowerCase()})`, Math.round((Number(b.montant_annuel) || 0) * (dernier - premier + 1) / 12 * 100) / 100, 0);
    });
    operations.filter((o) => String(o.date_operation).startsWith(annee)).forEach((o) =>
        ajouter(o.poste, o.sens === "recette" ? Number(o.montant) || 0 : 0, o.sens === "recette" ? 0 : Number(o.montant) || 0));
    const liste = [...postes.values()].sort((a, b) => a.poste.localeCompare(b.poste, "fr"));
    return { postes: liste, recettes: liste.reduce((n, p) => n + p.recettes, 0), depenses: liste.reduce((n, p) => n + p.depenses, 0) };
}

/** Réduit une photo avant de l'enregistrer : 1280 px au plus, JPEG. */
function reduirePhoto(fichier) {
    return new Promise((resoudre, rejeter) => {
        const image = new Image();
        const adresse = URL.createObjectURL(fichier);
        image.onload = () => {
            const rapport = Math.min(1, 1280 / Math.max(image.width, image.height));
            const toile = document.createElement("canvas");
            toile.width = Math.round(image.width * rapport);
            toile.height = Math.round(image.height * rapport);
            toile.getContext("2d").drawImage(image, 0, 0, toile.width, toile.height);
            URL.revokeObjectURL(adresse);
            resoudre(toile.toDataURL("image/jpeg", 0.72));
        };
        image.onerror = () => { URL.revokeObjectURL(adresse); rejeter(new Error("ce fichier n'est pas une image lisible")); };
        image.src = adresse;
    });
}

/** Réglage des déclarations, gardé avec les mises en page (compris dans les sauvegardes). */
async function lireReglageDeclaration() {
    const { data } = await clientSupabase.from("modeles_impression").select().eq("type", "declaration");
    const derniere = (data || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).pop();
    return derniere ? { ...derniere.config, id: derniere.id } : null;
}
