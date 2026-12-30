/**
 * Page d'accueil : les battues. Prochaine battue, modèles de battue
 * (traques et postes prédéfinis), battues à venir et passées.
 *
 * Un modèle est une ligne de la table battues avec est_modele = true et sans date.
 * Créer une battue depuis un modèle recopie la battue, ses traques et leurs postes.
 */

const MODELE_INSTRUCTIONS =
    "- Rendez-vous à l'heure indiquée au lieu de rendez-vous.\n"
    + "- Chacun rejoint son poste indiqué par le responsable avant le lancer des chiens.\n"
    + "- Respecter les consignes de sécurité en toutes circonstances.\n"
    + "- Signaux au cor : 1 coup long = départ, 2 coups longs = arrêt temporaire (facultatif), 3 coups longs = fin de battue.";

let chasseursCache = [];
let parcellesCache = [];
let battuesCache = [];
let modelesCache = [];
let participantsCache = [];
let traquesCache = [];
let postesTraqueCache = [];
let chantiersCache = [];
let prestatairesCache = [];

let battueEnEditionId = null;
let editionEstModele = false;

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/battues.html");
    afficherBandeauDemoSiBesoin();

    document.getElementById("formulaire-battue").addEventListener("submit", enregistrerBattue);
    document.getElementById("formulaire-nouvelle").addEventListener("submit", creerBattueDepuisFormulaire);
    afficherRappelSauvegarde();
    await chargerTout();

    // Arrivée depuis le cadastre : la battue s'ouvre avec la parcelle qui vient d'être créée.
    const parcelle = new URLSearchParams(window.location.search).get("parcelle");
    if (parcelle && parcellesCache.some((p) => p.id === parcelle)) {
        ouvrirCreationBattue("");
        document.getElementById("champ-parcelle-battue").value = parcelle;
        history.replaceState(null, "", window.location.pathname);
    }
})();

/** Rappelle de télécharger une sauvegarde si la dernière date de plus de 30 jours (ou n'existe pas). */
function afficherRappelSauvegarde() {
    let derniere = null;
    try { derniere = localStorage.getItem("foret_derniere_sauvegarde"); } catch (e) { /* stockage indisponible */ }
    const jours = derniere ? (Date.now() - new Date(derniere).getTime()) / 86400000 : Infinity;
    if (jours < 30) return;
    document.getElementById("zone-prochaine").insertAdjacentHTML("beforebegin", `
        <div class="carte sans-impression" style="background:#fff8e1; border-color:#f0e0a8; font-size:13px; margin-bottom:12px;">
            ${derniere ? `Dernière sauvegarde il y a ${Math.floor(jours)} jours.` : "Aucune sauvegarde téléchargée depuis cet appareil."}
            <a href="sauvegarde.html"><strong>Télécharger une sauvegarde</strong></a> pour ne rien perdre.
        </div>`);
}

function nomAffichePersonne(personne) {
    return personne.prenom ? `${personne.prenom} ${personne.nom}` : personne.nom;
}

