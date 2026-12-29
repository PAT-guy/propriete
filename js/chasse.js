/**
 * Module Gestion de la chasse : chasseurs, plan de chasse et carnet de prélèvements.
 * Les battues ont leur propre page (battues.js).
 */

let chasseursCache = [];
let especesCache = [];
let battuesCache = [];

let chasseurEnEditionId = null;
let planEnEditionId = null;
let prelevementEnEditionId = null;
let plansCache = [];
let prelevementsCache = [];
let complements = false;    // bracelet et validation du permis : colonnes ajoutées après coup à la base
let saisonChoisie = null;   // "" : toutes les saisons

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/chasse.html");
    afficherBandeauDemoSiBesoin();

    complements = await montrerComplements();
    document.getElementById("saison-permis").textContent = saisonCourante();
    await chargerSuiviChasse();
    await chargerChasseurs();
    await chargerCategories();
    await chargerEspeces();
    saisonChoisie = saisonCourante();
    await chargerBattuesPourSelect();
    await rechargerPlanEtPrelevements();

    document.getElementById("formulaire-chasseur").addEventListener("submit", enregistrerChasseur);
    document.getElementById("formulaire-plan").addEventListener("submit", enregistrerPlan);
    document.getElementById("formulaire-prelevement").addEventListener("submit", enregistrerPrelevement);
    document.getElementById("champ-date-prelevement").addEventListener("change", (e) => {
        if (e.target.value) document.getElementById("champ-saison-prelevement").value = saisonDeDate(e.target.value);
    });
    ouvrirOngletDemande();
})();

function onChangementOnglet(idOnglet) {
    if (idOnglet === "onglet-carte") afficherCarteAnimaux();
    if (idOnglet === "onglet-plan" || idOnglet === "onglet-prelevements") rechargerPlanEtPrelevements();
    if (idOnglet === "onglet-bilan") chargerBilan();
}

function nomAffichePersonne(personne) {
    return personne.prenom ? `${personne.prenom} ${personne.nom}` : personne.nom;
}

function saisonCourante() {
    return saisonDeDate(aujourdhuiISO());
}

// ----------------------------------------------------------------------------
// Chasseurs
// ----------------------------------------------------------------------------

async function chargerChasseurs() {
    const { data } = await clientSupabase.from("chasseurs").select().order("nom");
    chasseursCache = (data || []).sort((a, b) => !!b.actif - !!a.actif);   // les inactifs à la fin
    remplirTableauChasseurs();
}

function remplirTableauChasseurs() {
    const corps = document.getElementById("corps-tableau-chasseurs");
    if (chasseursCache.length === 0) {
        corps.innerHTML = `<tr><td colspan="7" style="text-align:center; color:#888;">Aucun chasseur</td></tr>`;
        return;
    }
    corps.innerHTML = chasseursCache.map((c) => `
        <tr>
            <td data-etiquette="Nom">${echapper(nomAffichePersonne(c))}</td>
            <td data-etiquette="Téléphone">${echapper(c.telephone)}</td>
            <td data-etiquette="Permis">${echapper(c.numero_permis)}${c.permis_validation_saison === saisonCourante() ? " <small>validé</small>" : ""}</td>
            <td data-etiquette="Assurance">${etatAssuranceChasseur(c)}</td>
            <td data-etiquette="Statut">${c.actif ? "Actif" : "Inactif"}</td>
            ${celluleSignature(c)}
            <td data-etiquette="">
                <button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="ouvrirModificationChasseur('${c.id}')">Modifier</button>
                <button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerChasseur('${c.id}')">Supprimer</button>
            </td>
        </tr>
    `).join("");
}

