/**
 * Protection des pages et navigation commune.
 * Toutes les pages sauf index.html (connexion) appellent protegerPage()
 * au chargement : si personne n'est connecté, retour à l'écran de connexion.
 */

const PAGES_NAVIGATION = [
    { fichier: "pages/battues.html", libelle: "Battues" },
    { fichier: "pages/parcelles.html", libelle: "Parcelles" },
    { fichier: "pages/chasse.html", libelle: "Chasse" },
    { fichier: "pages/travaux.html", libelle: "Travaux" },
    { fichier: "pages/equipements.html", libelle: "Terrain" },
    { fichier: "pages/gestion.html", libelle: "Gestion" },
    { fichier: "pages/sauvegarde.html", libelle: "Sauvegarde" },
    { fichier: "pages/aide.html", libelle: "Aide" },
];

async function protegerPage() {
    const { data } = await clientSupabase.auth.getSession();
    // Hors ligne, un jeton expiré ne peut pas être renouvelé : on laisse passer
    // quelqu'un qui s'est déjà connecté sur cet appareil (lecture seule de fait).
    const dejaConnecteIci = Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k));
    if (!data.session && !(!navigator.onLine && dejaConnecteIci)) {
        window.location.href = cheminRacine() + "index.html";
        return false;
    }
    return true;
}

/** Calcule le préfixe relatif vers la racine du site depuis la page courante. */
function cheminRacine() {
    return window.location.pathname.includes("/pages/") ? "../" : "";
}

async function deconnexion() {
    // Quitter la démonstration de vente ne doit ni déconnecter ni vider le vrai site.
    if (DEMO_VITRINE) { window.location.href = cheminRacine() + "index.html?demo=0"; return; }
    // Les données mises en cache pour le hors ligne ne doivent pas survivre à la session.
    if (window.caches) await caches.delete("foret-donnees-v1");
    localStorage.removeItem(CLE_IDENTITE);
    // La saisie rapide garde une copie des chasseurs. Les animaux en attente d'envoi, eux, restent.
    Object.keys(localStorage).filter((k) => k.startsWith("foret_saisie_donnees_")).forEach((k) => localStorage.removeItem(k));
    await clientSupabase.auth.signOut();
    window.location.href = cheminRacine() + "index.html";
}

function injecterNavigation(pageActiveFichier) {
    const racine = cheminRacine();
    const zone = document.getElementById("zone-navigation");
    if (!zone) return;

    const liensNav = PAGES_NAVIGATION.map((page) => {
        const chemin = racine + page.fichier;
        const estActif = pageActiveFichier === page.fichier;
        return `<a href="${chemin}" class="${estActif ? "actif" : ""}">${page.libelle}</a>`;
    }).join("");

    zone.innerHTML = `
        <header class="barre-haut">
            <span class="titre"></span>
            <span class="actions-haut"><a class="bouton-deconnexion seul-telephone" href="${racine}pages/sauvegarde.html" title="Sauvegarde" aria-label="Sauvegarde">⤓</a>
            <a class="bouton-deconnexion seul-telephone" href="${racine}pages/aide.html" title="Aide" aria-label="Aide">?</a>
            <a class="bouton-deconnexion" href="${racine}pages/domaine.html">Mon domaine</a>
            <button class="bouton-deconnexion" data-clic="deconnexion()">Déconnexion</button></span>
        </header>
        <nav class="navigation">${liensNav}</nav>
    `;
    // La dernière identité connue s'affiche tout de suite, puis celle de la base si elle a changé.
    let connue = {};
    try { connue = JSON.parse(localStorage.getItem(CLE_IDENTITE)) || {}; } catch (e) { /* rien de gardé */ }
    afficherIdentite(connue);
    actualiserIdentite();
}

const CLE_IDENTITE = "foret_identite";

function afficherIdentite(identite) {
    const titre = document.querySelector(".barre-haut .titre");
    if (!titre) return;
    titre.innerHTML = `<img class="logo-barre" src="${echapper(identite.blason) || cheminRacine() + "img/logo-chene.svg"}" alt="" width="34" height="34"><span>${echapper(identite.nom) || "Forêt &amp; Chasse"}</span>`;
}

async function actualiserIdentite() {
    try {
        const { nom, blason, id } = await lireIdentite(clientSupabase);
        if (id === null) return;   // base injoignable : on garde l'identité connue
        afficherIdentite({ nom, blason });
        localStorage.setItem(CLE_IDENTITE, JSON.stringify({ nom, blason }));
    } catch (e) { /* hors ligne ou stockage plein */ }
}