function dateLocaleISO(date) {
    const mois = String(date.getMonth() + 1).padStart(2, "0");
    const jour = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${mois}-${jour}`;
}

function formaterDate(dateISO, longue) {
    if (!dateISO) return "";
    const [a, m, j] = dateISO.split("-").map(Number);
    return new Date(a, m - 1, j).toLocaleDateString("fr-FR", longue
        ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
        : { day: "2-digit", month: "2-digit", year: "numeric" });
}

// ----------------------------------------------------------------------------
// Chargement et affichage
// ----------------------------------------------------------------------------

async function chargerTout() {
    await chargerCategories();
    const [battues, chasseurs, parcelles, participants, traques, postes, chantiers, prestataires] = await Promise.all([
        clientSupabase.from("battues").select(),
        clientSupabase.from("chasseurs").select().order("nom"),
        clientSupabase.from("parcelles").select().order("nom"),
        clientSupabase.from("participants_battue").select(),
        clientSupabase.from("traques").select(),
        clientSupabase.from("postes_traque").select(),
        clientSupabase.from("chantiers").select(),
        clientSupabase.from("prestataires").select(),
    ]);
    const toutes = battues.data || [];
    modelesCache = toutes.filter((b) => b.est_modele).sort((a, b) => (a.nom_modele || "").localeCompare(b.nom_modele || "", "fr"));
    battuesCache = toutes.filter((b) => !b.est_modele);
    chasseursCache = chasseurs.data || [];
    parcellesCache = parcelles.data || [];
    participantsCache = participants.data || [];
    traquesCache = traques.data || [];
    postesTraqueCache = postes.data || [];
    chantiersCache = chantiers.data || [];
    prestatairesCache = prestataires.data || [];

    const lire = async (table) => (await clientSupabase.from(table).select()).data || [];
    [equipementsCache, signaturesCache, prelevementsCache] = await Promise.all(["equipements", "consignes_signees", "prelevements"].map(lire));
    reglageDeclaration = await lireReglageDeclaration();

    afficherProchaine();
    document.getElementById("zone-rappels").innerHTML = rappelsInterventions(parcellesCache) + rappelDeclarations();
    afficherModeles();
    afficherListes();
    afficherGuideDebut();
}

/** Tant qu'aucune battue datée n'existe, rappelle le principe : un modèle, puis une battue à chaque journée. */
function afficherGuideDebut() {
    const ancien = document.getElementById("guide-debut");
    if (ancien) ancien.remove();
    if (battuesCache.length > 0) return;
    const etapes = modelesCache.length === 0
        ? "<strong>1.</strong> Créez un modèle avec « Nouveau modèle » (par exemple le nom de votre battue), puis dessinez ses traques et ses postes avec le bouton « Plan ». <strong>2.</strong> Quand le modèle est prêt, « Nouvelle battue » en fait une journée datée."
        : `<strong>Votre modèle est prêt.</strong> Pour organiser une vraie journée (impression du livret, saisie des animaux), cliquez sur « Nouvelle battue » ou sur « Créer une battue » à côté d'un modèle, et choisissez la date.`;
    document.getElementById("zone-prochaine").insertAdjacentHTML("beforebegin", `
        <div class="carte sans-impression" id="guide-debut" style="background:#eef4e8; border-color:#c9dcbc; font-size:14px; line-height:1.55; margin-bottom:12px;">
            <strong>Pour commencer.</strong> ${etapes}
            <a href="aide.html"><strong>Lire le guide complet</strong></a>
        </div>`);
}

function nbTraquesDe(idBattue) {
    return traquesCache.filter((t) => t.battue_id === idBattue).length;
}

function nbPostesDe(idBattue) {
    const idsTraques = new Set(traquesCache.filter((t) => t.battue_id === idBattue).map((t) => t.id));
    return postesTraqueCache.filter((p) => idsTraques.has(p.traque_id)).length;
}

function participantsDe(idBattue) {
    return participantsCache
        .filter((p) => p.battue_id === idBattue)
        .map((p) => chasseursCache.find((c) => c.id === p.chasseur_id))
        .filter(Boolean);
}

let equipementsCache = [];
let signaturesCache = [];
let prelevementsCache = [];
let reglageDeclaration = null;

function rappelDeclarations() {
    const attendues = declarationsAttendues(prelevementsCache, reglageDeclaration);
    if (!attendues.length) return "";
    return `<ul class="alertes-battue sans-impression"><li><strong>${accorder(attendues.length, "prélèvement")} à déclarer</strong>,
        le premier avant le ${dateFrancaise(attendues[0].limite)}. <a href="chasse.html?onglet=prelevements">Voir</a></li></ul>`;
}