/** Texte HTML de l'état de l'assurance : valide (avec la date), expirée en rouge, ou non renseignée. */
function etatAssuranceChasseur(chasseur) {
    if (!chasseur.assurance_validite) {
        return chasseur.assurance_assureur
            ? `${echapper(chasseur.assurance_assureur)}, validité non renseignée`
            : '<span style="color:#888;">Non renseignée</span>';
    }
    const date = new Date(chasseur.assurance_validite);
    const dateFormatee = date.toLocaleDateString("fr-FR");
    const fin = new Date(date);
    fin.setHours(23, 59, 59, 999);
    const assureur = chasseur.assurance_assureur ? `${echapper(chasseur.assurance_assureur)}, ` : "";
    return fin < new Date()
        ? `<span style="color:#a3442f; font-weight:600;">${assureur}expirée le ${dateFormatee}</span>`
        : chasseur.assurance_validite <= dansJoursISO(30)
        ? `<span style="color:#8a5a00; font-weight:600;">${assureur}expire bientôt, le ${dateFormatee}</span>`
        : `${assureur}jusqu'au ${dateFormatee}`;
}

function ouvrirCreationChasseur() {
    chasseurEnEditionId = null;
    document.getElementById("titre-modale-chasseur").textContent = "Nouveau chasseur";
    document.getElementById("formulaire-chasseur").reset();
    document.getElementById("champ-actif-chasseur").checked = true;
    document.getElementById("message-modale-chasseur").innerHTML = "";
    ouvrirModale("modale-chasseur");
}

function ouvrirModificationChasseur(id) {
    const chasseur = chasseursCache.find((c) => c.id === id);
    if (!chasseur) return;
    chasseurEnEditionId = id;
    document.getElementById("titre-modale-chasseur").textContent = "Modifier le chasseur";
    document.getElementById("message-modale-chasseur").innerHTML = "";
    document.getElementById("champ-nom-chasseur").value = chasseur.nom || "";
    document.getElementById("champ-prenom-chasseur").value = chasseur.prenom || "";
    document.getElementById("champ-telephone-chasseur").value = chasseur.telephone || "";
    document.getElementById("champ-permis-chasseur").value = chasseur.numero_permis || "";
    document.getElementById("champ-permis-valide-chasseur").checked = chasseur.permis_validation_saison === saisonCourante();
    document.getElementById("champ-adhesion-chasseur").value = chasseur.date_adhesion || "";
    document.getElementById("champ-assureur-chasseur").value = chasseur.assurance_assureur || "";
    document.getElementById("champ-contrat-assurance-chasseur").value = chasseur.assurance_numero_contrat || "";
    document.getElementById("champ-validite-assurance-chasseur").value = chasseur.assurance_validite || "";
    document.getElementById("champ-actif-chasseur").checked = !!chasseur.actif;
    ouvrirModale("modale-chasseur");
}

async function enregistrerChasseur(evenement) {
    evenement.preventDefault();
    const nom = document.getElementById("champ-nom-chasseur").value.trim();
    if (!nom) {
        document.getElementById("message-modale-chasseur").innerHTML = '<div class="message-alerte">Le nom est obligatoire.</div>';
        return;
    }
    const valeurs = {
        nom,
        prenom: document.getElementById("champ-prenom-chasseur").value.trim() || null,
        telephone: document.getElementById("champ-telephone-chasseur").value.trim() || null,
        numero_permis: document.getElementById("champ-permis-chasseur").value.trim() || null,
        date_adhesion: document.getElementById("champ-adhesion-chasseur").value || null,
        assurance_assureur: document.getElementById("champ-assureur-chasseur").value.trim() || null,
        assurance_numero_contrat: document.getElementById("champ-contrat-assurance-chasseur").value.trim() || null,
        assurance_validite: document.getElementById("champ-validite-assurance-chasseur").value || null,
        actif: document.getElementById("champ-actif-chasseur").checked,
    };
    if (complements) {
        // Décocher n'efface que la validation de cette saison, pas celle d'une saison passée.
        const avant = chasseursCache.find((c) => c.id === chasseurEnEditionId);
        if (document.getElementById("champ-permis-valide-chasseur").checked) valeurs.permis_validation_saison = saisonCourante();
        else if (avant && avant.permis_validation_saison === saisonCourante()) valeurs.permis_validation_saison = null;
    }
    if (!await ecrireLigne("chasseurs", valeurs, chasseurEnEditionId)) return;
    fermerModale("modale-chasseur");
    await chargerChasseurs();
}