/**
 * Identité du domaine : son nom et son blason, affichés sur le livret, la fiche et le lien des chasseurs.
 * Gardée dans la table modeles_impression (type « identite »), donc comprise dans les sauvegardes.
 * « id: null » : la lecture a échoué, à distinguer d'une identité jamais saisie.
 */
async function lireIdentite(client) {
    const { data, error } = await client.from("modeles_impression").select().eq("type", "identite");
    if (error) return { id: null };
    const derniere = (data || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).pop();
    return derniere ? { ...derniere.config, id: derniere.id } : {};
}

/** Petit menu : un bouton qui déplie une liste d'actions (liens ou boutons). */
function menuActions(libelle, contenu, options) {
    const o = options || {};
    return `<details class="menu-actions" ${o.id ? `id="${o.id}"` : ""}>
        <summary class="bouton bouton-secondaire" ${o.titre ? `title="${o.titre}" aria-label="${o.titre}"` : ""}>${libelle}</summary>
        <div>${contenu}</div></details>`;
}

// Un seul menu ouvert ; il se referme après un choix, un clic ailleurs ou Échap, et s'ouvre là où il y a de la place.
document.addEventListener("click", (e) => {
    document.querySelectorAll("details.menu-actions[open]").forEach((m) => {
        if (!m.contains(e.target) || e.target.closest(".menu-actions > div")) m.open = false;
    });
});
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll("details.menu-actions[open]").forEach((m) => { m.open = false; });
});
document.addEventListener("toggle", (e) => {
    const m = e.target;
    if (!m.matches || !m.matches("details.menu-actions") || !m.open) return;
    const r = m.getBoundingClientRect(), liste = m.querySelector("div");
    // aligné sur le bouton, décalé juste ce qu'il faut pour rester dans l'écran
    const max = document.documentElement.clientWidth - 8 - liste.offsetWidth;
    liste.style.left = `${Math.max(8, Math.min(r.left, max)) - r.left}px`;
    m.classList.toggle("vers-haut", r.bottom + liste.offsetHeight > window.innerHeight - 8 && r.top > liste.offsetHeight + 8);
}, true);

/**
 * Véhicules : une ligne par véhicule, au format « nom|postes déposés|conducteur » (postes et conducteur facultatifs).
 * gardeVides conserve les lignes vides (saisie en cours dans l'éditeur).
 */
function vehiculesDepuisTexte(texte, gardeVides) {
    const lignes = gardeVides ? String(texte || "").split(/\r?\n/) : listeDepuisTexte(texte);
    return lignes.map((ligne) => {
        const [nom, postes, conducteur] = ligne.split("|");
        return { nom: (nom || "").trim(), postes: (postes || "").trim(), conducteur: (conducteur || "").trim() };
    });
}

function vehiculesVersTexte(liste) {
    return liste.map((v) => (v.postes || v.conducteur ? `${v.nom}|${v.postes || ""}${v.conducteur ? "|" + v.conducteur : ""}` : v.nom)).join("\n");
}

/** « 1 à 8, 12, 15-17 » devient l'ensemble des numéros de postes concernés. */
function numerosDepuisSpec(spec) {
    const numeros = new Set();
    String(spec || "").toLowerCase().split(/[,;]|\bet\b/).forEach((morceau) => {
        const m = morceau.match(/(\d+)\s*(?:à|a|au|-|–)\s*(\d+)/);
        if (m) { for (let i = Number(m[1]); i <= Number(m[2]) && i < 500; i++) numeros.add(i); return; }
        const n = morceau.match(/\d+/);
        if (n) numeros.add(Number(n[0]));
    });
    return numeros;
}

/** Véhicule qui dépose le poste de ce numéro (d'après la liste « postes déposés » des véhicules), ou null. */
function vehiculePourPoste(vehiculesTexte, numero) {
    return vehiculesDepuisTexte(vehiculesTexte).find((v) => v.postes && numerosDepuisSpec(v.postes).has(numero)) || null;
}

function listeDepuisTexte(texte) {
    return String(texte || "").split(/\r?\n/).map((v) => v.trim()).filter(Boolean);
}

/**
 * Trie des postes par leur nom en tenant compte des nombres (Poste 2 avant Poste 10).
 * La base ne garantit aucun ordre : sans ce tri, les numéros des marqueurs de la carte ne
 * correspondent plus aux noms des postes.
 */