/** Ce qu'il faut régler avant cette battue : chantier sur une parcelle chassée, assurance périmée ce jour-là. */
function alertesBattue(b) {
    const alertes = chantiersPendantBattue(b, { chantiers: chantiersCache, traques: traquesCache, postes: postesTraqueCache, parcelles: parcellesCache })
        .map(({ chantier, parcelles }) => {
            const entreprise = prestatairesCache.find((p) => p.id === chantier.prestataire_id);
            return `<strong>Chantier ce jour-là</strong> sur ${echapper(parcelles.map((p) => p.nom).join(", "))} : « ${echapper(chantier.titre)} »`
                + (entreprise ? `. Prévenir ${echapper(entreprise.nom)}${entreprise.telephone ? ", " + echapper(entreprise.telephone) : ""}` : "") + ".";
        });
    const presents = [...new Set([...participantsDe(b.id), chasseursCache.find((c) => c.id === b.responsable_id)].filter(Boolean))];
    const noms = (liste) => echapper(liste.map(nomAffichePersonne).join(", "));
    const perimees = presents.filter((c) => c.assurance_validite && c.assurance_validite < b.date_battue);
    if (perimees.length) alertes.push(`<strong>Assurance expirée</strong> le jour de la battue : ${noms(perimees)}.`);
    // La validation du permis n'est vérifiée que si elle est suivie : au moins un chasseur validé pour la saison.
    const saison = saisonDeDate(b.date_battue);
    const nonValides = chasseursCache.some((c) => c.permis_validation_saison === saison)
        ? presents.filter((c) => c.permis_validation_saison !== saison) : [];
    if (nonValides.length) alertes.push(`<strong>Permis non validé</strong> pour ${saison} : ${noms(nonValides)}.`);
    const traques = new Set(traquesCache.filter((t) => t.battue_id === b.id).map((t) => t.id));
    const surMirador = postesSurMiradorDefaillant(postesTraqueCache.filter((p) => traques.has(p.traque_id)), equipementsCache);
    if (surMirador.length) alertes.push(`<strong>Mirador à ne pas utiliser en l'état</strong> : ${surMirador.map(({ poste, mirador }) =>
        `${echapper(poste.nom)} (« ${echapper(mirador.nom)} », ${ETATS_EQUIPEMENT[mirador.etat].toLowerCase()})`).join(", ")}.`);
    // Les signatures ne sont vérifiées que si elles sont suivies : au moins une a déjà été notée.
    const sans = signaturesCache.length ? chasseursSansSignature(presents, signaturesCache, saison) : [];
    if (sans.length) alertes.push(`<strong>Consignes non signées</strong> pour ${saison} : ${noms(sans)}.`);
    return alertes.length ? `<ul class="alertes-battue">${alertes.map((a) => `<li>${a}</li>`).join("")}</ul>` : "";
}

