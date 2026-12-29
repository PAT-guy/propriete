/**
 * Ce que Chasse, Parcelles, Travaux et Battues partagent : saisons, échéances, montants,
 * et surtout le lien entre un chantier et les parcelles chassées un jour donné.
 */

function aujourdhuiISO() {
    return new Date().toLocaleDateString("sv-SE");
}

function dansJoursISO(jours) {
    const d = new Date();
    d.setDate(d.getDate() + jours);
    return d.toLocaleDateString("sv-SE");
}

/** « 2027-01-09 » s'écrit « 09/01/2027 ». */
function dateFrancaise(dateISO) {
    return dateISO ? String(dateISO).slice(0, 10).split("-").reverse().join("/") : "";
}

/** La saison va du 1er juillet au 30 juin. */
function saisonDeDate(dateISO) {
    const [a, m] = String(dateISO).split("-").map(Number);
    return m >= 7 ? `${a}-${a + 1}` : `${a - 1}-${a}`;
}

function euros(montant) {
    return Number(montant).toLocaleString("fr-FR", { minimumFractionDigits: Number.isInteger(Number(montant)) ? 0 : 2, maximumFractionDigits: 2 }) + " €";
}

function hectares(surface) {
    return Number(surface).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ha";
}

/** Valeur d'un champ numérique : zéro reste zéro, un champ vide donne null. */
function nombreOuNull(id) {
    const n = parseFloat(document.getElementById(id).value);
    return Number.isNaN(n) ? null : n;
}

/** Ajoute ou modifie une ligne. Renvoie false si la base a refusé : la fenêtre doit alors rester ouverte. */
async function ecrireLigne(table, valeurs, id) {
    const requete = clientSupabase.from(table);
    const { error } = await (id ? requete.update(valeurs).eq("id", id) : requete.insert(valeurs));
    return !error;
}

/**
 * La colonne existe-t-elle dans la base ? Les champs ajoutés après coup restent cachés tant que schema.sql
 * n'a pas été relancé. Une réponse positive est retenue : elle sert aussi hors ligne.
 */
async function colonneExiste(table, colonne) {
    if (modeDemonstrationActif()) return true;
    const cle = `foret_colonne_${table}_${colonne}`;
    try { if (localStorage.getItem(cle)) return true; } catch (e) { /* stockage indisponible */ }
    const { error } = await clientSupabase.from(table).select(colonne).limit(1);
    if (error) return false;
    try { localStorage.setItem(cle, "1"); } catch (e) { /* stockage indisponible */ }
    return true;
}

/** Montre les champs marqués data-complement si la base les connaît. Renvoie true ou false. */
async function montrerComplements() {
    const presents = await colonneExiste("parcelles", "prochaine_intervention_date");
    document.querySelectorAll("[data-complement]").forEach((e) => { e.hidden = !presents; });
    return presents;
}

/** Interventions prévues dans les deux mois ou déjà dépassées, la plus proche d'abord. */
function rappelsInterventions(parcelles) {
    const limite = dansJoursISO(60);
    const jour = aujourdhuiISO();
    const aFaire = parcelles.filter((p) => p.prochaine_intervention_date && p.prochaine_intervention_date <= limite)
        .sort((a, b) => a.prochaine_intervention_date.localeCompare(b.prochaine_intervention_date));
    return aFaire.length ? `<ul class="alertes-battue sans-impression">${aFaire.map((p) => `<li><strong>${echapper(p.prochaine_intervention || "Intervention")}</strong>
        sur ${echapper(p.nom)}, ${p.prochaine_intervention_date < jour ? "prévu depuis le" : "à prévoir pour le"} ${dateFrancaise(p.prochaine_intervention_date)}.
        <a href="travaux.html?nouveau=${p.id}">En faire un chantier</a></li>`).join("")}</ul>` : "";
}

// ----------------------------------------------------------------------------
// Quelles parcelles une battue ou un chantier touchent-ils ?
// ----------------------------------------------------------------------------

function pointDansContour([lat, lng], contour) {
    let dedans = false;
    for (let i = 0, j = contour.length - 1; i < contour.length; j = i++) {
        const [yi, xi] = contour[i];
        const [yj, xj] = contour[j];
        if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
    }
    return dedans;
}