function trierPostesParNom(postes) {
    return (postes || []).slice().sort((a, b) => String(a.nom || "").localeCompare(String(b.nom || ""), "fr", { numeric: true, sensitivity: "base" }));
}

// ----------------------------------------------------------------------------
// Règles de sécurité et textes mis en forme (formulaire, imprimables, lien de consultation)
// ----------------------------------------------------------------------------

const MODELE_REGLES_SECURITE = `# Avant la battue
- Chacun est **seul responsable de son tir** et de ses conséquences.
- Avoir sur soi __permis de chasser, validation et attestation d'assurance__.
# L'arme
- En véhicule : arme __déchargée et dans son étui__.
- À pied : en silence, __culasse ouverte ou fusil cassé__, sans cartouche dans l'arme.
- Ne charger que **sur autorisation du chef de ligne** (1 coup long = début de battue).
- !!Ne jamais tenir son arme chargée à l'horizontale.!!
# Le poste
- Désigné par le chef de ligne : ventre au bois, immobile. **Ne jamais changer de poste.**
- __Bien repérer ses voisins.__ Baudrier ou veste fluo **obligatoire**.
- Respecter les consignes particulières de certains postes.
# Le tir
- **À balle uniquement**, toujours **fichant**, sur un animal __clairement identifié__.
- Angle de tir : **30° minimum** (5 pas le long du poste, 3 pas de côté).
# Interdictions
- !!Viser ou tirer dans la traque!!, balayer la ligne des chasseurs postés.
- !!Tirer un animal qui rentre dans la traque.!!
- !!Tirer en direction des constructions ou des routes.!!
- Tirer assis ou à genoux, près de son voisin ou au-delà de son poste.
# Fin de battue
- **3 coups longs** : décharger l'arme immédiatement, __avant de descendre de la chaise__.
- Chaque tir est vérifié : __attendre impérativement le chef de ligne__.
- !!Ne déplacer aucun animal soumis au plan de chasse avant qu'il soit bagué.!!
!!La sécurité est l'affaire de tous : dans le doute, on ne tire pas.!!`;

/** Premier texte type, sans mise en forme : encore présent dans les battues déjà créées. */
const ANCIEN_MODELE_REGLES =
    "- Tout chasseur est seul responsable de son tir et de ses conséquences.\n"
    + "- Être porteur de son permis de chasser, de sa validation et de l'attestation d'assurance.\n"
    + "- Dans les véhicules, l'arme est déchargée et placée dans son étui.\n"
    + "- À pied, se déplacer le plus silencieusement possible, carabine culasse ouverte ou fusil cassé, sans cartouche dans l'arme.\n"
    + "- Le chef de ligne désigne le poste : se placer ventre au bois, immobile. Ne jamais changer de poste.\n"
    + "- Bien repérer ses voisins. Baudrier ou veste fluo obligatoire. Tir à balle uniquement.\n"
    + "- Ne charger l'arme que sur autorisation du chef de ligne (un coup long = début de battue).\n"
    + "- Ne tirer que sur un animal clairement identifié.\n"
    + "- Interdit de commencer à viser dans la traque et de balayer la ligne des chasseurs postés. Pas de tir dans la traque. Tir d'un animal rentrant interdit.\n"
    + "- Tout tir doit être fichant : tir assis ou à genoux interdit. Tir en direction des constructions interdit.\n"
    + "- Respecter l'angle de tir supérieur ou égal à 30° (5 pas latéralement le long du poste, 3 pas transversaux) et les consignes particulières de certains postes.\n"
    + "- Ne pas tirer un gibier près de son voisin, ni au-delà de son poste.\n"
    + "- Fin de la traque : 3 coups longs. Armes immédiatement déchargées avant toute descente de la chaise de battue.\n"
    + "- Chaque tir est vérifié : attendre impérativement le chef de ligne.\n"
    + "- La sécurité est l'affaire de tous : dans le doute, on ne tire pas.";

/** Une battue qui porte l'ancien texte type, jamais retouché, affiche le nouveau ; un texte personnel est conservé. */
function reglesAJour(texte) {
    const net = (t) => String(t || "").replace(/\s+/g, " ").trim();
    if (net(texte) === net(ANCIEN_MODELE_REGLES)) return MODELE_REGLES_SECURITE;
    // phrase du texte type complétée depuis : corrigée aussi dans les battues déjà enregistrées
    return texte && String(texte).replace("- !!Tirer en direction des constructions.!!", "- !!Tirer en direction des constructions ou des routes.!!");
}