/** Mêmes actions, mêmes mots, partout où une battue apparaît. Le jour J, la saisie passe devant. */
function actionsBattue(b, jourJ) {
    const plan = `<a class="bouton ${jourJ ? "bouton-secondaire" : "bouton-principal"}" href="plan-battue.html?id=${b.id}">Plan</a>`;
    const saisie = `<a class="bouton ${jourJ ? "bouton-principal" : "bouton-secondaire"}" href="saisie.html?id=${b.id}">Saisie rapide</a>`;
    return `${jourJ ? saisie + plan : plan + saisie}
        ${menuActions("Imprimer", `
            <a href="impression.html?id=${b.id}&doc=livret" target="_blank">Livret A4 plié <small>à donner aux chasseurs</small></a>
            <a href="impression.html?id=${b.id}&doc=fiche" target="_blank">Fiche de gestion <small>pour l'organisateur</small></a>`)}
        ${menuActions("⋯", `
            <button type="button" data-clic="ouvrirModificationBattue('${b.id}')">Participants et infos</button>
            <button type="button" data-clic="enregistrerCommeModele('${b.id}')">Enregistrer comme modèle</button>
            <button type="button" class="danger" data-clic="supprimerBattue('${b.id}')">Supprimer</button>`, { titre: "Autres actions" })}`;
}

function afficherProchaine() {
    const zone = document.getElementById("zone-prochaine");
    const aujourdhui = dateLocaleISO(new Date());
    const aVenir = battuesCache.filter((b) => b.date_battue && b.date_battue >= aujourdhui)
        .sort((a, b) => a.date_battue.localeCompare(b.date_battue));
    if (aVenir.length === 0) {
        zone.innerHTML = `
            <div class="carte" style="text-align:center; color:#666;">
                Aucune battue prévue. Cliquez sur « Nouvelle battue » pour en créer une à partir d'un modèle.
            </div>`;
        return;
    }
    const b = aVenir[0];
    const responsable = chasseursCache.find((c) => c.id === b.responsable_id);
    const participants = participantsDe(b.id);
    const jours = Math.round((new Date(b.date_battue + "T00:00:00") - new Date(aujourdhui + "T00:00:00")) / 86400000);
    const delai = jours === 0 ? "Aujourd'hui" : jours === 1 ? "Demain" : `Dans ${jours} jours`;
    zone.innerHTML = `
        <div class="carte">
            <div style="font-size:13px; color:#6b6b60;">Prochaine battue, ${delai.toLowerCase()}</div>
            <div style="font-size:20px; font-weight:700; margin:2px 0;">${echapper(formaterDate(b.date_battue, true).replace(/^./, (l) => l.toUpperCase()))}${b.secteur ? ", " + echapper(b.secteur) : ""}</div>
            <div style="font-size:13px; color:#555; margin-bottom:8px;">
                ${b.lieu_rdv ? `Rendez-vous${b.heure_rdv ? " à " + heureFrancaise(b.heure_rdv) : ""} : ${echapper(b.lieu_rdv)}. ` : ""}${responsable ? `Responsable : ${echapper(nomAffichePersonne(responsable))}. ` : ""}${accorder(nbTraquesDe(b.id), "traque")}, ${accorder(nbPostesDe(b.id), "poste")}.
            </div>
            <div style="font-size:13px; margin-bottom:10px;">
                <strong>${accorder(participants.length, "participant")}</strong>${participants.length ? " : " + echapper(participants.map(nomAffichePersonne).join(", ")) : ""}
            </div>
            ${alertesBattue(b)}
            <div class="actions-battue">${actionsBattue(b, jours <= 0)}</div>
        </div>`;
}

function afficherModeles() {
    const corps = document.getElementById("corps-tableau-modeles");
    if (modelesCache.length === 0) {
        corps.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#888;">Aucun modèle. Créez-en un avec « Nouveau modèle », ou enregistrez une battue existante comme modèle.</td></tr>`;
        return;
    }
    corps.innerHTML = modelesCache.map((m) => `
        <tr>
            <td data-etiquette="Modèle"><strong>${echapper(m.nom_modele)}</strong></td>
            <td data-etiquette="Secteur">${echapper(m.secteur)}</td>
            <td data-etiquette="Traques">${nbTraquesDe(m.id)}</td>
            <td data-etiquette="Postes">${nbPostesDe(m.id)}</td>
            <td data-etiquette="">
                <div class="actions-battue compactes">
                    <button class="bouton bouton-principal" data-clic="ouvrirNouvelleBattue('${m.id}')">Créer une battue</button>
                    <a class="bouton bouton-secondaire" href="plan-battue.html?id=${m.id}">Plan</a>
                    ${menuActions("⋯", `
                        <button type="button" data-clic="ouvrirModificationBattue('${m.id}')">Modifier les informations</button>
                        <button type="button" class="danger" data-clic="supprimerBattue('${m.id}')">Supprimer</button>`, { titre: "Autres actions" })}
                </div>
            </td>
        </tr>
    `).join("");
}

function ligneBattue(b) {
    const responsable = chasseursCache.find((c) => c.id === b.responsable_id);
    return `
        <tr>
            <td data-etiquette="Date">${formaterDate(b.date_battue)}</td>
            <td data-etiquette="Secteur">${echapper(b.secteur)}${b.date_battue >= aujourdhuiISO() ? alertesBattue(b) : ""}</td>
            <td data-etiquette="Responsable">${responsable ? echapper(nomAffichePersonne(responsable)) : ""}</td>
            <td data-etiquette="Participants">${participantsDe(b.id).length}</td>
            <td data-etiquette="Traques">${nbTraquesDe(b.id)}</td>
            <td data-etiquette="">
                <div class="actions-battue compactes">${actionsBattue(b, false)}</div>
            </td>
        </tr>`;
}

