/** Gestion du domaine : l'année qui vient, les baux, les documents et le bilan annuel. */

const TAILLE_MAXI_DOCUMENT = 3 * 1024 * 1024;

let donneesGestion = {};
let echeanceEnEdition = null;
let bailEnEdition = null;

(async () => {
    const estConnecte = await protegerPage();
    if (!estConnecte) return;
    injecterNavigation("pages/gestion.html");
    afficherBandeauDemoSiBesoin();
    if (!await colonneExiste("echeances", "id")) {
        document.getElementById("base-ancienne").hidden = false;
        document.getElementById("contenu-gestion").hidden = true;
        return;
    }
    Object.entries({ echeance: enregistrerEcheance, bail: enregistrerBail, document: enregistrerDocument, operation: enregistrerOperation })
        .forEach(([nom, action]) => document.getElementById(`formulaire-${nom}`).addEventListener("submit", action));
    document.getElementById("champ-annee-bilan").addEventListener("change", afficherBilanAnnuel);
    await chargerGestion();

    const demande = new URLSearchParams(window.location.search);
    ouvrirOngletDemande();
    if (demande.get("echeance")) ouvrirEcheance(demande.get("echeance"));
})();

async function chargerGestion() {
    const tables = ["chantiers", "parcelles", "equipements", "baux_chasse", "chasseurs", "echeances", "prelevements", "documents", "operations"];
    const lues = await Promise.all(tables.map((t) => clientSupabase.from(t).select()));
    donneesGestion = Object.fromEntries(tables.map((t, i) => [t, lues[i].data || []]));
    donneesGestion.reglageDeclaration = await lireReglageDeclaration();
    afficherAnnee();
    afficherBaux();
    afficherDocuments();
    afficherAnnees();
    afficherBilanAnnuel();
}

function ligneVide(colonnes, texte) {
    return `<tr><td colspan="${colonnes}" style="text-align:center; color:#888;">${texte}</td></tr>`;
}

// ----------------------------------------------------------------------------
// L'année
// ----------------------------------------------------------------------------

function afficherAnnee() {
    const jour = aujourdhuiISO();
    const groupes = new Map();
    echeancesDuDomaine(donneesGestion, jour).forEach((e) => {
        const mois = new Date(e.date + "T12:00:00").toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
        const groupe = e.date < jour ? "En retard" : mois.charAt(0).toUpperCase() + mois.slice(1);
        if (!groupes.has(groupe)) groupes.set(groupe, []);
        groupes.get(groupe).push(e);
    });
    document.getElementById("liste-annee").innerHTML = [...groupes].map(([groupe, lignes]) => `
        <div class="carte"><h2 style="margin-top:0;">${groupe}</h2>
        <table class="tableau-donnees"><tbody>${lignes.map((e) => `<tr>
            <td data-etiquette="Date" class="${e.date < jour ? "a-surveiller" : ""}" style="width:110px;">${dateFrancaise(e.date)}</td>
            <td data-etiquette="Sujet" style="width:130px;">${e.genre}</td>
            <td data-etiquette="Quoi"><a href="${echapper(e.lien)}">${echapper(e.titre)}</a></td></tr>`).join("")}</tbody></table></div>`).join("")
        || '<div class="carte" style="text-align:center; color:#666;">Rien de daté dans les douze mois.</div>';
}

function ouvrirEcheance(id) {
    const e = typeof id === "string" ? donneesGestion.echeances.find((x) => x.id === id) : null;
    echeanceEnEdition = e ? e.id : null;
    document.getElementById("formulaire-echeance").reset();
    document.getElementById("message-modale-echeance").innerHTML = e
        ? `<div class="barre-outils"><button type="button" class="bouton bouton-principal" data-clic="solderEcheance()">C'est fait</button>
           <button type="button" class="bouton bouton-danger" data-clic="supprimerEcheance()">Supprimer</button></div>` : "";
    if (e) {
        document.getElementById("champ-titre-echeance").value = e.titre;
        document.getElementById("champ-date-echeance").value = e.date_echeance;
        document.getElementById("champ-annuelle-echeance").checked = !!e.chaque_annee;
        document.getElementById("champ-notes-echeance").value = e.notes || "";
    }
    ouvrirModale("modale-echeance");
}

