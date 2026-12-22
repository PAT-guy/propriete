/**
 * Page de consultation (lecture seule, sans connexion) d'une battue, via un lien
 * contenant un jeton secret (battues.jeton_lecture). Voir pages/plan-battue.html
 * (bouton « Lien de consultation ») pour la génération du lien, et schema.sql pour
 * les fonctions battue_par_jeton / traques_par_jeton / postes_par_jeton /
 * categories_par_jeton qui limitent ce qui est lisible sans compte.
 *
 * N'utilise pas js/supabase-client.js (qui exige une connexion) : ce fichier crée
 * son propre client, avec les mêmes réglages que le reste du site.
 */

const clientLecture = modeDemonstrationActif()
    ? new ClientSupabaseDemo()
    : window.supabase.createClient(CONFIG_SUPABASE_URL, CONFIG_SUPABASE_ANON_KEY);

function afficherErreur(texte) {
    document.getElementById("zone-chargement").style.display = "none";
    const zone = document.getElementById("zone-erreur");
    zone.style.display = "block";
    zone.textContent = texte;
}

function formaterDate(date) {
    if (!date) return "";
    return new Date(date + "T00:00:00").toLocaleDateString("fr-FR", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

(async () => {
    const parametres = new URLSearchParams(window.location.search);
    const jeton = parametres.get("jeton");
    if (!jeton) {
        afficherErreur("Lien incomplet : il manque la partie « jeton » de l'adresse. Demande un nouveau lien à l'organisateur.");
        return;
    }

    let battue, traques, postes, categories;
    try {
        [{ data: battue }, { data: traques }, { data: postes }, { data: categories }] = await Promise.all([
            clientLecture.rpc("battue_par_jeton", { p_jeton: jeton }),
            clientLecture.rpc("traques_par_jeton", { p_jeton: jeton }),
            clientLecture.rpc("postes_par_jeton", { p_jeton: jeton }),
            clientLecture.rpc("categories_par_jeton", { p_jeton: jeton }),
        ]);
    } catch (erreur) {
        afficherErreur("Impossible de charger cette battue : " + (erreur.message || erreur) + ". Vérifie ta connexion et réessaie.");
        return;
    }
    battue = (battue || [])[0];
    if (!battue) {
        afficherErreur("Ce lien ne fonctionne plus : il a peut-être été remplacé par un nouveau lien, ou la battue a été supprimée. Demande un lien à jour à l'organisateur.");
        return;
    }
    traques = (traques || []).slice().sort((a, b) => (a.numero || 0) - (b.numero || 0));
    postes = postes || [];
    categories = (categories || []).slice().sort((a, b) => (a.ordre || 0) - (b.ordre || 0));

    document.title = `Battue du ${formaterDate(battue.date_battue)} — Forêt & Chasse`;

    document.getElementById("entete-titre").textContent = `Battue du ${formaterDate(battue.date_battue)}`;
    document.getElementById("entete-secteur").textContent = battue.secteur || "";
    document.getElementById("entete-secteur").style.display = battue.secteur ? "" : "none";

    const infos = [];
    if (battue.lieu_rdv || battue.heure_rdv) infos.push(["Rendez-vous", [battue.lieu_rdv, battue.heure_rdv].filter(Boolean).join(" à ")]);
    if (battue.responsable_nom) infos.push(["Responsable", battue.responsable_nom]);
    document.getElementById("entete-infos").innerHTML = infos.map(([libelle, valeur]) =>
        `<div><span class="consult-etiquette">${echapper(libelle)}</span><div>${echapper(valeur)}</div></div>`).join("");

    // ------------------------------------------------------------------
    // Plan de chasse du jour (mêmes règles d'affichage que sur le livret imprimé)
    // ------------------------------------------------------------------
    /** Rend le tableau du plan de chasse (catégories autorisées, nombre, sonnerie) pour un plan_jour donné. */
    function htmlPlanChasse(plan) {
        const lignesPlan = categories.map((c) => ({ c, l: (plan || []).find((x) => x.id === c.id) })).filter((x) => x.l && x.l.autorise);
        if (lignesPlan.length === 0) return null;
        const avecNombre = lignesPlan.some((x) => x.l.nombre !== null && x.l.nombre !== undefined && x.l.nombre !== "");
        const avecSonnerie = lignesPlan.some((x) => x.c.sonnerie);
        return `<table class="tableau-donnees"><thead><tr><th>Gibier</th>${avecNombre ? "<th>À tirer</th>" : ""}${avecSonnerie ? "<th>Sonnerie</th>" : ""}</tr></thead><tbody>
            ${lignesPlan.map(({ c, l }) => `<tr><td>${
                l.choix && l.choix.length ? `<strong>${echapper(l.choix.length === 1 ? l.choix[0] : c.nom)}</strong>${l.choix.length > 1 ? `<br><small>${l.choix.map(echapper).join(" · ")}</small>` : ""}` : `<strong>${echapper(c.nom)}</strong>`
            }${l.note ? `<br><small>${echapper(l.note)}</small>` : ""}</td>${avecNombre ? `<td>${l.nombre === null || l.nombre === undefined || l.nombre === "" ? "–" : echapper(l.nombre)}</td>` : ""}${avecSonnerie ? `<td>${echapper(c.sonnerie || "–")}</td>` : ""}</tr>`).join("")}
            </tbody></table>`;
    }

    const zonePlan = document.getElementById("zone-plan-chasse");
    zonePlan.innerHTML = htmlPlanChasse(planChasseCombine(battue.plan_jour, traques, categories)) || '<p style="color:#888;">Plan de chasse du jour non renseigné pour l\'instant.</p>';

    document.getElementById("zone-signaux").innerHTML = `
        <div class="consult-signal"><strong>Départ de battue</strong> — 1 coup long</div>
        <div class="consult-signal"><strong>Arrêt temporaire</strong> <small>(facultatif)</small> — 2 coups longs</div>
        <div class="consult-signal"><strong>Fin de battue</strong> — 3 coups longs</div>`;

    const zoneConsignes = document.getElementById("zone-consignes");
    const blocsTexte = [["Consignes de sécurité", reglesAJour(battue.regles_securite)], ["Instructions", battue.instructions]]
        .filter(([, texte]) => texte && texte.trim());
    zoneConsignes.style.display = blocsTexte.length ? "" : "none";
    zoneConsignes.innerHTML = blocsTexte.map(([titre, texte]) =>
        `<h2>${echapper(titre)}</h2><div class="consult-texte texte-riche">${htmlTexteRiche(texte)}</div>`).join("");

    // ------------------------------------------------------------------
    // Une carte et la liste des postes par traque
    // ------------------------------------------------------------------
    const zoneTraques = document.getElementById("zone-traques");
    if (traques.length === 0) {
        zoneTraques.innerHTML = '<p style="color:#888;">Aucune traque enregistrée pour cette battue.</p>';
    } else {
        zoneTraques.innerHTML = traques.map((t, i) => `
            <div class="carte consult-traque">
                <h2>Traque ${echapper(t.numero)}${t.nom ? " — " + echapper(t.nom) : ""}</h2>
                ${[t.conducteur && `Conducteur : ${echapper(t.conducteur)}`, t.chef_de_ligne && `Chef de ligne : ${echapper(t.chef_de_ligne)}`]
                    .filter(Boolean).map((l) => `<div style="font-size:14px;">${l}</div>`).join("")}
                ${t.vehicules ? `<div style="font-size:14px; white-space:pre-line;">${echapper(t.vehicules)}</div>` : ""}
                ${htmlPlanChasse(t.plan_jour) ? `<div style="margin-top:8px;"><strong style="font-size:14px;">Plan de chasse de cette traque</strong>${htmlPlanChasse(t.plan_jour)}</div>` : ""}
                <div class="consult-carte" id="carte-traque-${i}"></div>
                <div class="consult-postes" id="postes-traque-${i}"></div>
            </div>`).join("");

        traques.forEach((t, i) => {
            const carte = L.map(`carte-traque-${i}`, { attributionControl: false, zoomControl: true });
            creerFondsCarteIGN().planIGN.addTo(carte);
            const couche = L.featureGroup().addTo(carte);
            const couleur = couleurTraque(t.numero);

            elementsDeTraque(t).forEach((element) => dessinerElement(couche, element, t.numero));
            (t.parkings || []).forEach((p) => {
                if (p.lat == null || p.lng == null) return;
                couche.addLayer(L.marker([p.lat, p.lng], { icon: iconePointCarte("🅿️", "#3a6b8a") }).bindTooltip(echapper(p.nom || "Parking"), { sticky: true }));
            });
            (t.acces || []).forEach((a) => {
                if (a.lat == null || a.lng == null) return;
                couche.addLayer(L.marker([a.lat, a.lng], { icon: iconePointCarte("➜", "#8a6d3a") }).bindTooltip(echapper(a.nom || "Accès"), { sticky: true }));
            });
            const postesTraque = trierPostesParNom(postes.filter((p) => p.traque_id === t.id));
            postesTraque.forEach((p, k) => {
                couche.addLayer(L.marker([p.lat, p.lng], { icon: iconePosteCouleur(k + 1, couleur, 26) })
                    .bindTooltip(echapper(p.nom) + (p.chasseur_nom ? ` — ${echapper(p.chasseur_nom)}` : ""), { sticky: true }));
            });

            if (couche.getLayers().length > 0) carte.fitBounds(couche.getBounds().pad(0.15));
            else carte.setView([46.6, 2.5], 6);

            document.getElementById(`postes-traque-${i}`).innerHTML = postesTraque.length
                ? postesTraque.map((p, k) => `<div><span class="consult-numero-poste" style="background:${couleur};">${k + 1}</span>${echapper(p.nom)}${p.chasseur_nom ? ` — ${echapper(p.chasseur_nom)}` : ""}</div>`).join("")
                : '<p style="color:#888; font-size:14px;">Aucun poste placé pour cette traque.</p>';
        });
    }

    document.getElementById("zone-chargement").style.display = "none";
    document.getElementById("zone-contenu").style.display = "block";
})();
