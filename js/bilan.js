/**
 * Bilan d'une saison de chasse (page Chasse) : plan de chasse, journées et chasseurs, à imprimer,
 * et export d'une ligne par animal prélevé, lisible par Excel.
 */

let donneesBilan = null;

/** La saison va du 1er juillet au 30 juin. */
function saisonDeDate(dateISO) {
    const [a, m] = String(dateISO).split("-").map(Number);
    return m >= 7 ? `${a}-${a + 1}` : `${a - 1}-${a}`;
}

async function chargerBilan() {
    const tout = async (table) => (await clientSupabase.from(table).select()).data || [];
    const [prelevements, plans, battues, participants, traques] = await Promise.all(
        ["prelevements", "plans_chasse", "battues", "participants_battue", "traques"].map(tout));
    donneesBilan = { prelevements, plans, participants, traques, battues: battues.filter((b) => !b.est_modele && b.date_battue) };

    const saisons = [...new Set([saisonCourante(), ...plans.map((p) => p.saison), ...prelevements.map((p) => p.saison),
        ...donneesBilan.battues.map((b) => saisonDeDate(b.date_battue))])].filter(Boolean).sort().reverse();
    const liste = document.getElementById("champ-saison-bilan");
    const choisie = saisons.includes(liste.value) ? liste.value : saisonCourante();
    liste.innerHTML = saisons.map((s) => `<option>${echapper(s)}</option>`).join("");
    liste.value = choisie;
    liste.onchange = afficherBilan;
    document.getElementById("bouton-export-bilan").onclick = exporterBilan;
    afficherBilan();
}

function tableauBilan(titre, colonnes, lignes, vide) {
    return `<div class="carte bilan-bloc" style="margin-bottom:14px;"><h2 style="font-size:17px; margin-top:0;">${titre}</h2>
        ${lignes.length ? `<table class="tableau-donnees"><thead><tr>${colonnes.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>
        ${lignes.map((l) => `<tr>${l.map((v, i) => `<td data-etiquette="${colonnes[i]}">${v}</td>`).join("")}</tr>`).join("")}
        </tbody></table>` : `<p style="color:#888; margin:0;">${vide}</p>`}</div>`;
}

function afficherBilan() {
    const saison = document.getElementById("champ-saison-bilan").value;
    const d = donneesBilan;
    const prises = d.prelevements.filter((p) => p.saison === saison);
    const aujourdhui = new Date().toLocaleDateString("sv-SE");
    const journees = d.battues.filter((b) => saisonDeDate(b.date_battue) === saison && b.date_battue <= aujourdhui)
        .sort((a, b) => a.date_battue.localeCompare(b.date_battue));
    const nom = (ligne) => nomGibierDe(ligne, categoriesCache, especesCache);

    // Plan de chasse : les attributions et les prises d'un même gibier sont réunies sur une ligne.
    const gibiers = new Map();
    const gibier = (n) => gibiers.get(n) || gibiers.set(n, { attribue: null, pris: 0 }).get(n);
    d.plans.filter((p) => p.saison === saison).forEach((p) => { const g = gibier(nom(p)); g.attribue = (g.attribue || 0) + (p.attribution || 0); });
    prises.forEach((p) => { gibier(nom(p)).pris += 1; });
    const lignesGibier = [...gibiers].map(([n, g]) => {
        const reste = g.attribue === null ? "–" : g.attribue - g.pris;
        return [echapper(n), g.attribue === null ? "–" : g.attribue, g.pris,
            reste < 0 ? `<strong style="color:#a3442f;">${-reste} en trop</strong>` : reste];
    });

    const lignesJournees = journees.map((b) => {
        const duJour = prises.filter((p) => p.battue_id === b.id);
        const detail = new Map();
        duJour.forEach((p) => detail.set(nom(p), (detail.get(nom(p)) || 0) + 1));
        return [new Date(b.date_battue + "T00:00:00").toLocaleDateString("fr-FR"), echapper(b.secteur),
            d.participants.filter((x) => x.battue_id === b.id).length, d.traques.filter((t) => t.battue_id === b.id).length,
            duJour.length ? `<strong>${duJour.length}</strong> : ${[...detail].map(([n, q]) => `${q} ${echapper(n)}`).join(", ")}` : "0"];
    });

    const idsJournees = new Set(journees.map((b) => b.id));
    const lignesChasseurs = chasseursCache.map((c) => ({ c,
        jours: d.participants.filter((x) => x.chasseur_id === c.id && idsJournees.has(x.battue_id)).length,
        pris: prises.filter((p) => p.chasseur_id === c.id).length }))
        .filter((x) => x.jours || x.pris)
        .sort((a, b) => nomAffichePersonne(a.c).localeCompare(nomAffichePersonne(b.c), "fr"))
        .map((x) => [echapper(nomAffichePersonne(x.c)), x.jours, x.pris]);

    const compte = (n, mot) => `<strong>${n}</strong> ${mot}${n > 1 ? "s" : ""}`;
    document.getElementById("zone-bilan").innerHTML =
        `<h2 style="margin:4px 0 2px;">Bilan de la saison ${echapper(saison)}</h2>
        <p style="margin:0 0 14px;">${compte(journees.length, "journée")} de chasse, ${compte(prises.length, "animal").replace("animals", "animaux")} au tableau.</p>`
        + tableauBilan("Plan de chasse", ["Gibier", "Attribution", "Prélevé", "Reste"], lignesGibier, "Aucune attribution ni prélèvement pour cette saison.")
        + tableauBilan("Journées", ["Date", "Secteur", "Présents", "Traques", "Tableau"], lignesJournees, "Aucune battue passée pour cette saison.")
        + tableauBilan("Chasseurs", ["Chasseur", "Journées", "Animaux"], lignesChasseurs, "Aucune participation notée pour cette saison.");
}

/** Une case CSV : guillemets doublés, et jamais interprétée comme une formule par le tableur. */
function caseCsv(valeur) {
    let v = valeur === null || valeur === undefined ? "" : String(valeur);
    if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`;
    return `"${v.replace(/"/g, '""')}"`;
}