/** Les sommets d'un tracé, plus des points le long de ses côtés : une ligne peut traverser une parcelle sans y avoir de sommet. */
function pointsLeLong(points, ferme) {
    const suite = ferme ? [...points, points[0]] : points;
    return suite.flatMap((p, i) => {
        const q = suite[i + 1];
        if (!q) return [p];
        return Array.from({ length: 10 }, (_, k) => [p[0] + ((q[0] - p[0]) * k) / 10, p[1] + ((q[1] - p[1]) * k) / 10]);
    });
}

/**
 * Parcelles d'une traque : celle indiquée sur sa fiche, et celles que ses postes ou ses tracés touchent.
 * Les parkings, les accès et les zones interdites ne comptent pas : on n'y chasse pas.
 */
function parcellesDeTraque(traque, postes, parcelles) {
    const elements = (traque.elements || []).filter((e) => ["zone", "mouvement", "sens", "rabatteurs"].includes(e.type) && (e.points || []).length);
    const zones = elements.filter((e) => e.forme === "polygone" && e.points.length > 2);
    const points = [
        ...postes.filter((p) => p.traque_id === traque.id).map((p) => [p.lat, p.lng]),
        ...elements.flatMap((e) => pointsLeLong(e.points, e.forme === "polygone")),
        ...(traque.mouvement || []), ...(traque.ligne_rabatteurs || []),
    ];
    return parcelles.filter((parcelle) => {
        if (parcelle.id === traque.parcelle_id) return true;
        const contour = parcelle.contour;
        if (!contour || contour.length < 3) return false;
        return points.some((p) => pointDansContour(p, contour)) || zones.some((z) => pointDansContour(contour[0], z.points));
    });
}

function parcellesDeBattue(battue, traques, postes, parcelles) {
    const ids = new Set([battue.parcelle_id]);
    traques.filter((t) => t.battue_id === battue.id).forEach((t) => parcellesDeTraque(t, postes, parcelles).forEach((p) => ids.add(p.id)));
    return parcelles.filter((p) => ids.has(p.id));
}

function parcellesDeChantier(chantier, parcelles) {
    return parcelles.filter((p) => p.id === chantier.parcelle_id
        || (p.contour || []).length > 2 && (chantier.points_interet || []).some((point) => pointDansContour([point.lat, point.lng], p.contour)));
}

/** Y a-t-il du monde sur le chantier ce jour-là ? Un chantier commencé et en retard est supposé continuer. */
function chantierActifLe(chantier, dateISO) {
    const { statut, date_debut: debut, date_fin_prevue: fin } = chantier;
    if (statut !== "Planifié" && statut !== "En cours") return false;
    if (debut && debut > dateISO) return false;
    if (statut === "Planifié") return !!debut && (!fin || fin >= dateISO);
    return !fin || fin >= dateISO || fin < aujourdhuiISO();
}

/** Les chantiers en cours sur une parcelle chassée le jour de cette battue : [{ chantier, parcelles }]. */
function chantiersPendantBattue(battue, { chantiers, traques, postes, parcelles }) {
    if (!battue.date_battue) return [];
    const chassees = parcellesDeBattue(battue, traques, postes, parcelles);
    return chantiers.filter((c) => chantierActifLe(c, battue.date_battue))
        .map((chantier) => ({ chantier, parcelles: parcellesDeChantier(chantier, chassees) }))
        .filter((c) => c.parcelles.length > 0);
}

/** Pourquoi ce chantier est en retard, ou "" s'il ne l'est pas. */
function retardChantier(chantier) {
    const jour = aujourdhuiISO();
    if (chantier.statut !== "Planifié" && chantier.statut !== "En cours") return "";
    if (chantier.date_fin_prevue && chantier.date_fin_prevue < jour) return `En retard, fin prévue le ${dateFrancaise(chantier.date_fin_prevue)}`;
    if (chantier.statut === "Planifié" && chantier.date_debut && chantier.date_debut < jour) return `Pas commencé, prévu le ${dateFrancaise(chantier.date_debut)}`;
    return "";
}