async function enregistrerEcheance(evenement) {
    evenement.preventDefault();
    const valeurs = {
        titre: document.getElementById("champ-titre-echeance").value.trim(),
        date_echeance: document.getElementById("champ-date-echeance").value,
        chaque_annee: document.getElementById("champ-annuelle-echeance").checked,
        notes: document.getElementById("champ-notes-echeance").value.trim() || null,
    };
    if (!valeurs.titre || !valeurs.date_echeance) return;
    if (!await ecrireLigne("echeances", valeurs, echeanceEnEdition)) return;
    fermerModale("modale-echeance");
    await chargerGestion();
}

/** « C'est fait » : une échéance annuelle passe à l'année suivante, les autres disparaissent. */
async function solderEcheance() {
    const e = donneesGestion.echeances.find((x) => x.id === echeanceEnEdition);
    if (!e) return;
    if (e.chaque_annee) await ecrireLigne("echeances", { date_echeance: ajouterUnAn(e.date_echeance) }, e.id);
    else await clientSupabase.from("echeances").delete().eq("id", e.id);
    fermerModale("modale-echeance");
    await chargerGestion();
}

async function supprimerEcheance() {
    if (!confirm("Supprimer cette échéance ?")) return;
    await clientSupabase.from("echeances").delete().eq("id", echeanceEnEdition);
    fermerModale("modale-echeance");
    await chargerGestion();
}

// ----------------------------------------------------------------------------
// Baux
// ----------------------------------------------------------------------------

function afficherBaux() {
    const jour = aujourdhuiISO();
    const baux = [...donneesGestion.baux_chasse].sort((a, b) => String(a.date_fin || "9999").localeCompare(String(b.date_fin || "9999")));
    document.getElementById("corps-baux").innerHTML = baux.map((b) => `<tr>
        <td data-etiquette="Locataire"><strong>${echapper(b.locataire)}</strong></td>
        <td data-etiquette="Nature">${echapper(b.nature || "Chasse")}</td>
        <td data-etiquette="Périmètre">${echapper(b.perimetre)}</td>
        <td data-etiquette="Début">${dateFrancaise(b.date_debut)}</td>
        <td data-etiquette="Fin">${dateFrancaise(b.date_fin)}${b.date_fin && b.date_fin < jour ? '<span class="a-surveiller">Terminé</span>' : ""}</td>
        <td data-etiquette="Loyer annuel">${b.montant_annuel === null || b.montant_annuel === undefined ? "" : euros(b.montant_annuel)}</td>
        <td data-etiquette=""><button class="bouton bouton-secondaire" data-clic="ouvrirBail('${b.id}')">Modifier</button>
            <button class="bouton bouton-danger" data-clic="supprimerBail('${b.id}')">Supprimer</button></td></tr>`).join("")
        || ligneVide(7, "Aucun bail");
}

function ouvrirBail(id) {
    const b = typeof id === "string" ? donneesGestion.baux_chasse.find((x) => x.id === id) : null;
    bailEnEdition = b ? b.id : null;
    document.getElementById("formulaire-bail").reset();
    document.getElementById("message-modale-bail").innerHTML = "";
    if (b) {
        const champs = { locataire: b.locataire, nature: b.nature || "Chasse", montant: b.montant_annuel, perimetre: b.perimetre,
            debut: b.date_debut, fin: b.date_fin, notes: b.notes };
        Object.entries(champs).forEach(([nom, v]) => { document.getElementById(`champ-${nom}-bail`).value = v ?? ""; });
    }
    ouvrirModale("modale-bail");
}

async function enregistrerBail(evenement) {
    evenement.preventDefault();
    const lire = (nom) => document.getElementById(`champ-${nom}-bail`).value.trim() || null;
    const valeurs = { locataire: lire("locataire"), nature: lire("nature"), montant_annuel: nombreOuNull("champ-montant-bail"),
        perimetre: lire("perimetre"), date_debut: lire("debut"), date_fin: lire("fin"), notes: lire("notes") };
    const alerte = !valeurs.locataire ? "Le locataire est obligatoire."
        : valeurs.date_debut && valeurs.date_fin && valeurs.date_fin < valeurs.date_debut ? "La fin précède le début." : "";
    if (alerte) { document.getElementById("message-modale-bail").innerHTML = `<div class="message-alerte">${alerte}</div>`; return; }
    if (!await ecrireLigne("baux_chasse", valeurs, bailEnEdition)) return;
    fermerModale("modale-bail");
    await chargerGestion();
}

async function supprimerBail(id) {
    if (!confirm("Supprimer ce bail ?")) return;
    await clientSupabase.from("baux_chasse").delete().eq("id", id);
    await chargerGestion();
}

// ----------------------------------------------------------------------------
// Documents
// ----------------------------------------------------------------------------