/** Un chasseur qui a déjà participé devient inactif : le supprimer l'effacerait aussi des battues passées. */
async function supprimerChasseur(id) {
    const chasseur = chasseursCache.find((c) => c.id === id);
    if (!chasseur) return;
    const nom = nomAffichePersonne(chasseur);
    const [participations, prises, postes] = await Promise.all(["participants_battue", "prelevements", "postes_traque"]
        .map((table) => clientSupabase.from(table).select().eq("chasseur_id", id)));
    if (participations.error || prises.error || postes.error) {
        alert("Suppression annulée : impossible de vérifier ses battues passées. Réessayez avec du réseau.");
        return;
    }
    const traces = [participations.data.length && accorder(participations.data.length, "battue"),
        prises.data.length && accorder(prises.data.length, "prélèvement"),
        postes.data.length && accorder(postes.data.length, "poste")].filter(Boolean).join(", ");
    if (traces && chasseur.actif) {
        if (!confirm(`${nom} figure déjà dans l'historique (${traces}).\n\nOK : le rendre inactif. Il n'est plus proposé, l'historique reste complet.`)) return;
        await clientSupabase.from("chasseurs").update({ actif: false }).eq("id", id);
    } else {
        if (!confirm(traces
            ? `Supprimer définitivement ${nom} ? Son nom disparaîtra aussi de l'historique (${traces}).`
            : `Supprimer ${nom} ?`)) return;
        await clientSupabase.from("chasseurs").delete().eq("id", id);
    }
    await chargerChasseurs();
}

// ----------------------------------------------------------------------------
// Espèces + Plan de chasse
// ----------------------------------------------------------------------------

async function chargerEspeces() {
    // Les anciennes espèces ne servent plus qu'à nommer les lignes saisies avant les catégories.
    const { data } = await clientSupabase.from("especes_gibier").select().order("nom");
    especesCache = data || [];
    remplirSelectsGibier();
}

function remplirSelectsGibier() {
    const options = optionsCategories();
    document.getElementById("champ-espece-plan").innerHTML = options;
    document.getElementById("champ-espece-prelevement").innerHTML = options;
}

/** Après la gestion du gibier : met à jour les listes et les tableaux. */
async function rechargerGibier() {
    remplirSelectsGibier();
    await rechargerPlanEtPrelevements();
}

/** Lit les attributions et les prélèvements, puis affiche ceux de la saison choisie. */
async function rechargerPlanEtPrelevements() {
    const [plans, prelevements] = await Promise.all([
        clientSupabase.from("plans_chasse").select().order("saison", { ascending: false }),
        clientSupabase.from("prelevements").select().order("date_prelevement", { ascending: false }),
    ]);
    plansCache = plans.data || [];
    prelevementsCache = prelevements.data || [];
    changerSaison(saisonChoisie);
}

function changerSaison(saison) {
    saisonChoisie = saison;
    const saisons = [...new Set([saisonCourante(), saison, ...plansCache.map((p) => p.saison), ...prelevementsCache.map((p) => p.saison)])]
        .filter(Boolean).sort().reverse();
    document.querySelectorAll(".choix-saison").forEach((liste) => {
        liste.innerHTML = saisons.map((s) => `<option value="${echapper(s)}">Saison ${echapper(s)}</option>`).join("") + '<option value="">Toutes les saisons</option>';
        liste.value = saison;
    });
    afficherPlan();
    afficherPrelevements();
    afficherDeclarations();
    if (document.getElementById("onglet-carte").classList.contains("actif")) afficherCarteAnimaux();
}

/** Après un enregistrement : la ligne doit être visible, même si elle est d'une autre saison que celle affichée. */
async function montrerSaison(saison) {
    if (saisonChoisie && saisonChoisie !== saison) saisonChoisie = saison;
    await rechargerPlanEtPrelevements();
}

