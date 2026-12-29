/**
 * Animaux marqués sur le plan, depuis la saisie rapide : où l'animal est tombé, ou le dernier endroit où le
 * blessé a été vu. Sans réseau, un nouveau repère attend sur l'appareil et part au retour de la connexion.
 * Utilise « d » (la battue chargée) de saisie.js.
 */

const CLE_FILE_ANIMAUX = "foret_file_animaux";

let animauxBattue = [];
let carteAnimaux = null;
let coucheAnimaux = null;
let animalEnEdition = null;      // ligne en cours de saisie (nouvelle ou existante)

function lireFileAnimaux() {
    try { return JSON.parse(localStorage.getItem(CLE_FILE_ANIMAUX)) || []; } catch (e) { return []; }
}

function ecrireFileAnimaux(file) {
    ecrireStockage(CLE_FILE_ANIMAUX, JSON.stringify(file));
}

async function initialiserAnimaux() {
    if (!await colonneExiste("animaux", "id")) return;
    document.getElementById("bloc-animaux").hidden = false;
    document.getElementById("formulaire-animal").addEventListener("submit", enregistrerAnimalMarque);
    document.getElementById("champ-etat-animal").innerHTML = Object.entries(ETATS_ANIMAL).map(([v, e]) => `<option value="${v}">${e.libelle}</option>`).join("");
    document.getElementById("champ-etat-animal").addEventListener("change", majChampsSang);
    window.addEventListener("online", envoyerFileAnimaux);

    const cle = `foret_animaux_${d.battue.id}`;
    try {
        if (!navigator.onLine) throw new Error("hors ligne");
        const { data, error } = await clientSupabase.from("animaux").select().eq("battue_id", d.battue.id);
        if (error) throw new Error(error.message);
        animauxBattue = data || [];
        ecrireStockage(cle, JSON.stringify(animauxBattue));
    } catch (erreur) {
        try { animauxBattue = JSON.parse(lireStockage(cle)) || []; } catch (e) { animauxBattue = []; }
    }
    initialiserCarteAnimaux();
    rendreAnimaux();
    await envoyerFileAnimaux();
}

function initialiserCarteAnimaux() {
    try {
        carteAnimaux = L.map("carte-animaux").setView([46.6, 2.5], 6);
        brancherBoutonsFondCarte(carteAnimaux, creerFondsCarteIGN(), "bouton-fond-plan-animaux", "bouton-fond-satellite-animaux");
        const postes = d.postes.filter((p) => !p.mouvant && p.lat !== undefined);
        postes.forEach((p) => L.circleMarker([p.lat, p.lng], { radius: 4, color: "#14211a", weight: 2, fillOpacity: 1, interactive: false }).addTo(carteAnimaux));
        const zones = d.traques.flatMap((t) => (t.elements || []).filter((e) => e.type === "zone" && (e.points || []).length > 2))
            .map((e) => L.polygon(e.points, { color: "#5a7d4a", weight: 2, fillOpacity: 0.05, interactive: false }).addTo(carteAnimaux));
        const tout = [...postes.map((p) => [p.lat, p.lng]), ...zones.flatMap((z) => z.getLatLngs()[0])];
        if (tout.length) carteAnimaux.fitBounds(L.latLngBounds(tout), { padding: [20, 20], maxZoom: 16 });
        coucheAnimaux = L.featureGroup().addTo(carteAnimaux);
        carteAnimaux.on("click", (e) => ouvrirAnimal(null, e.latlng.lat, e.latlng.lng));
    } catch (erreur) {
        console.error("Carte indisponible :", erreur);
        carteAnimaux = null;
        document.getElementById("carte-animaux").innerHTML = '<div class="message-alerte" style="margin:0;">Carte indisponible. « Marquer ici » fonctionne quand même.</div>';
    }
}

function animauxAffiches() {
    const attente = lireFileAnimaux().filter((a) => a.battue_id === d.battue.id);
    const ids = new Set(attente.map((a) => a.id));
    return [...animauxBattue.filter((a) => !ids.has(a.id)), ...attente.map((a) => ({ ...a, en_attente: true }))];
}

function libelleAnimal(a) {
    const c = categoriesCache.find((x) => x.id === a.categorie_id);
    return c ? c.nom : "Animal";
}

function rendreAnimaux() {
    const liste = animauxAffiches().sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
    if (coucheAnimaux) {
        coucheAnimaux.clearLayers();
        liste.forEach((a) => L.circleMarker([a.lat, a.lng], { radius: 10, color: "#fff", weight: 2, fillColor: (ETATS_ANIMAL[a.etat] || {}).couleur, fillOpacity: 1 })
            .on("click", () => ouvrirAnimal(a.id)).addTo(coucheAnimaux));
    }
    document.getElementById("liste-animaux").innerHTML = liste.map((a) => {
        const etat = ETATS_ANIMAL[a.etat] || {};
        const chasseur = d.chasseurs.find((c) => c.id === a.chasseur_id);
        const tel = a.telephone_conducteur ? ` <a href="tel:${echapper(a.telephone_conducteur.replace(/[^+\d]/g, ""))}">${echapper(a.telephone_conducteur)}</a>` : "";
        return `<div class="saisie-ligne"><div class="quoi"><strong><i class="pastille-etat" style="background:${etat.couleur};"></i>${echapper(libelleAnimal(a))} : ${etat.libelle || ""}${a.en_attente ? ' <span class="saisie-attente">en attente</span>' : ""}</strong>
            <small>${echapper([chasseur ? nomChasseur(chasseur) : null, a.conducteur ? "Conducteur : " + a.conducteur : null, a.notes].filter(Boolean).join(", "))}${tel}</small></div>
            <button type="button" class="bouton bouton-secondaire" data-clic="ouvrirAnimal('${a.id}')">Modifier</button></div>`;
    }).join("") || '<em style="color:#888;">Aucun animal marqué.</em>';
}