function afficherListes() {
    const aujourdhui = dateLocaleISO(new Date());
    const avecDate = battuesCache.filter((b) => b.date_battue);
    const aVenir = avecDate.filter((b) => b.date_battue >= aujourdhui).sort((a, b) => a.date_battue.localeCompare(b.date_battue));
    const passees = avecDate.filter((b) => b.date_battue < aujourdhui).sort((a, b) => b.date_battue.localeCompare(a.date_battue));
    // la première est déjà mise en avant dans « Prochaine battue »
    const suivantes = aVenir.slice(1);
    document.getElementById("bloc-a-venir").style.display = suivantes.length ? "" : "none";
    document.getElementById("corps-tableau-a-venir").innerHTML = suivantes.map(ligneBattue).join("");
    document.getElementById("corps-tableau-passees").innerHTML = passees.length
        ? passees.map(ligneBattue).join("")
        : `<tr><td colspan="6" style="text-align:center; color:#888;">Aucune battue passée</td></tr>`;
}

// ----------------------------------------------------------------------------
// Nouvelle battue (depuis un modèle ou vierge)
// ----------------------------------------------------------------------------

function ouvrirNouvelleBattue(idModele) {
    document.getElementById("message-modale-nouvelle").innerHTML = "";
    document.getElementById("formulaire-nouvelle").reset();
    document.getElementById("champ-modele-nouvelle").innerHTML =
        '<option value="">Battue vierge</option>' +
        modelesCache.map((m) => `<option value="${m.id}">${echapper(m.nom_modele)}</option>`).join("");
    document.getElementById("champ-modele-nouvelle").value = idModele || (modelesCache[0] ? modelesCache[0].id : "");
    ouvrirModale("modale-nouvelle");
}

async function creerBattueDepuisFormulaire(evenement) {
    evenement.preventDefault();
    const idModele = document.getElementById("champ-modele-nouvelle").value;
    const date = document.getElementById("champ-date-nouvelle").value;
    if (!date) return;
    const bouton = document.getElementById("bouton-creer-nouvelle");
    bouton.disabled = true;
    try {
        fermerModale("modale-nouvelle");
        if (!idModele) {
            ouvrirCreationBattue(date);
            return;
        }
        const nouvelle = await copierBattue(idModele, { est_modele: false, nom_modele: null, date_battue: date });
        await chargerTout();
        // On enchaîne sur la fiche pour choisir le responsable et les participants du jour.
        await ouvrirModificationBattue(nouvelle.id);
    } catch (erreur) {
        console.error(erreur);
        alert("La battue n'a pas pu être créée : " + erreur.message);
    } finally {
        bouton.disabled = false;
    }
}

/** Recopie une battue avec ses traques et leurs postes (sans chasseurs ni participants ni prélèvements). */
async function copierBattue(idSource, surcharges) {
    const { data: source } = await clientSupabase.from("battues").select().eq("id", idSource).single();
    if (!source) throw new Error("Battue source introuvable.");
    // jeton_lecture doit rester unique : la copie en reçoit un nouveau (généré par défaut en base), jamais celui de la source.
    const { id: _id, created_at: _c, jeton_lecture: _j, ...champs } = source;
    const { data: nouvelle, error } = await clientSupabase.from("battues").insert({ ...champs, ...surcharges }).select().single();
    if (error || !nouvelle) throw new Error((error && error.message) || "Création impossible.");

    const { data: traques } = await clientSupabase.from("traques").select().eq("battue_id", idSource).order("numero");
    for (const traque of traques || []) {
        const { id: idTraque, created_at: _ct, ...champsTraque } = traque;
        // Un chasseur affecté à un poste mouvant ne se recopie pas (comme pour les postes fixes).
        if (Array.isArray(champsTraque.elements)) champsTraque.elements = champsTraque.elements.map((e) => (e.chasseur_id ? { ...e, chasseur_id: null } : e));
        const { data: nouvelleTraque } = await clientSupabase.from("traques").insert({ ...champsTraque, battue_id: nouvelle.id }).select().single();
        const { data: postes } = await clientSupabase.from("postes_traque").select().eq("traque_id", idTraque);
        if (postes && postes.length > 0) {
            await clientSupabase.from("postes_traque").insert(postes.map((p) => {
                const { id: _p, created_at: _cp, ...champsPoste } = p;
                return { ...champsPoste, traque_id: nouvelleTraque.id, chasseur_id: null };
            }));
        }
    }
    return nouvelle;
}