function afficherDocuments() {
    const parcelle = (id) => (donneesGestion.parcelles.find((p) => p.id === id) || {}).nom;
    document.getElementById("corps-documents").innerHTML = [...donneesGestion.documents]
        .sort((a, b) => String(b.date_ajout || b.created_at).localeCompare(String(a.date_ajout || a.created_at))).map((d) => `<tr>
        <td data-etiquette="Titre"><strong>${echapper(d.titre)}</strong></td>
        <td data-etiquette="Type">${echapper(d.type_document)}</td>
        <td data-etiquette="Ajouté le">${dateFrancaise(d.date_ajout)}</td>
        <td data-etiquette="Parcelle">${echapper(parcelle(d.parcelle_id))}</td>
        <td data-etiquette=""><button class="bouton bouton-secondaire" data-clic="telechargerDocument('${d.id}')">Télécharger</button>
            <button class="bouton bouton-danger" data-clic="supprimerDocument('${d.id}')">Supprimer</button></td></tr>`).join("")
        || ligneVide(5, "Aucun document");
}

function ouvrirDocument() {
    document.getElementById("formulaire-document").reset();
    document.getElementById("message-modale-document").innerHTML = "";
    document.getElementById("champ-parcelle-document").innerHTML = '<option value="">Tout le domaine</option>'
        + donneesGestion.parcelles.map((p) => `<option value="${p.id}">${echapper(p.nom)}</option>`).join("");
    ouvrirModale("modale-document");
}

async function enregistrerDocument(evenement) {
    evenement.preventDefault();
    const message = document.getElementById("message-modale-document");
    const fichier = document.getElementById("champ-fichier-document").files[0];
    const titre = document.getElementById("champ-titre-document").value.trim();
    if (!fichier || !titre) return;
    const refuser = (texte) => { message.innerHTML = `<div class="message-alerte">${texte}</div>`; };
    if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(fichier.type)) return refuser("Seuls les PDF et les images (JPEG, PNG) sont acceptés.");
    if (fichier.size > TAILLE_MAXI_DOCUMENT && !fichier.type.startsWith("image/")) return refuser("Ce fichier dépasse 3 Mo.");
    let contenu;
    try {
        contenu = fichier.type.startsWith("image/") ? await reduirePhoto(fichier) : await new Promise((ok, ko) => {
            const lecteur = new FileReader();
            lecteur.onload = () => ok(lecteur.result);
            lecteur.onerror = () => ko(new Error("lecture impossible"));
            lecteur.readAsDataURL(fichier);
        });
    } catch (erreur) { return refuser(`Fichier non lu : ${erreur.message}.`); }
    const { data, error } = await clientSupabase.from("documents").insert({
        titre, type_document: document.getElementById("champ-type-document").value, chemin_fichier: fichier.name,
        parcelle_id: document.getElementById("champ-parcelle-document").value || null, date_ajout: aujourdhuiISO(),
    }).select().single();
    if (error) return;
    if (!await ecrireLigne("documents_contenu", { document_id: data.id, contenu })) {
        await clientSupabase.from("documents").delete().eq("id", data.id);   // pas de fiche sans son fichier
        return;
    }
    fermerModale("modale-document");
    await chargerGestion();
}

async function telechargerDocument(id) {
    const document_ = donneesGestion.documents.find((d) => d.id === id);
    const { data } = await clientSupabase.from("documents_contenu").select().eq("document_id", id);
    const contenu = data && data[0] && data[0].contenu;
    const forme = /^data:(application\/pdf|image\/(?:jpeg|png|webp));base64,(.*)$/.exec(contenu || "");
    if (!forme) { alert("Le fichier de ce document n'est pas disponible (réseau nécessaire)."); return; }
    const octets = Uint8Array.from(atob(forme[2]), (c) => c.charCodeAt(0));
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([octets], { type: forme[1] }));
    const extension = forme[1] === "application/pdf" ? "pdf" : forme[1].split("/")[1];
    lien.download = `${document_.titre.replace(/[\\/:*?"<>|]+/g, " ").trim()}.${extension}`;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(lien.href), 5000);
}

async function supprimerDocument(id) {
    if (!confirm("Supprimer ce document ?")) return;
    await clientSupabase.from("documents_contenu").delete().eq("document_id", id);
    await clientSupabase.from("documents").delete().eq("id", id);
    await chargerGestion();
}

// ----------------------------------------------------------------------------
// Bilan annuel
// ----------------------------------------------------------------------------