function marquerIci() {
    if (!navigator.geolocation) { alert("Cet appareil ne donne pas sa position : touchez la carte."); return; }
    navigator.geolocation.getCurrentPosition((p) => ouvrirAnimal(null, p.coords.latitude, p.coords.longitude),
        () => alert("Position introuvable : touchez la carte à l'endroit voulu."), { enableHighAccuracy: true, timeout: 15000 });
}

function ouvrirAnimal(id, lat, lng) {
    const existant = typeof id === "string" ? animauxAffiches().find((a) => a.id === id) : null;
    const poste = d.postes.find((p) => p.id === selection.posteId);
    animalEnEdition = existant ? { ...existant } : {
        id: nouvelIdentifiant(), created_at: new Date().toISOString(), date_tir: d.battue.date_battue, saison: saisonPour(d.battue.date_battue),
        battue_id: d.battue.id, traque_id: selection.traqueId, lat, lng, etat: "tombe", chasseur_id: poste ? poste.chasseur_id || null : null, nouveau: true,
    };
    const a = animalEnEdition;
    document.getElementById("message-animal").innerHTML = "";
    document.getElementById("titre-modale-animal").textContent = existant ? "Animal marqué" : "Marquer un animal";
    document.getElementById("champ-etat-animal").value = a.etat;
    document.getElementById("champ-categorie-animal").innerHTML = '<option value="">Non précisé</option>' + optionsCategories(a.categorie_id);
    document.getElementById("champ-categorie-animal").value = a.categorie_id || "";
    document.getElementById("champ-chasseur-animal").innerHTML = '<option value="">Non précisé</option>' +
        d.chasseurs.map((c) => `<option value="${c.id}" ${c.id === a.chasseur_id ? "selected" : ""}>${echapper(nomChasseur(c))}</option>`).join("");
    // le dernier conducteur noté est reproposé : c'est en général le même toute la journée
    const dernier = animauxAffiches().find((x) => x.conducteur) || {};
    document.getElementById("champ-conducteur-animal").value = a.conducteur || (existant ? "" : dernier.conducteur || "");
    document.getElementById("champ-telephone-animal").value = a.telephone_conducteur || (existant ? "" : dernier.telephone_conducteur || "");
    document.getElementById("champ-notes-animal").value = a.notes || "";
    document.getElementById("bouton-supprimer-animal").hidden = !existant;
    majChampsSang();
    ouvrirModale("modale-animal");
}

function majChampsSang() {
    document.getElementById("champs-sang").hidden = !["blesse", "non_retrouve"].includes(document.getElementById("champ-etat-animal").value);
}

async function enregistrerAnimalMarque(evenement) {
    evenement.preventDefault();
    const lire = (nom) => document.getElementById(`champ-${nom}-animal`).value.trim() || null;
    const { nouveau, en_attente, ...ligne } = animalEnEdition;
    Object.assign(ligne, { etat: lire("etat"), categorie_id: lire("categorie"), chasseur_id: lire("chasseur"),
        conducteur: lire("conducteur"), telephone_conducteur: lire("telephone"), notes: lire("notes") });

    if (en_attente) {
        ecrireFileAnimaux(lireFileAnimaux().map((a) => (a.id === ligne.id ? ligne : a)));
    } else if (nouveau) {
        ecrireFileAnimaux([...lireFileAnimaux(), ligne]);   // d'abord gardé sur l'appareil, puis envoyé
    } else {
        if (!navigator.onLine) {
            document.getElementById("message-animal").innerHTML = '<div class="message-alerte">Pas de réseau : ce repère déjà envoyé ne peut pas être modifié maintenant.</div>';
            return;
        }
        if (!await ecrireLigne("animaux", ligne, ligne.id)) return;
        animauxBattue = animauxBattue.map((a) => (a.id === ligne.id ? ligne : a));
    }
    fermerModale("modale-animal");
    rendreAnimaux();
    await envoyerFileAnimaux();
}

let envoiAnimauxEnCours = false;

async function envoyerFileAnimaux() {
    if (envoiAnimauxEnCours || !navigator.onLine) return;
    envoiAnimauxEnCours = true;
    try {
        for (const ligne of lireFileAnimaux()) {
            const { data: deja } = await clientSupabase.from("animaux").select().eq("id", ligne.id);
            if (!deja || !deja.length) {
                const { error } = await clientSupabase.from("animaux").insert(ligne);
                if (error) break;
            }
            ecrireFileAnimaux(lireFileAnimaux().filter((a) => a.id !== ligne.id));
            if (ligne.battue_id === d.battue.id) animauxBattue = [...animauxBattue.filter((a) => a.id !== ligne.id), ligne];
        }
    } catch (erreur) {
        console.warn("Animaux en attente :", erreur.message);
    } finally {
        envoiAnimauxEnCours = false;
        ecrireStockage(`foret_animaux_${d.battue.id}`, JSON.stringify(animauxBattue));
        rendreAnimaux();
    }
}

async function supprimerAnimalMarque() {
    if (!confirm("Retirer ce repère ?")) return;
    const { id, en_attente } = animalEnEdition;
    if (en_attente) {
        ecrireFileAnimaux(lireFileAnimaux().filter((a) => a.id !== id));
    } else {
        if (!navigator.onLine) { alert("Pas de réseau : ce repère ne peut pas être retiré maintenant."); return; }
        await clientSupabase.from("animaux").delete().eq("id", id);
        animauxBattue = animauxBattue.filter((a) => a.id !== id);
    }
    fermerModale("modale-animal");
    rendreAnimaux();
}