async function enregistrerCommeModele(id) {
    const source = battuesCache.find((b) => b.id === id);
    if (!source) return;
    const nom = prompt("Nom du modèle :", source.secteur || "Ma battue");
    if (!nom || !nom.trim()) return;
    try {
        await copierBattue(id, { est_modele: true, nom_modele: nom.trim(), date_battue: null, responsable_id: null });
        await chargerTout();
    } catch (erreur) {
        alert("Le modèle n'a pas pu être enregistré : " + erreur.message);
    }
}

// ----------------------------------------------------------------------------
// Formulaire battue / modèle
// ----------------------------------------------------------------------------

function preparerFormulaire(estModele, idResponsable) {
    editionEstModele = estModele;
    document.getElementById("message-modale-battue").innerHTML = "";
    document.getElementById("ligne-nom-modele").style.display = estModele ? "" : "none";
    document.getElementById("bloc-date-battue").style.display = estModele ? "none" : "";
    document.getElementById("bloc-participants").style.display = estModele ? "none" : "";
    document.getElementById("bloc-plan-jour").style.display = "";
    document.getElementById("champ-parcelle-battue").innerHTML = '<option value="">Non précisé</option>' +
        parcellesCache.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join("");
    document.getElementById("champ-responsable-battue").innerHTML = '<option value="">Non précisé</option>' +
        chasseursCache.filter((c) => c.actif || c.id === idResponsable).map((c) => `<option value="${c.id}">${echapper(nomAffichePersonne(c))}</option>`).join("");
}

function remplirListeParticipantsCochables(idsCoches) {
    const zone = document.getElementById("liste-participants-cochables");
    // Un chasseur devenu inactif reste listé là où il a participé : sinon l'enregistrement le retirerait.
    const actifs = chasseursCache.filter((c) => c.actif || idsCoches.includes(c.id));
    if (actifs.length === 0) {
        zone.innerHTML = '<em style="color:#888;">Aucun chasseur actif. Ajoutez des chasseurs dans la page Chasse.</em>';
        return;
    }
    zone.innerHTML = actifs.map((c) => `
        <label style="display:block; padding:3px 0;">
            <input type="checkbox" value="${c.id}" class="case-participant" ${idsCoches.includes(c.id) ? "checked" : ""}>
            ${echapper(nomAffichePersonne(c))}
        </label>
    `).join("");
}

function reprendreTextesTypes() {
    document.getElementById("champ-securite-battue").value = MODELE_REGLES_SECURITE;
    document.getElementById("champ-instructions-battue").value = MODELE_INSTRUCTIONS;
}

function ouvrirCreationBattue(date) {
    battueEnEditionId = null;
    preparerFormulaire(false);
    document.getElementById("titre-modale-battue").textContent = "Nouvelle battue";
    document.getElementById("formulaire-battue").reset();
    document.getElementById("champ-date-battue").value = date || "";
    document.getElementById("champ-securite-battue").value = MODELE_REGLES_SECURITE;
    document.getElementById("champ-instructions-battue").value = MODELE_INSTRUCTIONS;
    remplirListeParticipantsCochables([]);
    remplirPlanJour(null);
    ouvrirModale("modale-battue");
}

function ouvrirCreationModele() {
    battueEnEditionId = null;
    preparerFormulaire(true);
    document.getElementById("titre-modale-battue").textContent = "Nouveau modèle de battue";
    document.getElementById("formulaire-battue").reset();
    document.getElementById("champ-securite-battue").value = MODELE_REGLES_SECURITE;
    document.getElementById("champ-instructions-battue").value = MODELE_INSTRUCTIONS;
    remplirPlanJour(null);
    ouvrirModale("modale-battue");
}