function afficherAnnees() {
    const courante = aujourdhuiISO().slice(0, 4);
    const annees = new Set([courante]);
    donneesGestion.operations.forEach((o) => annees.add(String(o.date_operation).slice(0, 4)));
    donneesGestion.chantiers.forEach((c) => { const d = c.date_fin_reelle || c.date_debut; if (d) annees.add(d.slice(0, 4)); });
    const champ = document.getElementById("champ-annee-bilan");
    const choisie = champ.value || courante;
    champ.innerHTML = [...annees].sort().reverse().map((a) => `<option>${a}</option>`).join("");
    champ.value = annees.has(choisie) ? choisie : courante;
}

async function afficherBilanAnnuel() {
    const annee = document.getElementById("champ-annee-bilan").value;
    const { postes, recettes, depenses } = bilanAnnuel(annee, { chantiers: donneesGestion.chantiers, baux: donneesGestion.baux_chasse, operations: donneesGestion.operations });
    const identite = await lireIdentite(clientSupabase);
    const montant = (n) => (n ? euros(n) : "");
    document.getElementById("feuille-bilan").innerHTML = `
        <div class="entete-bilan">${identite.blason ? `<img src="${echapper(identite.blason)}" alt="">` : ""}
            <div><h2 style="margin:0;">${echapper(identite.nom) || "Bilan du domaine"}</h2><div>Recettes et dépenses ${annee}</div></div></div>
        <table class="tableau-donnees"><thead><tr><th>Poste</th><th>Recettes</th><th>Dépenses</th></tr></thead><tbody>
        ${postes.map((p) => `<tr><td data-etiquette="Poste">${echapper(p.poste)}</td><td data-etiquette="Recettes">${montant(p.recettes)}</td><td data-etiquette="Dépenses">${montant(p.depenses)}</td></tr>`).join("") || ligneVide(3, "Rien d'enregistré cette année")}
        <tr><td data-etiquette="Poste"><strong>Total</strong></td><td data-etiquette="Recettes"><strong>${euros(recettes)}</strong></td><td data-etiquette="Dépenses"><strong>${euros(depenses)}</strong></td></tr>
        </tbody></table>
        <p style="font-size:18px;"><strong>Résultat : ${euros(Math.round((recettes - depenses) * 100) / 100)}</strong></p>
        <p style="font-size:12px; color:#6b6b60;">Récapitulatif établi d'après les saisies du site. Ce n'est pas un document comptable.</p>`;

    const lignes = donneesGestion.operations.filter((o) => String(o.date_operation).startsWith(annee)).sort((a, b) => b.date_operation.localeCompare(a.date_operation));
    document.getElementById("liste-operations").innerHTML = lignes.length ? `<h2 style="margin-top:0;">Saisies à la main</h2>
        <table class="tableau-donnees"><tbody>${lignes.map((o) => `<tr><td data-etiquette="Date">${dateFrancaise(o.date_operation)}</td>
            <td data-etiquette="Poste">${echapper(o.poste)}${o.libelle ? " : " + echapper(o.libelle) : ""}</td>
            <td data-etiquette="Montant">${o.sens === "recette" ? "+" : "-"} ${euros(o.montant)}</td>
            <td data-etiquette=""><button class="bouton bouton-danger" data-clic="supprimerOperation('${o.id}')">Supprimer</button></td></tr>`).join("")}</tbody></table>` : "";
    document.getElementById("liste-operations").hidden = !lignes.length;
}

function ouvrirOperation() {
    document.getElementById("formulaire-operation").reset();
    document.getElementById("message-modale-operation").innerHTML = "";
    document.getElementById("champ-date-operation").value = aujourdhuiISO();
    ouvrirModale("modale-operation");
}

async function enregistrerOperation(evenement) {
    evenement.preventDefault();
    const valeurs = {
        sens: document.getElementById("champ-sens-operation").value,
        date_operation: document.getElementById("champ-date-operation").value,
        poste: document.getElementById("champ-poste-operation").value,
        libelle: document.getElementById("champ-libelle-operation").value.trim() || null,
        montant: nombreOuNull("champ-montant-operation"),
    };
    if (!valeurs.date_operation || valeurs.montant === null) return;
    if (!await ecrireLigne("operations", valeurs)) return;
    fermerModale("modale-operation");
    await chargerGestion();
    document.getElementById("champ-annee-bilan").value = valeurs.date_operation.slice(0, 4);
    await afficherBilanAnnuel();
}

async function supprimerOperation(id) {
    if (!confirm("Supprimer cette ligne ?")) return;
    await clientSupabase.from("operations").delete().eq("id", id);
    await chargerGestion();
}