const deLaSaison = (ligne) => !saisonChoisie || ligne.saison === saisonChoisie;

function afficherPlan() {
    const plans = plansCache.filter(deLaSaison);

    const corps = document.getElementById("corps-tableau-plan");
    if (plans.length === 0) {
        corps.innerHTML = `<tr><td colspan="5" style="text-align:center; color:#888;">Aucune attribution${saisonChoisie ? " pour cette saison" : ""}</td></tr>`;
        return;
    }

    corps.innerHTML = plans.map((plan) => {
        const realise = prelevementsCache.filter((p) => prelevementCompte(p, plan)).length;
        const depasse = realise > 0 && realise >= (plan.attribution || 0);
        return `
            <tr>
                <td data-etiquette="Saison">${echapper(plan.saison)}</td>
                <td data-etiquette="Gibier">${echapper(nomGibierDe(plan, categoriesCache, especesCache))}${ancienneLigne(plan)}</td>
                <td data-etiquette="Attribution">${plan.attribution}</td>
                <td data-etiquette="Réalisé" style="${depasse ? "color:#a3442f; font-weight:600;" : ""}">${realise} / ${plan.attribution}</td>
                <td data-etiquette="">
                    ${boutonConvertir(plan)}
                    <button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="ouvrirModificationPlan('${plan.id}')">Modifier</button>
                    <button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerPlan('${plan.id}')">Supprimer</button>
                </td>
            </tr>
        `;
    }).join("");
}

/** Une ancienne ligne, saisie par espèce, garde son espèce tant qu'on ne lui choisit pas de catégorie. */
function choisirGibier(idListe, ligne) {
    const ancienne = ligne && !ligne.categorie_id;
    document.getElementById(idListe).innerHTML =
        (ancienne ? `<option value="ancienne">${echapper(nomGibierDe(ligne, categoriesCache, especesCache))} (ancienne saisie par espèce)</option>` : "")
        + optionsCategories(ligne && ligne.categorie_id);
}

function lireGibier(idListe) {
    const categorie = document.getElementById(idListe).value;
    return categorie && categorie !== "ancienne" ? { categorie_id: categorie, espece_id: null } : {};
}

function ouvrirCreationPlan() {
    ouvrirPlan(null);
}

function ouvrirModificationPlan(id) {
    const plan = plansCache.find((p) => p.id === id);
    if (plan) ouvrirPlan(plan);
}

function ouvrirPlan(plan) {
    planEnEditionId = plan ? plan.id : null;
    document.getElementById("formulaire-plan").reset();
    document.getElementById("titre-modale-plan").textContent = plan ? "Modifier l'attribution" : "Nouvelle attribution";
    choisirGibier("champ-espece-plan", plan);
    document.getElementById("champ-saison-plan").value = plan ? plan.saison : saisonChoisie || saisonCourante();
    if (plan) document.getElementById("champ-attribution-plan").value = plan.attribution || 0;
    document.getElementById("message-modale-plan").innerHTML = "";
    ouvrirModale("modale-plan");
}

async function enregistrerPlan(evenement) {
    evenement.preventDefault();
    const message = document.getElementById("message-modale-plan");
    const saison = document.getElementById("champ-saison-plan").value.trim();
    if (!saison) {
        message.innerHTML = '<div class="message-alerte">La saison est obligatoire.</div>';
        return;
    }
    const gibier = lireGibier("champ-espece-plan");
    if (gibier.categorie_id && plansCache.some((p) => p.id !== planEnEditionId && p.saison === saison && p.categorie_id === gibier.categorie_id)) {
        message.innerHTML = '<div class="message-alerte">Ce gibier a déjà une attribution pour cette saison : modifiez-la plutôt que d\'en ajouter une.</div>';
        return;
    }
    const valeurs = { saison, ...gibier, attribution: parseInt(document.getElementById("champ-attribution-plan").value) || 0 };
    if (!await ecrireLigne("plans_chasse", valeurs, planEnEditionId)) return;
    fermerModale("modale-plan");
    await montrerSaison(saison);
}