async function ouvrirModificationBattue(id) {
    const battue = [...battuesCache, ...modelesCache].find((b) => b.id === id);
    if (!battue) return;
    battueEnEditionId = id;
    preparerFormulaire(!!battue.est_modele, battue.responsable_id);
    document.getElementById("titre-modale-battue").textContent = battue.est_modele ? "Modifier le modèle" : "Modifier la battue";
    document.getElementById("champ-nom-modele").value = battue.nom_modele || "";
    document.getElementById("champ-date-battue").value = battue.date_battue || "";
    document.getElementById("champ-secteur-battue").value = battue.secteur || "";
    document.getElementById("champ-parcelle-battue").value = battue.parcelle_id || "";
    document.getElementById("champ-responsable-battue").value = battue.responsable_id || "";
    document.getElementById("champ-lieu-rdv-battue").value = battue.lieu_rdv || "";
    document.getElementById("champ-heure-rdv-battue").value = battue.heure_rdv || "";
    document.getElementById("champ-securite-battue").value = reglesAJour(battue.regles_securite) || MODELE_REGLES_SECURITE;
    document.getElementById("champ-instructions-battue").value = battue.instructions || MODELE_INSTRUCTIONS;
    document.getElementById("champ-notes-battue").value = battue.notes || "";
    if (!battue.est_modele) remplirListeParticipantsCochables(participantsDe(id).map((c) => c.id));
    remplirPlanJour(battue.plan_jour);
    ouvrirModale("modale-battue");
}

async function enregistrerBattue(evenement) {
    evenement.preventDefault();
    const message = document.getElementById("message-modale-battue");
    const nomModele = document.getElementById("champ-nom-modele").value.trim();
    const date = document.getElementById("champ-date-battue").value;
    if (editionEstModele && !nomModele) {
        message.innerHTML = '<div class="message-alerte">Le nom du modèle est obligatoire.</div>';
        return;
    }
    if (!editionEstModele && !date) {
        message.innerHTML = '<div class="message-alerte">La date est obligatoire.</div>';
        return;
    }

    // Les parkings enregistrés au niveau de la battue (ancienne version) ne sont pas touchés :
    // les parkings se placent désormais traque par traque, dans le plan de battue.
    const valeurs = {
        est_modele: editionEstModele,
        nom_modele: editionEstModele ? nomModele : null,
        date_battue: editionEstModele ? null : date,
        secteur: document.getElementById("champ-secteur-battue").value.trim() || null,
        parcelle_id: document.getElementById("champ-parcelle-battue").value || null,
        responsable_id: document.getElementById("champ-responsable-battue").value || null,
        lieu_rdv: document.getElementById("champ-lieu-rdv-battue").value.trim() || null,
        heure_rdv: document.getElementById("champ-heure-rdv-battue").value || null,
        regles_securite: document.getElementById("champ-securite-battue").value.trim() || null,
        instructions: document.getElementById("champ-instructions-battue").value.trim() || null,
        notes: document.getElementById("champ-notes-battue").value.trim() || null,
        plan_jour: lirePlanJour(),
    };

    let idBattue = battueEnEditionId;
    if (idBattue) {
        await clientSupabase.from("battues").update(valeurs).eq("id", idBattue);
    } else {
        const { data } = await clientSupabase.from("battues").insert(valeurs).select().single();
        idBattue = data.id;
    }

    if (!editionEstModele) {
        const idsParticipants = Array.from(document.querySelectorAll(".case-participant:checked")).map((c) => c.value);
        // Ajouter d'abord, retirer ensuite : une coupure ne vide pas la liste des participants.
        const { data: anciens, error: erreurLecture } = await clientSupabase.from("participants_battue").select().eq("battue_id", idBattue);
        let erreur = erreurLecture;
        const nouveaux = idsParticipants.filter((c) => !(anciens || []).some((a) => a.chasseur_id === c));
        if (!erreur && nouveaux.length > 0) {
            ({ error: erreur } = await clientSupabase.from("participants_battue").insert(
                nouveaux.map((chasseurId) => ({ battue_id: idBattue, chasseur_id: chasseurId }))
            ));
        }
        const retires = (anciens || []).filter((a) => !idsParticipants.includes(a.chasseur_id)).map((a) => a.id);
        if (!erreur && retires.length > 0) ({ error: erreur } = await clientSupabase.from("participants_battue").delete().in("id", retires));
        if (erreur) {
            message.innerHTML = `<div class="message-alerte">Participants non enregistrés : ${echapper(erreur.message)}</div>`;
            return;
        }
    }

    fermerModale("modale-battue");
    await chargerTout();
}

