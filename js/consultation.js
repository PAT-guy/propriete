/**
 * Page de consultation (lecture seule, sans connexion) d'une battue, via un lien
 * contenant un jeton secret (battues.jeton_lecture). Voir pages/plan-battue.html
 * (menu Partager, « Lien pour les chasseurs ») pour la génération du lien, et schema.sql pour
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
        afficherErreur("Lien incomplet : il manque la partie « jeton » de l'adresse. Demandez un nouveau lien à l'organisateur.");
        return;
    }

    // Le dernier état reçu est gardé sur le téléphone : en forêt, sans réseau, le lien s'ouvre quand même.
    const cleCopie = `foret_lien_${jeton}`;
    let copie = null;
    try { copie = JSON.parse(localStorage.getItem(cleCopie)); } catch (e) { /* aucune copie */ }
    let donnees, copieDu = null;
    try {
        const demandes = Promise.all(["battue_par_jeton", "traques_par_jeton", "postes_par_jeton", "categories_par_jeton",
            "contours_par_jeton",
            "identite_par_jeton"]   // les deux dernières manquent si schema.sql n'a pas été relancé : pas de zone, pas de blason
            .map((f) => clientLecture.rpc(f, { p_jeton: jeton })));
        // avec une copie sous la main, inutile d'attendre un réseau trop faible
        const reponses = await (copie ? Promise.race([demandes,
            new Promise((_, rejeter) => setTimeout(() => rejeter(new Error("réseau trop lent")), 8000))]) : demandes);
        const panne = reponses.slice(0, 4).find((r) => r.error);
        if (panne) throw new Error(panne.error.message);
        donnees = reponses.map((r) => r.data);
        try {
            if ((donnees[0] || []).length) localStorage.setItem(cleCopie, JSON.stringify({ date: new Date().toISOString(), donnees }));
            else localStorage.removeItem(cleCopie);   // lien remplacé : l'ancienne copie ne doit plus servir
        } catch (e) { /* navigation privée : pas de copie */ }
    } catch (erreur) {
        if (!copie) {
            afficherErreur("Impossible de charger cette battue : pas de réseau, ou réseau trop faible. Ouvrez ce lien une première fois avec du réseau, la veille par exemple : il restera ensuite lisible sans.");
            return;
        }
        donnees = copie.donnees;
        copieDu = copie.date;
    }
    let [battue, traques, postes, categories, contours, identites] = donnees;
    const identite = (identites && identites[0] && identites[0].config) || {};
    battue = (battue || [])[0];
    if (!battue) {
        afficherErreur("Ce lien ne fonctionne plus : il a peut-être été remplacé par un nouveau lien, ou la battue a été supprimée. Demandez un lien à jour à l'organisateur.");
        return;
    }
    if (copieDu) {
        const bandeau = document.createElement("div");
        bandeau.className = "message-alerte";
        bandeau.id = "copie-hors-ligne";
        bandeau.textContent = `Pas de réseau : voici la copie gardée sur ce téléphone le ${new Date(copieDu).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" })}. Elle n'est peut-être plus à jour.`;
        document.getElementById("zone-contenu").prepend(bandeau);
    }
    traques = (traques || []).slice().sort((a, b) => (a.numero || 0) - (b.numero || 0));
    postes = postes || [];
    categories = (categories || []).slice().sort((a, b) => (a.ordre || 0) - (b.ordre || 0));

    document.title = `Battue du ${formaterDate(battue.date_battue)}, Forêt & Chasse`;

    if (identite.blason) {
        const image = document.getElementById("entete-blason");
        image.src = identite.blason;
        image.hidden = false;
    }
    document.getElementById("entete-domaine").textContent = identite.nom || "";
    document.getElementById("entete-titre").textContent = `Battue du ${formaterDate(battue.date_battue)}`;
    document.getElementById("entete-secteur").textContent = battue.secteur || "";
    document.getElementById("entete-secteur").style.display = battue.secteur ? "" : "none";

    const infos = [];
    if (battue.lieu_rdv || battue.heure_rdv) infos.push(["Rendez-vous", [battue.lieu_rdv, heureFrancaise(battue.heure_rdv)].filter(Boolean).join(", ")]);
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
                l.choix && l.choix.length ? `<strong>${echapper(l.choix.length === 1 ? l.choix[0] : c.nom)}</strong>${l.choix.length > 1 ? `<br><small>${l.choix.map(echapper).join(", ")}</small>` : ""}` : `<strong>${echapper(c.nom)}</strong>`
            }${l.note ? `<br><small>${echapper(l.note)}</small>` : ""}</td>${avecNombre ? `<td>${l.nombre === null || l.nombre === undefined || l.nombre === "" ? "–" : echapper(l.nombre)}</td>` : ""}${avecSonnerie ? `<td>${echapper(c.sonnerie || "–")}</td>` : ""}</tr>`).join("")}
            </tbody></table>`;
    }

    const zonePlan = document.getElementById("zone-plan-chasse");
    zonePlan.innerHTML = htmlPlanChasse(planChasseCombine(battue.plan_jour, traques, categories)) || '<p style="color:#888;">Plan de chasse du jour non renseigné pour l\'instant.</p>';

    document.getElementById("zone-signaux").innerHTML = `
        <div class="consult-signal"><strong>Départ de battue</strong> : 1 coup long</div>
        <div class="consult-signal"><strong>Arrêt temporaire</strong> <small>(facultatif)</small> : 2 coups longs</div>
        <div class="consult-signal"><strong>Fin de battue</strong> : 3 coups longs</div>`;

    const zoneConsignes = document.getElementById("zone-consignes");
    const blocsTexte = [["Consignes de sécurité", reglesAJour(battue.regles_securite)], ["Instructions", battue.instructions]]
        .filter(([, texte]) => texte && texte.trim());
    zoneConsignes.style.display = blocsTexte.length ? "" : "none";
    zoneConsignes.innerHTML = blocsTexte.map(([titre, texte]) =>
        `<h2>${echapper(titre)}</h2><div class="consult-texte texte-riche">${htmlTexteRiche(texte)}</div>`).join("");

    // ------------------------------------------------------------------
    // Une carte et la liste des postes par traque
    // ------------------------------------------------------------------
    const cartesTraques = [];
    const cadragesTraques = [];
    const affectations = []; // un poste attribué = { nom, num, poste, traque, vehicule, position, carte, surligner }
    const zoneTraques = document.getElementById("zone-traques");
    if (traques.length === 0) {
        zoneTraques.innerHTML = '<p style="color:#888;">Aucune traque enregistrée pour cette battue.</p>';
    } else {
        zoneTraques.innerHTML = traques.map((t, i) => `
            <div class="carte consult-traque">
                <h2>Traque ${echapper(t.numero)}${t.nom ? ", " + echapper(t.nom) : ""}</h2>
                ${[t.conducteur && `Conducteur : ${echapper(t.conducteur)}`, t.chef_de_ligne && `Chef de ligne : ${echapper(t.chef_de_ligne)}`]
                    .filter(Boolean).map((l) => `<div style="font-size:14px;">${l}</div>`).join("")}
                ${t.vehicules ? `<div style="font-size:14px; white-space:pre-line;">${vehiculesDepuisTexte(t.vehicules).map((v) => echapper(`Véhicule : ${v.nom}${v.conducteur ? ` (${v.conducteur})` : ""}${v.postes ? `, postes ${v.postes}` : ""}`)).join("\n")}</div>` : ""}
                ${htmlPlanChasse(t.plan_jour) ? `<div style="margin-top:8px;"><strong style="font-size:14px;">Plan de chasse de cette traque</strong>${htmlPlanChasse(t.plan_jour)}</div>` : ""}
                <div class="consult-carte" id="carte-traque-${i}"></div>
                <div class="consult-postes" id="postes-traque-${i}"></div>
            </div>`).join("");

        traques.forEach((t, i) => {
            const carte = L.map(`carte-traque-${i}`, { attributionControl: false, zoomControl: true });
            creerFondsCarteIGN().planIGN.addTo(carte);
            cartesTraques.push(carte);
            const couche = L.featureGroup().addTo(carte);
            const couleur = couleurTraque(t.numero);

            const elements = elementsDeTraque(t);
            const numerosMouvants = indicesMouvants(elements);
            const mouvants = [];
            elements.forEach((element) => {
                const n = numerosMouvants[element.id || element.cle];
                dessinerElement(couche, element, t.numero, { numeroMouvant: n });
                if (element.type !== "poste_mouvant" || !(element.points || []).length) return;
                const m = { num: `M${n}`, nom: element.nom || `Poste mouvant ${n}`, chasseur_nom: element.chasseur_id ? element.chasseur_nom : null };
                mouvants.push(m);
                if (!m.chasseur_nom) return;
                let repere = null;
                affectations.push({ zone: { secteurs: [], raison: "mouvant" }, nom: m.chasseur_nom, num: m.num, poste: m.nom, traque: t, couleur: "#c2410c", mouvant: true, position: element.points[0], carte, indice: i,
                    surligner: (oui) => {
                        if (repere) { repere.remove(); repere = null; }
                        if (oui) repere = L.circleMarker(element.points[0], { radius: 24, color: "#ffb300", weight: 5, fill: false, interactive: false }).addTo(carte);
                    } });
            });
            (t.parkings || []).forEach((p) => {
                if (p.lat == null || p.lng == null) return;
                couche.addLayer(L.marker([p.lat, p.lng], { icon: iconePointCarte("🅿️", "#3a6b8a") }).bindTooltip(echapper(p.nom || "Parking"), { sticky: true }));
            });
            (t.acces || []).forEach((a) => {
                if (a.lat == null || a.lng == null) return;
                const m = L.marker([a.lat, a.lng], { icon: iconeAcces(a) });
                couche.addLayer(a.autre ? nomSurCarte(m, a) : m.bindTooltip(echapper(a.nom || "Accès"), { sticky: true }));
            });
            const postesTraque = trierPostesParNom(postes.filter((p) => p.traque_id === t.id));
            const contoursTraque = [
                ...(contours || []).filter((c) => c.traque_id === t.id).map((c) => c.contour),
                ...elements.filter((e) => e.type === "zone").map((e) => e.points),
            ];
            // un repère « Autre » peut être une maison ou des gens : par prudence, on l'évite comme un parking
            const parkings = [...(t.parkings || []), ...(t.acces || []).filter((a) => a.autre)].filter((p) => p.lat != null && p.lng != null).map((p) => [[p.lat, p.lng]]);
            const lignesMouvantes = elements.filter((e) => e.type === "poste_mouvant" && (e.points || []).length).map(pointsAffiches);
            postesTraque.forEach((p, k) => {
                const marqueur = L.marker([p.lat, p.lng], { icon: iconePosteCouleur(k + 1, couleur, 26) });
                if (p.chasseur_nom) {
                    const vehicule = vehiculePourPoste(t.vehicules, k + 1);
                    const autres = postesTraque.filter((x) => x !== p).map((x) => [[x.lat, x.lng]]);
                    const zone = calculerZoneTir([p.lat, p.lng], contoursTraque, [...autres, ...lignesMouvantes, ...parkings]);
                    let coucheTir = null;
                    affectations.push({ zone, nom: p.chasseur_nom, num: String(k + 1), poste: p.nom, traque: t, couleur, vehicule, position: [p.lat, p.lng], carte, indice: i,
                        surligner: (oui) => {
                            if (coucheTir) { coucheTir.remove(); coucheTir = null; }
                            if (oui && zone.secteurs.length) coucheTir = dessinerZoneTir(carte, [p.lat, p.lng], zone);
                            const icone = iconePosteCouleur(k + 1, couleur, oui ? 38 : 26);
                            if (oui) icone.options.className += " mon-poste";
                            marqueur.setIcon(icone).setZIndexOffset(oui ? 1000 : 0);
                        } });
                }
                couche.addLayer(marqueur.bindTooltip(echapper(p.nom) + (p.chasseur_nom ? ` : ${echapper(p.chasseur_nom)}` : ""), { sticky: true }));
            });
            const cadrerTout = () => {
                if (couche.getLayers().length > 0) carte.fitBounds(couche.getBounds().pad(0.15));
                else carte.setView([46.6, 2.5], 6);
            };
            cadragesTraques.push(cadrerTout);
            cadrerTout();
            document.getElementById(`postes-traque-${i}`).innerHTML = postesTraque.length + mouvants.length
                ? [...postesTraque.map((p, k) => ({ ...p, num: k + 1, fond: couleur })), ...mouvants.map((m) => ({ ...m, fond: "#c2410c" }))].map((p) => `<div><span class="consult-numero-poste" style="background:${p.fond};">${p.num}</span>${echapper(p.nom)}${p.chasseur_nom ? ` : ${echapper(p.chasseur_nom)}` : ""}</div>`).join("")
                : '<p style="color:#888; font-size:14px;">Aucun poste placé pour cette traque.</p>';
        });
    }

    document.getElementById("zone-chargement").style.display = "none";
    document.getElementById("zone-contenu").style.display = "block";
    // les cartes ont été créées dans une zone cachée : elles prennent leur vraie taille maintenant
    recadrer();
    preparerMonPoste();
    garderPourHorsLigne();

    /** La page et ses fichiers sont gardés par le service worker pour s'ouvrir sans réseau. */
    function garderPourHorsLigne() {
        if (!("serviceWorker" in navigator)) return;
        navigator.serviceWorker.register("../sw.js")
            .then(() => navigator.serviceWorker.ready)
            .then((inscription) => inscription.active.postMessage({ garder: [location.href,
                ...[...document.querySelectorAll("script[src], link[rel=stylesheet], link[rel=icon], img.leaflet-tile")].map((e) => e.src || e.href)] }))
            .catch((erreur) => console.warn("Mode hors ligne indisponible :", erreur));
    }

    function recadrer() {
        affectations.forEach((a) => a.surligner(false));
        cartesTraques.forEach((c, i) => { c.invalidateSize({ animate: false }); cadragesTraques[i](); });
    }

    // ------------------------------------------------------------------
    // « Où est mon poste ? » : le chasseur choisit son nom, le choix est retenu sur son téléphone
    // ------------------------------------------------------------------
    function preparerMonPoste() {
        const bloc = document.getElementById("zone-mon-poste");
        const noms = [...new Set(affectations.map((a) => a.nom))].sort((a, b) => a.localeCompare(b, "fr", { sensitivity: "base" }));
        bloc.style.display = noms.length ? "" : "none";
        if (!noms.length) return;
        const select = document.getElementById("champ-mon-nom");
        noms.forEach((n) => select.add(new Option(n, n)));
        const cle = "foret_mon_nom";
        let retenu = null;
        try { retenu = localStorage.getItem(cle); } catch (e) { /* navigation privée : on ne retient rien */ }
        if (noms.includes(retenu)) { select.value = retenu; montrer(retenu); }
        select.addEventListener("change", () => {
            try { if (select.value) localStorage.setItem(cle, select.value); else localStorage.removeItem(cle); } catch (e) { /* idem */ }
            montrer(select.value);
        });
    }

    function htmlZoneTir(zone) {
        const sans = {
            contour: "Zone de tir non calculée : le contour de la traque n'est pas disponible.",
            interieur: "Zone de tir non calculée : ce poste est à l'intérieur de la traque.",
            mouvant: "Zone de tir non calculée : vous vous déplacez pendant la traque.",
            aucune: "Aucune direction ne respecte les 30° d'après le plan.",
        }[zone.raison];
        if (sans) return `<div class="mon-poste-tir sans"><strong style="font-size:14px;">${sans}</strong><small>Demandez votre angle de tir au chef de ligne avant de charger.</small></div>`;
        return `<div class="mon-poste-tir"><strong style="font-size:14px;">Zone de tir en vert sur la carte, interdit en rouge</strong>
            <small>Calcul indicatif, à 30° des autres postes, des parkings, des repères « Autre » et de la traque. <strong style="font-size:inherit;">Il ne voit ni les maisons, ni les routes, ni le relief.</strong> Au poste, vérifiez vos 30° (5 pas, 3 pas) et suivez le chef de ligne.</small></div>`;
    }

    function montrer(nom) {
        recadrer();
        const zone = document.getElementById("mes-postes");
        const miens = affectations.filter((a) => a.nom === nom);
        zone.innerHTML = nom ? traques.map((t) => {
            const ici = miens.filter((a) => a.traque === t);
            const titre = `Traque ${echapper(t.numero)}${t.nom ? ", " + echapper(t.nom) : ""}`;
            if (!ici.length) return `<div class="mon-poste-ligne"><div class="mon-poste-texte"><small>${titre}</small><div>Pas de poste à votre nom</div></div></div>`;
            return ici.map((a) => `<div class="mon-poste-ligne">
                <span class="mon-poste-numero" style="background:${a.couleur};">${echapper(a.num)}</span>
                <div class="mon-poste-texte"><small>${titre}</small><strong>${echapper(a.poste)}</strong>
                    ${a.mouvant ? "<div>Poste mouvant : départ indiqué sur la carte</div>" : ""}
                    ${a.vehicule ? `<div>Emmené par ${echapper(a.vehicule.nom)}${a.vehicule.conducteur ? ` (${echapper(a.vehicule.conducteur)})` : ""}</div>` : ""}</div>
                <div class="mon-poste-actions">
                    <button type="button" class="bouton bouton-principal" data-carte="${affectations.indexOf(a)}">Voir sur la carte</button>
                    <a class="bouton bouton-secondaire" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&destination=${Number(a.position[0]).toFixed(6)},${Number(a.position[1]).toFixed(6)}">Itinéraire</a>
                </div>${htmlZoneTir(a.zone)}</div>`).join("");
        }).join("") : "";
        miens.forEach((a) => { a.surligner(true); a.carte.setView(a.position, 16, { animate: false }); });
        zone.querySelectorAll("[data-carte]").forEach((b) => b.addEventListener("click", () => {
            const a = affectations[Number(b.dataset.carte)];
            a.carte.setView(a.position, 16, { animate: false });
            document.getElementById(`carte-traque-${a.indice}`).scrollIntoView({ block: "center" });
        }));
    }
})();