async function supprimerPrelevement(id) {
    if (!confirm("Supprimer ce prélèvement ?")) return;
    await clientSupabase.from("prelevements").delete().eq("id", id);
    await rechargerPlanEtPrelevements();
}

/** Ancienne attribution saisie par espèce : la rattache à la catégorie de même nom, si elle existe. */
async function convertirPlan(id) {
    const { data: plan } = await clientSupabase.from("plans_chasse").select().eq("id", id).single();
    if (!plan) return;
    const espece = especesCache.find((e) => e.id === plan.espece_id);
    const categorie = espece && categoriesCache.find((c) => c.nom.toLowerCase() === espece.nom.toLowerCase());
    if (!categorie) return;
    await clientSupabase.from("plans_chasse").update({ categorie_id: categorie.id, espece_id: null }).eq("id", id);
    await rechargerPlanEtPrelevements();
}

async function supprimerPlan(id) {
    if (!confirm("Supprimer cette attribution ?")) return;
    await clientSupabase.from("plans_chasse").delete().eq("id", id);
    await rechargerPlanEtPrelevements();
}

async function chargerBattuesPourSelect() {
    const { data } = await clientSupabase.from("battues").select();
    battuesCache = (data || [])
        .filter((b) => !b.est_modele && b.date_battue)
        .sort((a, b) => b.date_battue.localeCompare(a.date_battue));
}

// ----------------------------------------------------------------------------
// Prélèvements
// ----------------------------------------------------------------------------

function afficherPrelevements() {
    const prelevements = prelevementsCache.filter(deLaSaison);

    const corps = document.getElementById("corps-tableau-prelevements");
    if (prelevements.length === 0) {
        corps.innerHTML = `<tr><td colspan="8" style="text-align:center; color:#888;">Aucun prélèvement${saisonChoisie ? " pour cette saison" : ""}</td></tr>`;
        return;
    }

    corps.innerHTML = prelevements.map((p) => {
        const chasseur = chasseursCache.find((c) => c.id === p.chasseur_id);
        return `
            <tr>
                <td data-etiquette="Date">${new Date(p.date_prelevement).toLocaleDateString("fr-FR")}</td>
                <td data-etiquette="Gibier">${echapper(nomGibierDe(p, categoriesCache, especesCache))}${p.commentaire ? ` <small style="color:#6b6b60;">(${echapper(p.commentaire)})</small>` : ""}</td>
                <td data-etiquette="Bracelet">${echapper(p.bracelet)}</td>
                <td data-etiquette="Poste">${echapper(p.poste)}</td>
                <td data-etiquette="Chasseur">${chasseur ? echapper(nomAffichePersonne(chasseur)) : ""}</td>
                <td data-etiquette="Sexe">${echapper(p.sexe)}</td>
                <td data-etiquette="Poids">${p.poids_kg ? p.poids_kg.toFixed(1) + " kg" : ""}</td>
                <td data-etiquette="">
                    <button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="ouvrirModificationPrelevement('${p.id}')">Modifier</button>
                    <button class="bouton bouton-danger" style="padding:4px 8px;" data-clic="supprimerPrelevement('${p.id}')">Supprimer</button>
                </td>
            </tr>
        `;
    }).join("");
}

function ouvrirCreationPrelevement() {
    ouvrirPrelevement(null);
}

function ouvrirModificationPrelevement(id) {
    const prelevement = prelevementsCache.find((p) => p.id === id);
    if (prelevement) ouvrirPrelevement(prelevement);
}