async function supprimerBattue(id) {
    const estModele = modelesCache.some((m) => m.id === id);
    const question = estModele
        ? "Supprimer ce modèle, ses traques et ses postes ? Les battues déjà créées avec ce modèle ne changent pas."
        : "Supprimer cette battue, ses traques, ses postes et ses participants ?";
    if (!confirm(question)) return;
    const { data: traques } = await clientSupabase.from("traques").select().eq("battue_id", id);
    for (const traque of traques || []) {
        await clientSupabase.from("postes_traque").delete().eq("traque_id", traque.id);
    }
    await clientSupabase.from("prelevements").update({ traque_id: null }).eq("battue_id", id);
    await clientSupabase.from("traques").delete().eq("battue_id", id);
    await clientSupabase.from("participants_battue").delete().eq("battue_id", id);
    await clientSupabase.from("versions_plan").delete().eq("battue_id", id);
    await clientSupabase.from("prelevements").update({ battue_id: null }).eq("battue_id", id);
    await clientSupabase.from("battues").delete().eq("id", id);
    await chargerTout();
}

// ----------------------------------------------------------------------------
// Plan de chasse du jour et catégories (avec leur sonnerie)
// ----------------------------------------------------------------------------

function remplirPlanJour(planJour) {
    const zone = document.getElementById("liste-plan-jour");
    if (categoriesCache.length === 0) {
        zone.innerHTML = '<em style="color:#888;">Aucune catégorie : ajoutez-en avec « Gérer le gibier et les sonneries ».</em>';
        return;
    }
    const parId = new Map((planJour || []).map((l) => [l.id, l]));
    zone.innerHTML = categoriesCache.map((c) => {
        const ligne = parId.get(c.id) || {};
        const choix = ligne.choix || [];
        const precisions = c.precisions || [];
        return `<div class="ligne-plan-jour" data-id="${c.id}" style="padding:4px 0; border-bottom:1px solid #eee;">
            <label style="display:flex; align-items:center; gap:8px; font-weight:600; margin:0;">
                <input type="checkbox" class="plan-autorise" ${ligne.autorise ? "checked" : ""}>
                <span style="flex:1;">${echapper(c.nom)}</span>
                <span style="font-weight:400; color:#666;">${c.sonnerie ? "sonnerie " + echapper(c.sonnerie) : "sans sonnerie"}</span>
                <input type="number" class="plan-nombre" min="0" placeholder="À tirer" value="${echapper(ligne.nombre)}" style="width:80px; padding:3px 6px;" title="Nombre d'animaux à tirer (facultatif)">
            </label>
            ${precisions.length ? `<div style="margin:3px 0 0 26px; font-size:12px;">${precisions.map((p) =>
                `<label style="margin-right:12px; font-weight:400;"><input type="checkbox" class="plan-precision" value="${echapper(p)}" ${choix.includes(p) ? "checked" : ""}> ${echapper(p)}</label>`).join("")}</div>` : ""}
        </div>`;
    }).join("");
}

function lirePlanJour() {
    const lignes = Array.from(document.querySelectorAll("#liste-plan-jour .ligne-plan-jour")).map((el) => ({
        id: el.dataset.id,
        autorise: el.querySelector(".plan-autorise").checked,
        nombre: el.querySelector(".plan-nombre").value === "" ? null : Number(el.querySelector(".plan-nombre").value),
        choix: Array.from(el.querySelectorAll(".plan-precision:checked")).map((c) => c.value),
    }));
    return lignes.length ? lignes : null;
}

/** Après la gestion des catégories : met à jour les cases du formulaire en gardant ce qui est déjà coché. */
function rafraichirPlanJourDepuisFormulaire() {
    remplirPlanJour(lirePlanJour());
}

// Aperçu des règles de sécurité mises en forme, calculé à l'ouverture puis à chaque frappe
(() => {
    const champ = document.getElementById("champ-securite-battue");
    const volet = document.querySelector(".apercu-regles");
    if (!champ || !volet) return;
    const maj = () => { if (volet.open) document.getElementById("apercu-securite-battue").innerHTML = htmlTexteRiche(champ.value); };
    champ.addEventListener("input", maj);
    volet.addEventListener("toggle", maj);
})();