function exporterBilan() {
    const saison = document.getElementById("champ-saison-bilan").value;
    const d = donneesBilan;
    const lignes = d.prelevements.filter((p) => p.saison === saison)
        .sort((a, b) => String(a.date_prelevement).localeCompare(String(b.date_prelevement)))
        .map((p) => {
            const battue = d.battues.find((b) => b.id === p.battue_id);
            const traque = d.traques.find((t) => t.id === p.traque_id);
            const chasseur = chasseursCache.find((c) => c.id === p.chasseur_id);
            return [p.date_prelevement ? new Date(p.date_prelevement + "T00:00:00").toLocaleDateString("fr-FR") : "", p.saison,
                battue && battue.secteur, traque && (traque.nom || `Traque ${traque.numero}`), p.poste,
                nomGibierDe(p, categoriesCache, especesCache), p.commentaire, chasseur && nomAffichePersonne(chasseur), p.sexe,
                p.poids_kg === null || p.poids_kg === undefined ? "" : String(p.poids_kg).replace(".", ",")];
        });
    if (!lignes.length) { alert("Aucun animal prélevé pour cette saison : il n'y a rien à exporter."); return; }
    const entetes = ["Date", "Saison", "Secteur", "Traque", "Poste", "Gibier", "Précision", "Chasseur", "Sexe", "Poids (kg)"];
    // « ; » et la marque d'ordre des octets : ce qu'attend Excel réglé en français.
    const texte = "\uFEFF" + [entetes, ...lignes].map((l) => l.map(caseCsv).join(";")).join("\r\n");
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([texte], { type: "text/csv;charset=utf-8" }));
    lien.download = `prelevements_${saison}.csv`;
    lien.click();
    setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
}