function ouvrirPrelevement(p) {
    prelevementEnEditionId = p ? p.id : null;
    const champ = (nom) => document.getElementById(`champ-${nom}-prelevement`);
    document.getElementById("formulaire-prelevement").reset();
    document.getElementById("titre-modale-prelevement").textContent = p ? "Modifier le prélèvement" : "Nouveau prélèvement";
    document.getElementById("message-modale-prelevement").innerHTML = "";
    choisirGibier("champ-espece-prelevement", p);

    champ("chasseur").innerHTML = '<option value="">Non précisé</option>' +
        chasseursCache.filter((c) => c.actif || (p && c.id === p.chasseur_id))
            .map((c) => `<option value="${c.id}">${echapper(nomAffichePersonne(c))}</option>`).join("");
    champ("battue").innerHTML = '<option value="">Hors battue</option>' +
        battuesCache.map((b) => `<option value="${b.id}">${dateFrancaise(b.date_battue)}${b.secteur ? ", " + echapper(b.secteur) : ""}</option>`).join("");

    champ("date").value = p ? p.date_prelevement : aujourdhuiISO();
    champ("saison").value = p ? p.saison : saisonCourante();
    if (p) {
        champ("chasseur").value = p.chasseur_id || "";
        champ("battue").value = p.battue_id || "";
        champ("poste").value = p.poste || "";
        champ("sexe").value = p.sexe || "Indéterminé";
        champ("poids").value = p.poids_kg ?? "";
        champ("bracelet").value = p.bracelet || "";
        champ("commentaire").value = p.commentaire || "";
    }
    ouvrirModale("modale-prelevement");
}

async function enregistrerPrelevement(evenement) {
    evenement.preventDefault();
    const champ = (nom) => document.getElementById(`champ-${nom}-prelevement`);
    const saison = champ("saison").value.trim();
    const date = champ("date").value;
    if (!saison || !date) {
        document.getElementById("message-modale-prelevement").innerHTML = '<div class="message-alerte">La date et la saison sont obligatoires.</div>';
        return;
    }
    const valeurs = {
        date_prelevement: date,
        saison,
        ...lireGibier("champ-espece-prelevement"),
        chasseur_id: champ("chasseur").value || null,
        battue_id: champ("battue").value || null,
        poste: champ("poste").value.trim() || null,
        sexe: champ("sexe").value,
        poids_kg: nombreOuNull("champ-poids-prelevement"),
        commentaire: champ("commentaire").value.trim() || null,
    };
    // La traque appartient à la battue : si la battue change, l'ancienne traque n'a plus de sens.
    const avant = prelevementsCache.find((p) => p.id === prelevementEnEditionId);
    if (avant && avant.battue_id !== valeurs.battue_id) valeurs.traque_id = null;
    if (complements) {
        valeurs.bracelet = champ("bracelet").value.trim() || null;
        const autre = valeurs.bracelet && prelevementsCache.find((p) => p.id !== prelevementEnEditionId && p.saison === saison && p.bracelet === valeurs.bracelet);
        if (autre && !confirm(`Le bracelet ${valeurs.bracelet} est déjà noté sur un animal du ${dateFrancaise(autre.date_prelevement)}. Enregistrer quand même ?`)) return;
    }
    if (!await ecrireLigne("prelevements", valeurs, prelevementEnEditionId)) return;
    fermerModale("modale-prelevement");
    await montrerSaison(saison);
}

/** Mention des attributions anciennes (saisies par espèce, avant les catégories) : leur réalisé ne compte que les anciens prélèvements. */
function ancienneLigne(plan) {
    return plan.categorie_id ? "" : ' <small style="color:#a3442f;">(ancienne saisie par espèce)</small>';
}

function boutonConvertir(plan) {
    if (plan.categorie_id) return "";
    const espece = especesCache.find((e) => e.id === plan.espece_id);
    const categorie = espece && categoriesCache.find((c) => c.nom.toLowerCase() === espece.nom.toLowerCase());
    return categorie
        ? `<button class="bouton bouton-secondaire" style="padding:4px 8px;" data-clic="convertirPlan('${plan.id}')" title="Compter les prélèvements de la catégorie ${echapper(categorie.nom)}">Passer à « ${echapper(categorie.nom)} »</button>`
        : "";
}