/**
 * Mise en forme légère d'un texte saisi : « # » titre, « - » puce, **gras**, __souligné__, !!rouge!!.
 * Le texte est échappé avant toute mise en forme. Une ligne entièrement rouge devient une phrase clé centrée.
 */
function htmlTexteRiche(texte) {
    const enLigne = (t) => echapper(t)
        .replace(/!!(.+?)!!/g, '<strong class="tr-rouge">$1</strong>')
        .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
        .replace(/(^|[^_])__([^_]+)__(?!_)/g, "$1<u>$2</u>");
    return String(texte || "").split(/\r?\n/).map((ligne) => {
        const l = ligne.trim();
        if (!l) return '<div class="tr-vide"></div>';
        if (/^#+\s+/.test(l)) return `<div class="tr-titre">${enLigne(l.replace(/^#+\s+/, ""))}</div>`;
        if (/^[-•]\s+/.test(l)) return `<div class="tr-puce">${enLigne(l.replace(/^[-•]\s+/, ""))}</div>`;
        if (/^!![^!]+!!$/.test(l)) return `<div class="tr-cle">${enLigne(l)}</div>`;
        return `<div>${enLigne(l)}</div>`;
    }).join("");
}

/** Boutons de mise en forme : entoure la sélection de la zone de texte (ou transforme la ligne en titre). */
function mettreEnForme(idChamp, marque) {
    const c = document.getElementById(idChamp);
    const [d, f] = [c.selectionStart, c.selectionEnd];
    c.focus();
    if (marque === "#") {
        const debut = c.value.lastIndexOf("\n", d - 1) + 1;
        const estTitre = c.value.startsWith("# ", debut);
        c.setRangeText(estTitre ? "" : "# ", debut, debut + (estTitre ? 2 : 0), "end");
    } else {
        if (d === f) return;
        const choisi = c.value.slice(d, f);
        const deja = choisi.startsWith(marque) && choisi.endsWith(marque) && choisi.length > 2 * marque.length;
        c.setRangeText(deja ? choisi.slice(marque.length, -marque.length) : marque + choisi + marque, d, f, "select");
    }
    c.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Plan de chasse de la journée quand des traques ont leur propre plan : un animal qui n'est pas
 * autorisé partout, ou pas avec le même nombre, reçoit une « note » qui dit où il se tire.
 */
function planChasseCombine(planBattue, traques, categories) {
    if (!(traques || []).some((t) => t.plan_jour)) return planBattue || [];
    const nomDe = (t) => t.nom || `Traque ${t.numero}`;
    return (categories || []).map((c) => {
        const autorisees = traques.map((t) => ({ t, l: (t.plan_jour || planBattue || []).find((x) => x.id === c.id) })).filter((x) => x.l && x.l.autorise);
        if (autorisees.length === 0) return { id: c.id, autorise: false, nombre: null, choix: [] };
        const { nombre, choix } = autorisees[0].l;
        const identique = autorisees.every((x) => (x.l.nombre ?? null) === (nombre ?? null) && (x.l.choix || []).join() === (choix || []).join());
        if (identique) {
            const partout = autorisees.length === traques.length;
            return { id: c.id, autorise: true, nombre: nombre ?? null, choix: choix || [], note: partout ? "" : `Uniquement : ${autorisees.map((x) => nomDe(x.t)).join(", ")}` };
        }
        const detail = (l) => [l.nombre ?? "sans limite indiquée", (l.choix || []).join(", ")].filter((v) => v !== "").join(" ");
        return { id: c.id, autorise: true, nombre: autorisees.map((x) => x.l.nombre ?? "–").join(" / "), choix: [],
            note: autorisees.map((x) => `${nomDe(x.t)} : ${detail(x.l)}`).join(" ; ") };
    });
}

/** « 1 traque », « 2 traques », « 0 traque ». */
function accorder(n, singulier, pluriel) {
    return `${n} ${n > 1 ? pluriel || singulier + "s" : singulier}`;
}

/** « 08:30 » s'écrit « 8 h 30 », « 09:00 » s'écrit « 9 h ». */
function heureFrancaise(heure) {
    const [h, m] = String(heure || "").split(":");
    return h && m ? `${Number(h)} h${Number(m) ? " " + m : ""}` : "";
}

/**
 * Échappe une valeur saisie par un utilisateur avant de l'insérer dans du HTML
 * (innerHTML, gabarits, infobulles Leaflet). Une valeur absente donne "".
 */
function echapper(valeur) {
    if (valeur === null || valeur === undefined) return "";
    return String(valeur)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
