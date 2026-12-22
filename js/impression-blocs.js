/**
 * Mise en page des documents imprimés : cartons de battue (A5 paysage, 2 par feuille A4,
 * recto-verso) et fiche de gestion (A4 recto-verso).
 *
 * Un document est une configuration : un style (palette, police, taille du texte...) et, pour
 * chaque face, une liste de blocs (activables, réordonnables, réglables). Cette configuration
 * est un simple objet JSON, enregistrable dans la table modeles_impression.
 *
 * Contexte de rendu (ctx) : { battue, traques, postes, chasseurs, participants, parcelles,
 * especes, plans, prelevements }.
 */

const PALETTES = {
    sologne:   { libelle: "Sologne (vert sapin, ocre)", primaire: "#2f4a33", secondaire: "#6b4a2b", accent: "#b8892f", filet: "#c9b98f", papier: "#f7f1e3" },
    brique:    { libelle: "Brique de Sologne", primaire: "#7b3a2e", secondaire: "#4a5a3a", accent: "#c18a2e", filet: "#d4bfa0", papier: "#f8efe2" },
    etang:     { libelle: "Étang (gris bleu)", primaire: "#2f4f5a", secondaire: "#5a6b4a", accent: "#b08a3c", filet: "#b9c6c4", papier: "#eff3f1" },
    bruyere:   { libelle: "Bruyère (violet gris)", primaire: "#55456b", secondaire: "#4c5d3c", accent: "#c0922f", filet: "#cfc6d6", papier: "#f5f2f7" },
    chene:     { libelle: "Chêne (brun, crème)", primaire: "#5a3d24", secondaire: "#3f5a3a", accent: "#c28a2c", filet: "#d6c3a5", papier: "#f8f0e2" },
    foret:     { libelle: "Forêt profonde (vert sombre, or)", primaire: "#1d3326", secondaire: "#4a3b24", accent: "#d0a53b", filet: "#c4b88a", papier: "#f3efe0" },
    ardoise:   { libelle: "Ardoise (gris, orange)", primaire: "#34414a", secondaire: "#5b6b73", accent: "#c4693a", filet: "#c3cbd0", papier: "#f1f3f4" },
    venerie:   { libelle: "Rouge vénerie", primaire: "#7a1f27", secondaire: "#3b4a30", accent: "#b88a2a", filet: "#d9c2b8", papier: "#faf1ec" },
    noirblanc: { libelle: "Noir et blanc (photocopie)", primaire: "#222222", secondaire: "#444444", accent: "#666666", filet: "#999999", papier: "#ffffff" },
    perso:     { libelle: "Personnalisée (je choisis les couleurs)", primaire: "#2f4a33", secondaire: "#6b4a2b", accent: "#b8892f", filet: "#c9b98f", papier: "#f7f1e3" },
};

/** Couleurs effectives d'un style : la palette choisie, ou les trois couleurs personnalisées (le filet et le papier s'en déduisent). */
function couleursDuStyle(style) {
    const base = PALETTES[style.palette] || PALETTES.sologne;
    if (style.palette !== "perso") return base;
    const perso = style.couleursPerso || {};
    return { ...base, primaire: perso.primaire || base.primaire, secondaire: perso.secondaire || base.secondaire, accent: perso.accent || base.accent,
        filet: melangerCouleurs(perso.accent || base.accent, "#ffffff", 0.55), papier: melangerCouleurs(perso.primaire || base.primaire, "#ffffff", 0.94) };
}

function melangerCouleurs(hexA, hexB, partB) {
    const lire = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const [a, b] = [lire(hexA), lire(hexB)];
    return "#" + a.map((v, i) => Math.round(v * (1 - partB) + b[i] * partB).toString(16).padStart(2, "0")).join("");
}

const POLICES = {
    serif:     { libelle: "Classique (avec empattements)", pile: 'Georgia, "Palatino Linotype", "Book Antiqua", Palatino, serif' },
    garamond:  { libelle: "Livre ancien (Garamond)", pile: 'Garamond, "EB Garamond", "Cormorant Garamond", "Palatino Linotype", Georgia, serif' },
    rustique:  { libelle: "Rustique (Rockwell)", pile: 'Rockwell, "Roboto Slab", "Courier New", Georgia, serif' },
    sans:      { libelle: "Moderne (sans empattements)", pile: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' },
    humaniste: { libelle: "Humaniste (Trebuchet)", pile: '"Trebuchet MS", "Gill Sans", Calibri, "Segoe UI", sans-serif' },
    condensee: { libelle: "Condensée (gain de place)", pile: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue Condensed", "Segoe UI", sans-serif' },
    machine:   { libelle: "Machine à écrire", pile: '"Courier New", Courier, monospace' },
};

/** Choix d'apparence proposés dans le panneau : [clé du style, libellé, valeurs possibles]. */
const CHOIX_APPARENCE = [
    ["cadreStyle", "Cadre", [["double", "Double filet"], ["simple", "Filet simple"], ["epais", "Épais"], ["pointille", "Pointillé"], ["aucun", "Aucun"]]],
    ["titreStyle", "Titres de section", [["souligne", "Soulignés"], ["bandeau", "Bandeau coloré"], ["pastille", "Pastille"], ["simple", "Barre à gauche"]]],
    ["titreCasse", "Casse des titres", [["maj", "MAJUSCULES"], ["normale", "Normale"]]],
    ["tableStyle", "Tableaux", [["grille", "Grille"], ["lignes", "Lignes horizontales"], ["zebre", "Zébré"], ["ouvert", "Sans bordures"]]],
    ["coins", "Coins", [["arrondis", "Arrondis"], ["droits", "Droits"], ["ronds", "Très arrondis"]]],
    ["fond", "Fond du papier", [["blanc", "Blanc"], ["creme", "Crème"], ["vert", "Vert très pâle"], ["gris", "Gris très pâle"]]],
];

const ENTETE_SVG_TRAIT = 'style="fill:none; stroke:currentColor; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round" ';
const ORNEMENTS = {
    logo: { libelle: "Logo (Les bois)", svg: '<svg viewBox="52 60 296 292" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -16)"><path d="M200 296 L200 196"/><path d="M200 296 C186 298 174 302 162 311 M200 296 C214 298 226 302 238 311 M200 296 C197 306 196 314 193 322 M200 296 C203 306 204 314 207 322"/></g><g transform="translate(200 210) scale(1.0)"><path d="M-18 0 C-30 -30 -40 -60 -36 -110" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M-27 -26 C-42 -30 -54 -40 -64 -56" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M-33 -58 C-46 -66 -54 -78 -60 -92" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M-36 -88 C-42 -100 -44 -110 -42 -124" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M-36 -108 C-26 -114 -18 -120 -14 -132" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M18 0 C30 -30 40 -60 36 -110" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M27 -26 C42 -30 54 -40 64 -56" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M33 -58 C46 -66 54 -78 60 -92" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 -88 C42 -100 44 -110 42 -124" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><path d="M36 -108 C26 -114 18 -120 14 -132" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></g></svg>' },
    chene: { libelle: "Feuille de chêne", svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800c1.600 1 2 2.600 1.500 3.700 2-.8 3.700.3 3.200 1.900 2.100-.2 3.400 1.700 2.200 3.100 1.500.8 1.200 2.800-.6 3.100.6 1.500-1.200 2.800-3 2.100-.5 1.300-1.800 2-3.300 2s-2.800-.7-3.300-2c-1.800.7-3.600-.6-3-2.100-1.800-.3-2.100-2.300-.6-3.100-1.200-1.400.1-3.300 2.200-3.100-.5-1.600 1.200-2.700 3.200-1.900-.5-1.100-.1-2.700 1.500-3.700z"/><path d="M11.400 17v5h1.200v-5z"/></svg>' },
    gland: { libelle: "Gland", svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.2v2.4" style="stroke:currentColor; stroke-width:1.4; stroke-linecap:round"/><path d="M4.6 10.200C4.600 6.200 7.800 3.800 12 3.800s7.400 2.400 7.400 6.400z"/><path d="M5.800 11.800h12.400c-.2 4.600-2.800 8.400-6.200 10.400-3.400-2-6-5.800-6.200-10.400z"/></svg>' },
    cerf: { libelle: "Tête de cerf", svg: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.600 8.700 13.400c-.5-1.200.3-2.300 1.500-2.300h3.600c1.200 0 2 1.100 1.500 2.300z"/><path d="M8.500 11.800 4.800 10.300l2.600 3.400zM15.500 11.800l3.700-1.500-2.600 3.400z"/><g ${ENTETE_SVG_TRAIT}><path d="M10.400 10.600C8.800 8.400 8.200 6 8.200 2.800M9.200 8.300 6 7.800M8.500 5.700 5.500 4.300M8.300 4.200l1.800-1.600"/><path d="M13.600 10.600c1.600-2.200 2.200-4.600 2.200-7.800M14.800 8.300 18 7.800M15.500 5.700l3-1.400M15.700 4.200l-1.800-1.600"/></g></svg>` },
    cor: { libelle: "Cor de chasse", svg: `<svg viewBox="0 0 24 24" aria-hidden="true"><g style="fill:none; stroke:currentColor; stroke-width:2.1; stroke-linecap:round; stroke-linejoin:round"><path d="M6.600 6.800C2.800 8.600 2.200 14.800 6.800 17.400 11 19.600 17 17.600 17 12.600 17 8.400 12.400 6.400 9.400 8.600 6.800 10.600 7.200 14.400 10.200 15"/><path d="M6.600 6.800 4.600 4.200"/></g><path d="M16.200 10.600 22.200 7.200v9.400l-5.200-3z"/></svg>` },
};

function ornementSvg(o) {
    // Anciennes mises en page : « ornement » était une case à cocher (feuille de chêne).
    const cle = o.ornement === true ? "chene" : o.ornement === false || !o.ornement ? "aucun" : o.ornement;
    return ORNEMENTS[cle] ? `<span class="ib-ornement">${ORNEMENTS[cle].svg}</span>` : "";
}

// ----------------------------------------------------------------------------
// Utilitaires de rendu
// ----------------------------------------------------------------------------

const esc = (v) => echapper(v);

function nomChasseurImpression(c) {
    return c.prenom ? `${c.prenom} ${c.nom}` : c.nom;
}

function libelleTraqueImpression(t) {
    if (t.nom) return t.nom;
    // numéro d'affichage = rang dans la battue (les numéros stockés peuvent avoir des trous après suppression)
    const rang = (typeof ctx !== "undefined" && ctx && ctx.traques) ? ctx.traques.findIndex((x) => x === t || x.id === t.id) : -1;
    return `Traque ${rang >= 0 ? rang + 1 : t.numero}`;
}

function chasseurDeCtx(ctx, id) {
    return ctx.chasseurs.find((c) => c.id === id);
}

/**
 * Tous les postes d'une traque pour les tableaux : les postes fixes (1, 2, 3...) puis les postes mouvants (M1, M2...).
 * Retourne [{ num, nom, chasseur_id, mouvant }].
 */
function postesEtMouvants(ctx, traque) {
    const fixes = postesDeTraque(ctx, traque).map((p, i) => ({ num: String(i + 1), nom: p.nom, chasseur_id: p.chasseur_id, mouvant: false }));
    const mouvants = elementsDeTraque(traque).filter((e) => e.type === "poste_mouvant")
        .map((e, i) => ({ num: "M" + (i + 1), nom: e.nom || `Poste mouvant ${i + 1}`, chasseur_id: e.chasseur_id || null, mouvant: true }));
    return [...fixes, ...mouvants];
}

/** Texte à plusieurs lignes (conducteurs, véhicules) en HTML : une valeur par ligne. */
function htmlVehicules(texte) {
    return vehiculesDepuisTexte(texte).map((v) => `<div><strong>${esc(v.nom)}</strong>${v.conducteur || v.postes ? ` <span class="ib-precisions">· ${[v.conducteur ? esc(v.conducteur) : "", v.postes ? "postes " + esc(v.postes) : ""].filter(Boolean).join(" · ")}</span>` : ""}</div>`).join("");
}

function htmlListe(texte) {
    return listeDepuisTexte(texte).map(esc).join("<br>");
}

function postesDeTraque(ctx, traque) {
    return trierPostesParNom(ctx.postes.filter((p) => p.traque_id === traque.id));
}

function parseDate(dateISO) {
    const [a, m, j] = dateISO.split("-").map(Number);
    return new Date(a, m - 1, j);
}

function dateLonguePour(ctx) {
    if (!ctx.battue.date_battue) return "";
    return parseDate(ctx.battue.date_battue).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function dateCourtePour(ctx) {
    return ctx.battue.date_battue ? parseDate(ctx.battue.date_battue).toLocaleDateString("fr-FR") : "";
}

function saisonDeLaBattuePour(ctx) {
    if (!ctx.battue.date_battue) return "";
    const [a, m] = ctx.battue.date_battue.split("-").map(Number);
    return m >= 7 ? `${a}-${a + 1}` : `${a - 1}-${a}`;
}

function parcelleDeLaBattue(ctx) {
    return ctx.parcelles.find((p) => p.id === ctx.battue.parcelle_id);
}

/** Remplace {date}, {secteur}... dans un texte saisi par l'utilisateur. */
/** Comme remplacerVariables, mais une ligne dont une variable est vide disparaît (pas de « vous accueille à . »). */
function remplacerVariablesParLigne(texte, ctx) {
    return String(texte || "").split("\n").map((ligne) => {
        const vide = [...ligne.matchAll(/\{(\w+)\}/g)].some((m) => remplacerVariables(m[0], ctx) === "");
        return vide ? null : remplacerVariables(ligne, ctx);
    }).filter((l) => l !== null).join("\n");
}

function remplacerVariables(texte, ctx) {
    const responsable = chasseurDeCtx(ctx, ctx.battue.responsable_id);
    const valeurs = {
        date: dateLonguePour(ctx), date_courte: dateCourtePour(ctx), secteur: ctx.battue.secteur || "",
        rdv_lieu: ctx.battue.lieu_rdv || "", rdv_heure: ctx.battue.heure_rdv || "",
        responsable: responsable ? nomChasseurImpression(responsable) : "", nb_traques: String(ctx.traques.length),
    };
    return String(texte || "").replace(/\{(\w+)\}/g, (m, cle) => (cle in valeurs ? valeurs[cle] : m));
}

function etatAssuranceImpression(ctx, c) {
    if (!c.assurance_assureur && !c.assurance_validite && !c.assurance_numero_contrat) return { texte: "Non renseignée", alerte: true };
    const morceaux = [c.assurance_assureur, c.assurance_numero_contrat ? "contrat " + c.assurance_numero_contrat : null].filter(Boolean);
    let alerte = false;
    if (c.assurance_validite) {
        morceaux.push("jusqu'au " + parseDate(c.assurance_validite).toLocaleDateString("fr-FR"));
        alerte = !!ctx.battue.date_battue && c.assurance_validite < ctx.battue.date_battue;
        if (alerte) morceaux.push("EXPIRÉE");
    } else {
        morceaux.push("validité non renseignée");
        alerte = true;
    }
    return { texte: morceaux.join(", "), alerte };
}

function chasseursPresents(ctx) {
    const ids = new Set(ctx.participants.map((p) => p.chasseur_id));
    ctx.postes.forEach((p) => { if (p.chasseur_id) ids.add(p.chasseur_id); });
    return [...ids].map((id) => chasseurDeCtx(ctx, id)).filter(Boolean)
        .sort((a, b) => nomChasseurImpression(a).localeCompare(nomChasseurImpression(b), "fr"));
}

function titreDuBloc(o, defaut) {
    const t = o.titre === undefined ? defaut : o.titre;
    return t ? `<div class="ib-bloc-titre">${esc(t)}</div>` : "";
}

function styleTexte(o) {
    // texte justifié par défaut, sans jamais couper un mot (pas de césure)
    const justifie = o.justifie !== false && o.alignement !== "centre";
    return `${o.taillePolice ? `font-size:${Number(o.taillePolice)}pt;` : ""}${justifie ? "text-align:justify; hyphens:none; -webkit-hyphens:none;" : ""}`;
}

function styleLigne(o) {
    return o.hauteurLigne ? `style="--ib-h-ligne:${Number(o.hauteurLigne)}mm"` : "";
}

function aucuneTraque() {
    return '<div class="ib-texte" style="color:#888;">Aucune traque : ajoute-les dans le plan de battue.</div>';
}

function lignesVidesTable(n, colonnes) {
    return Array.from({ length: n }, () => `<tr>${'<td class="libre"></td>'.repeat(colonnes)}</tr>`).join("");
}

// ----------------------------------------------------------------------------
// Catalogue des blocs
// ----------------------------------------------------------------------------

const TEXTE_ANGLE_TIR = "Depuis ton poste, fais 5 pas vers ton voisin, puis 3 pas de côté : la ligne entre ton poste et ce point marque les 30°. Recommence de l'autre côté, vers l'autre voisin ou vers un danger (maison, route). Ne tire qu'entre ces deux limites, jamais dans la traque.";
/** Textes par défaut des premières versions du schéma, remplacés à la relecture d'une mise en page. */
const ANCIENS_TEXTES_ANGLE_TIR = [
    "Angle minimum de 30° par rapport à la ligne de traque. Vers une habitation : angle plus large et recul d'au moins 5 pas supplémentaires.",
];

/** Schéma des 30° : le même triangle (5 pas, puis 3 pas perpendiculaires) est posé vers le voisin et vers le danger. */
function schemaAngleTir() {
    const X = 200, Y = 150, PAS = 17, DANGER = 34 * Math.PI / 180;
    const n = (v) => Math.round(v * 10) / 10;
    const depuis = (x, y, angle, d) => [n(x + Math.cos(angle) * d), n(y - Math.sin(angle) * d)];
    const g1 = [X - 5 * PAS, Y], g2 = [X - 5 * PAS, Y - 3 * PAS];
    const d1 = depuis(X, Y, DANGER, 5 * PAS), d2 = depuis(d1[0], d1[1], DANGER + Math.PI / 2, 3 * PAS);
    const bordGauche = [0, n(Y - X * (Y - g2[1]) / (X - g2[0]))];
    const bordHaut = [n(X + Y * (d2[0] - X) / (Y - d2[1])), 0];
    const VERT = "#2f6b3a", ROUGE = "#b3261e", NOIR = "#1d1d1b";
    const fleche = ([x1, y1], [x2, y2]) => {
        const a = Math.atan2(y2 - y1, x2 - x1), p = (da) => `${n(x2 - 8 * Math.cos(a + da))},${n(y2 - 8 * Math.sin(a + da))}`;
        return `<line x1="${x1}" y1="${y1}" x2="${n(x2 - 5 * Math.cos(a))}" y2="${n(y2 - 5 * Math.sin(a))}" stroke="${NOIR}" stroke-width="2.2"/><polygon points="${x2},${y2} ${p(0.45)} ${p(-0.45)}" fill="${NOIR}"/>`;
    };
    const texte = (x, y, t, taille, couleur, tourne) => `<text x="${n(x)}" y="${n(y)}" text-anchor="middle" font-size="${taille}" font-weight="700" fill="${couleur}"${tourne ? ` transform="rotate(${tourne} ${n(x)} ${n(y)})"` : ""}>${t}</text>`;
    const tireur = (x, h) => `<g transform="translate(${x} ${Y}) scale(${h})" fill="${NOIR}"><circle cx="0" cy="-25" r="3.6"/><path d="M-6 -28.500h12l-2.500-1.500-.8-3h-5.400l-.8 3z"/><path d="M-5 -20.500h10l1.500 11h-2.500V0H.8v-8h-1.600v8H-4v-9.500h-2.500z"/><path d="M3 -10 8 -34" stroke="${NOIR}" stroke-width="1.4"/></g>`;
    let hachures = "";
    for (let x = -Y; x < 400; x += 9) hachures += `M${x} ${Y}L${x + Y} 0`;
    // la zone de tir est peinte par-dessus les hachures : seul l'interdit reste hachuré, lisible aussi en noir et blanc
    return `<svg viewBox="0 0 400 176" class="ib-angle-tir-svg" role="img" aria-label="Schéma des 30° : zone de tir entre deux limites, voisin et danger">
        <rect x="0" y="0" width="400" height="${Y}" fill="#f7dfda"/>
        <path d="${hachures}" stroke="#dc9d95" stroke-width="1" fill="none"/>
        <polygon class="zone-tir" points="${X},${Y} ${bordGauche} 0,0 ${bordHaut}" fill="#e3f0dc"/>
        <path d="M${bordGauche}L${X} ${Y}L${bordHaut}" stroke="${VERT}" stroke-width="2.6" fill="none"/>
        <line x1="${d1[0]}" y1="${d1[1]}" x2="316" y2="${n(Y - (316 - X) * Math.tan(DANGER))}" stroke="${NOIR}" stroke-width="1.300" stroke-dasharray="4 3"/>
        <rect x="0" y="${Y}" width="400" height="26" fill="#24452c"/>
        ${texte(X, Y + 17.5, "TRAQUE : NE JAMAIS TIRER DEDANS", 12, "#ffffff")}
        ${texte(112, 42, "ZONE DE TIR", 22, VERT)}
        ${fleche([X - 9, Y - 2], [g1[0], Y - 2])}${fleche([g1[0], Y - 2], g2)}
        ${fleche(depuis(X, Y, DANGER, 9), d1)}${fleche(d1, d2)}
        ${texte(X - 50, Y - 7, "5 pas", 10.5, NOIR)}${texte(g1[0] - 5, Y - 24, "3 pas", 10.5, NOIR, -90)}
        ${texte(X + 47, Y - 17, "5 pas", 10.5, NOIR, -34)}${texte(d1[0] - 9, d1[1] - 27, "3 pas", 10.5, NOIR, 56)}
        ${texte(76, Y - 16, "30°", 17, ROUGE)}${texte(d1[0] + 14, d1[1] - 38, "30°", 17, ROUGE)}
        ${tireur(24, 1)}${tireur(X, 1.15)}${tireur(376, 1)}
        <g fill="${NOIR}"><path d="M322 34 346 12l24 22h-5v24h-38V34z"/><path d="M357 14h5v12h-5z"/></g><path d="M333 39h9v8h-9zM349 39h9v19h-9z" fill="#ffffff"/>
        ${texte(346, 73, "DANGER", 12, ROUGE)}
        ${texte(325, 122, "INTERDIT", 12, ROUGE)}${texte(34, 82, "INTERDIT", 12, ROUGE)}
    </svg>`;
}

const BLOCS = {
    entete: {
        libelle: "En-tête",
        description: "Titre, date et secteur de la battue. Le titre accepte {date}, {secteur}, {rdv_lieu}, {rdv_heure}, {responsable}.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "{date}" },
            { cle: "style", type: "choix", libelle: "Style", defaut: "bandeau", choix: [["bandeau", "Bandeau coloré"], ["simple", "Simple, double filet"], ["centre", "Centré, ornements de chaque côté"], ["encadre", "Encadré"], ["minimal", "Minimal"]] },
            { cle: "afficherDate", type: "bool", libelle: "Afficher la date sous le titre", defaut: false },
            { cle: "afficherSecteur", type: "bool", libelle: "Afficher le secteur", defaut: true },
            { cle: "ornement", type: "choix", libelle: "Ornement", defaut: "logo", choix: [["logo", "Logo (Les bois)"], ["chene", "Feuille de chêne"], ["gland", "Gland"], ["cerf", "Tête de cerf"], ["cor", "Cor de chasse"], ["aucun", "Aucun"]] },
            { cle: "tailleTitre", type: "nombre", libelle: "Taille du titre (1 = normale)", defaut: 1.2, min: 0.6, max: 2, pas: 0.1 },
        ],
        rendre(ctx, o) {
            const sousTitre = [o.afficherDate ? dateLonguePour(ctx) : "", o.afficherSecteur ? ctx.battue.secteur : ""].filter(Boolean).join(" · ");
            const style = ["bandeau", "simple", "centre", "encadre", "minimal"].includes(o.style) ? o.style : "bandeau";
            const echelle = Number(o.tailleTitre) > 0 ? Number(o.tailleTitre) : 1;
            const ornement = ornementSvg(o);
            return `<header class="ib-entete ib-entete-${style}" style="--ib-echelle-titre:${echelle}">
                ${ornement}
                <div class="ib-entete-texte"><div class="ib-titre">${esc(majuscule(remplacerVariables(o.titre, ctx)))}</div>${sousTitre ? `<div class="ib-sous-titre">${esc(sousTitre)}</div>` : ""}</div>
                ${style === "centre" ? ornement : ""}
            </header>`;
        },
    },

    infos: {
        libelle: "Informations pratiques",
        description: "Rendez-vous, responsable, secteur.",
        options: [
            { cle: "rdvLieu", type: "bool", libelle: "Lieu de rendez-vous", defaut: true },
            { cle: "rdvHeure", type: "bool", libelle: "Heure de rendez-vous", defaut: true },
            { cle: "responsable", type: "bool", libelle: "Responsable", defaut: true },
            { cle: "parcelle", type: "bool", libelle: "Parcelle", defaut: false },
            { cle: "nbParticipants", type: "bool", libelle: "Nombre de participants", defaut: false },
            { cle: "disposition", type: "choix", libelle: "Disposition", defaut: "ligne", choix: [["ligne", "En ligne"], ["colonne", "En colonne"]] },
        ],
        rendre(ctx, o) {
            const responsable = chasseurDeCtx(ctx, ctx.battue.responsable_id);
            const parcelle = parcelleDeLaBattue(ctx);
            const champs = [];
            if (o.rdvLieu) champs.push(["Rendez-vous", ctx.battue.lieu_rdv || "—"]);
            if (o.rdvHeure) champs.push(["Heure", ctx.battue.heure_rdv || "—"]);
            if (o.responsable) champs.push(["Responsable", responsable ? nomChasseurImpression(responsable) : "—"]);
            if (o.parcelle) champs.push(["Parcelle", parcelle ? parcelle.nom : "—"]);
            if (o.nbParticipants) champs.push(["Participants", String(chasseursPresents(ctx).length)]);
            return `<div class="ib-infos ${o.disposition === "colonne" ? "colonne" : ""}">${champs.map(([e, v]) => `<div class="ib-info"><span>${esc(e)}</span><strong>${esc(v)}</strong></div>`).join("")}</div>`;
        },
    },

    encart_postes: {
        libelle: "Encart des numéros de poste (à écrire)",
        description: "Une ligne par traque pour noter à la main les numéros de poste.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Postes par traque" },
            { cle: "colonnes", type: "choix", libelle: "Colonnes", defaut: "2", choix: [["1", "1"], ["2", "2"], ["3", "3"]] },
            { cle: "lignes", type: "nombre", libelle: "Lignes d'écriture par traque", defaut: 1, min: 1, max: 4 },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 7, min: 4, max: 20 },
            { cle: "texteDevant", type: "texte", libelle: "Texte devant la ligne", defaut: "Postes n°" },
        ],
        rendre(ctx, o) {
            if (ctx.traques.length === 0) return titreDuBloc(o, "Postes par traque") + aucuneTraque();
            const colonnes = Number(o.colonnes) || 2;
            const lignes = Math.max(1, Number(o.lignes) || 1);
            return `${titreDuBloc(o, "Postes par traque")}
                <div class="ib-encart" style="grid-template-columns:repeat(${colonnes},1fr)">
                ${ctx.traques.map((t) => `<div class="ib-encart-traque">
                    <div class="ib-encart-nom"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}"></i>${esc(libelleTraqueImpression(t))}</div>
                    ${Array.from({ length: lignes }, () => `<div class="ib-ecriture" style="height:${Number(o.hauteurLigne) || 7}mm">${esc(o.texteDevant)}</div>`).join("")}
                </div>`).join("")}</div>`;
        },
    },

    carte: {
        libelle: "Carte",
        description: "Les traques choisies, avec postes numérotés, parkings et accès. Plusieurs cartes possibles, chacune avec son cadrage.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre (facultatif)", defaut: "" },
            { cle: "traques", type: "traques", libelle: "Traques affichées", defaut: [] },
            { cle: "fond", type: "choix", libelle: "Fond de carte", defaut: "plan", choix: [["plan", "Plan IGN"], ["satellite", "Photo aérienne"], ["aucun", "Aucun (tracés seuls)"]] },
            { cle: "etiquettes", type: "choix", libelle: "Étiquettes", defaut: "numeros", choix: [["noms", "Nom de la parcelle"], ["numeros", "Aucun texte (figurés seulement)"], ["aucune", "Aucun texte (figurés seulement)"]] },
            { cle: "taillePictos", type: "choix", libelle: "Taille des figurés (postes, parkings, accès)", defaut: "1", choix: [["0.6", "Très petits"], ["0.8", "Petits"], ["1", "Normaux"], ["1.3", "Grands"], ["1.6", "Très grands"]] },
            { cle: "legende", type: "bool", libelle: "Légende", defaut: true },
            { cle: "cadrage", type: "cadrage", libelle: "Cadrage", defaut: null },
        ],
        defautsBloc: { taille: "remplir" },
        rendre(ctx, o, bloc) {
            const traques = traquesDuBloc(ctx, o);
            if (traques.length === 0 && ctx.traques.length > 0) return titreDuBloc(o, "") + '<div class="ib-texte" style="color:#888;">Aucune traque cochée pour cette carte.</div>';
            const specification = esc(JSON.stringify({
                uid: bloc.uid, fond: o.fond, etiquettes: o.etiquettes, echelle: Number(o.taillePictos) || 1, traques: traques.map((t) => t.numero), cadrage: o.cadrage || null,
            }));
            return `${titreDuBloc(o, "")}<div class="ib-bloc-carte" style="display:flex; flex-direction:column; flex:1 1 0; min-height:0;">
                <div class="ib-carte-zone"><div class="ib-carte-leaflet" data-carte="${specification}"></div></div>
                ${o.legende ? legendeCarte(ctx, traques) : ""}</div>`;
        },
    },

    plan_chasse_jour: {
        libelle: "Plan de chasse du jour (à tirer, sonneries)",
        description: "Les catégories autorisées ce jour-là avec le nombre d'animaux à tirer et leur sonnerie (cochés dans la fiche de la battue, ou dans celle d'une traque si elle a son propre plan). La sonnerie est facultative.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Plan de chasse du jour" },
            { cle: "traque", type: "traque", libelle: "Traque affichée", defaut: "" },
            { cle: "nombre", type: "bool", libelle: "Colonne « à tirer » (nombre d'animaux)", defaut: true },
            { cle: "colonneNombre", type: "texte", libelle: "En-tête de la colonne « à tirer »", defaut: "À tirer" },
            { cle: "sonnerie", type: "choix", libelle: "Colonne sonnerie", defaut: "auto", choix: [["auto", "Seulement si une ligne a une sonnerie"], ["oui", "Toujours"], ["non", "Jamais"]] },
            { cle: "colonneSonnerie", type: "texte", libelle: "En-tête de la colonne sonnerie", defaut: "Sonnerie" },
            { cle: "prelevement", type: "bool", libelle: "Colonne « prélevé » à remplir", defaut: false },
            { cle: "precisions", type: "zone", libelle: "Règles sous le tableau (une par ligne, ex : 1 cerf par chasseur)", defaut: "" },
            { cle: "tailleSonnerie", type: "nombre", libelle: "Taille de la sonnerie et du nombre (pt)", defaut: 14, min: 8, max: 30 },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 6, min: 4, max: 15 },
        ],
        rendre(ctx, o) {
            const traqueChoisie = o.traque ? (ctx.traques || []).find((t) => String(t.numero) === String(o.traque)) : null;
            const plan = traqueChoisie ? traqueChoisie.plan_jour || ctx.battue.plan_jour || [] : planChasseCombine(ctx.battue.plan_jour, ctx.traques, ctx.categories);
            const lignes = (ctx.categories || []).map((c) => ({ c, l: plan.find((x) => x.id === c.id) })).filter((x) => x.l && x.l.autorise);
            if (lignes.length === 0) {
                return titreDuBloc(o, "Plan de chasse du jour") + '<div class="ib-texte" style="color:#888;">Plan de chasse du jour non renseigné : coche les catégories dans la fiche de la battue.</div>';
            }
            // nom court de la catégorie, précisions (chevrette, chevrillard…) en petit dessous
            const libelle = (x) => libelleGibier(x) + (x.l.note ? `<br><span class="ib-precisions ib-note-traque">${esc(x.l.note)}</span>` : "");
            const libelleGibier = ({ c, l }) => (l.choix && l.choix.length === 1
                ? `<strong>${esc(l.choix[0])}</strong>`
                : l.choix && l.choix.length > 1
                ? `<strong>${esc(c.nom)}</strong><br><span class="ib-precisions">${l.choix.map(esc).join(" · ")}</span>`
                : `<strong>${esc(c.nom)}</strong>`);
            // pas de colonne « à tirer » si aucun nombre n'est saisi : elle ne montrerait que des tirets
            const avecNombre = o.nombre && lignes.some((x) => !(x.l.nombre === null || x.l.nombre === undefined || x.l.nombre === ""));
            // La sonnerie est facultative : pas de colonne si aucune ligne n'en a (mode automatique).
            const avecSonnerie = o.sonnerie === "oui" || (o.sonnerie !== "non" && lignes.some((x) => x.c.sonnerie));
            const taille = Number(o.tailleSonnerie) || 14;
            // sonneries écrites en toutes lettres (« 1 coup long + 8 coups courts + tayaut ») : colonne large, texte réduit
            const sonnerieLongue = lignes.some((x) => (x.c.sonnerie || "").length > 8);
            const cellSonnerie = (x) => (x.c.sonnerie
                ? (sonnerieLongue
                    ? `<td class="libre ib-sonnerie-texte" style="font-size:${Math.min(taille, 10)}pt">${esc(x.c.sonnerie)}</td>`
                    : `<td class="num libre ib-sonnerie" style="font-size:${taille}pt">${esc(x.c.sonnerie)}</td>`)
                : '<td class="num libre ib-pas-sonnerie">–</td>');
            const cellNombre = (x) => (x.l.nombre === null || x.l.nombre === undefined || x.l.nombre === ""
                ? '<td class="num libre ib-pas-sonnerie">–</td>'
                : `<td class="num libre ib-a-tirer" style="font-size:${taille}pt">${esc(x.l.nombre)}</td>`);
            return `${titreDuBloc(o, "Plan de chasse du jour")}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th>Gibier</th>${avecNombre ? `<th class="num" style="width:18mm">${esc(o.colonneNombre || "À tirer")}</th>` : ""}${avecSonnerie ? `<th class="num" style="width:${sonnerieLongue ? "48%" : (o.colonneSonnerie ? "20mm" : "12mm")}">${esc(o.colonneSonnerie)}</th>` : ""}${o.prelevement ? '<th style="width:22mm">Prélevé</th>' : ""}</tr></thead><tbody>
            ${lignes.map((x) => `<tr><td class="libre">${libelle(x)}</td>${avecNombre ? cellNombre(x) : ""}${avecSonnerie ? cellSonnerie(x) : ""}${o.prelevement ? '<td class="libre"></td>' : ""}</tr>`).join("")}
            </tbody></table>${o.precisions && o.precisions.trim() ? `<div class="ib-precisions-plan">${esc(o.precisions.trim())}</div>` : ""}`;
        },
    },

    signaux: {
        libelle: "Signaux de la battue (cor ou trompe)",
        description: "Départ, arrêt temporaire (facultatif) et fin de battue, avec le nombre de coups longs.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Signaux" },
            { cle: "arret", type: "bool", libelle: "Afficher l'arrêt temporaire (facultatif)", defaut: true },
        ],
        rendre(ctx, o) {
            const coups = (n) => `<span class="ib-coups">${Array.from({ length: n }, () => "<i></i>").join("")}</span>`;
            const ligne = (nom, n, note) => `<div class="ib-signal"><span class="ib-signal-nom">${nom}${note ? ` <small>${note}</small>` : ""}</span>${coups(n)}<span class="ib-signal-n">${n} coup${n > 1 ? "s" : ""} long${n > 1 ? "s" : ""}</span></div>`;
            return `${titreDuBloc(o, "Signaux")}<div class="ib-signaux">
                ${ligne("Départ de battue", 1)}
                ${o.arret ? ligne("Arrêt temporaire", 2, "(facultatif)") : ""}
                ${ligne("Fin de battue", 3)}</div>`;
        },
    },

    angle_tir: {
        libelle: "Angle de tir (schéma de sécurité)",
        description: "Schéma des 30° : 5 pas vers le voisin ou vers le danger, puis 3 pas de côté. La zone de tir est entre les deux limites. Texte modifiable.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Angle de tir : 30° minimum" },
            { cle: "texte", type: "zone", libelle: "Texte sous le schéma", defaut: TEXTE_ANGLE_TIR },
        ],
        rendre(ctx, o) {
            return `${titreDuBloc(o, "Angle de tir : 30° minimum")}<div class="ib-angle-tir">${schemaAngleTir()}${o.texte ? `<div class="ib-texte ib-angle-legende">${esc(o.texte)}</div>` : ""}</div>`;
        },
    },

    consignes: {
        libelle: "Règles de sécurité",
        description: "Texte de la battue ou texte personnalisé.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Règles de sécurité" },
            { cle: "source", type: "choix", libelle: "Texte", defaut: "battue", choix: [["battue", "Celui de la battue"], ["personnalise", "Texte personnalisé"]] },
            { cle: "texte", type: "zone", libelle: "Texte personnalisé", defaut: "" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt, vide = automatique)", defaut: 0, min: 0, max: 14, pas: 0.5 },
            { cle: "justifie", type: "bool", libelle: "Texte justifié", defaut: true },
            { cle: "colonnes", type: "choix", libelle: "Colonnes", defaut: "1", choix: [["1", "1"], ["2", "2"]] },
        ],
        rendre(ctx, o) { return blocTexteBattue(ctx, o, "regles_securite", "Règles de sécurité"); },
    },

    instructions: {
        libelle: "Instructions",
        description: "Consignes de déroulement de la battue.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Instructions" },
            { cle: "source", type: "choix", libelle: "Texte", defaut: "battue", choix: [["battue", "Celui de la battue"], ["personnalise", "Texte personnalisé"]] },
            { cle: "texte", type: "zone", libelle: "Texte personnalisé", defaut: "" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt, vide = automatique)", defaut: 0, min: 0, max: 14, pas: 0.5 },
            { cle: "justifie", type: "bool", libelle: "Texte justifié", defaut: true },
            { cle: "colonnes", type: "choix", libelle: "Colonnes", defaut: "1", choix: [["1", "1"], ["2", "2"]] },
        ],
        rendre(ctx, o) { return blocTexteBattue(ctx, o, "instructions", "Instructions"); },
    },

    notes: {
        libelle: "Notes de la battue",
        description: "Les notes saisies sur la battue (masqué si vide).",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Notes" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt, vide = automatique)", defaut: 0, min: 0, max: 14, pas: 0.5 },
            { cle: "justifie", type: "bool", libelle: "Texte justifié", defaut: true },
        ],
        rendre(ctx, o) {
            if (!ctx.battue.notes) return "";
            return `${titreDuBloc(o, "Notes")}<div class="ib-texte" style="${styleTexte(o)}">${esc(ctx.battue.notes)}</div>`;
        },
    },

    postes_chasseurs: {
        libelle: "Postes et chasseurs, par traque",
        description: "Pour chaque traque : numéro, nom du poste, chasseur affecté. Les postes mouvants suivent les postes fixes (M1, M2…).",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Postes et chasseurs" },
            { cle: "colonnes", type: "choix", libelle: "Traques côte à côte", defaut: "auto", choix: [["auto", "Automatique (selon le nombre de traques)"], ["1", "1 colonne"], ["2", "2 colonnes"], ["3", "3 colonnes"]] },
            { cle: "permis", type: "bool", libelle: "N° de permis", defaut: false },
            { cle: "telephone", type: "bool", libelle: "Téléphone", defaut: false },
            { cle: "emmene", type: "bool", libelle: "Colonne « Emmené par » (d'après les postes déposés par chaque véhicule)", defaut: true },
            { cle: "lignesVides", type: "nombre", libelle: "Lignes vides en plus", defaut: 1, min: 0, max: 10 },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 6, min: 4, max: 15 },
        ],
        rendre(ctx, o) {
            if (ctx.traques.length === 0) return titreDuBloc(o, "Postes et chasseurs") + aucuneTraque();
            // la colonne n'apparaît que si au moins un véhicule de la traque dit quels postes il dépose
            const avecEmmene = (t) => o.emmene !== false && vehiculesDepuisTexte(t.vehicules).some((v) => v.postes);
            const colonnesTable = 3 + (o.permis ? 1 : 0) + (o.telephone ? 1 : 0) + (ctx.traques.some(avecEmmene) ? 1 : 0);
            const nb = o.colonnes === "auto" || !o.colonnes ? Math.min(3, ctx.traques.length) : Number(o.colonnes);
            const compact = nb >= 3 ? "font-size:0.85em;" : "";
            const hLigne = nb >= 3 ? Math.min(Number(o.hauteurLigne) || 6, 3.8) : (Number(o.hauteurLigne) || 6);
            return `${titreDuBloc(o, "Postes et chasseurs")}
            <div class="ib-sous-tableaux" style="grid-template-columns:repeat(${nb},minmax(0,1fr)); ${compact} --ib-h-ligne:${hLigne}mm">
            ${ctx.traques.map((t) => {
                const parcelle = ctx.parcelles.find((p) => p.id === t.parcelle_id);
                return `<table class="ib-table"><thead>
                    <tr class="nom-traque"><td colspan="${colonnesTable}"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}; margin-right:1.5mm; vertical-align:middle"></i>${esc(libelleTraqueImpression(t))}${parcelle && parcelle.nom !== libelleTraqueImpression(t) ? " · " + esc(parcelle.nom) : ""}</td></tr>
                    <tr><th class="num">N°</th><th>Poste</th><th>Chasseur</th>${ctx.traques.some(avecEmmene) ? '<th style="white-space:nowrap">Emmené par</th>' : ""}${o.permis ? "<th>Permis</th>" : ""}${o.telephone ? "<th>Téléphone</th>" : ""}</tr></thead><tbody>
                    ${postesEtMouvants(ctx, t).map((p) => {
                        const c = chasseurDeCtx(ctx, p.chasseur_id);
                        return `<tr><td class="num libre ${p.mouvant ? "ib-mouvant" : ""}">${esc(p.num)}</td><td class="libre">${esc(p.nom)}</td><td class="libre">${c ? esc(nomChasseurImpression(c)) : ""}</td>${ctx.traques.some(avecEmmene) ? `<td class="libre">${(() => { const v = p.mouvant ? null : vehiculePourPoste(t.vehicules, Number(p.num)); return v ? esc(v.conducteur || v.nom) : ""; })()}</td>` : ""}${o.permis ? `<td class="libre">${c ? esc(c.numero_permis) : ""}</td>` : ""}${o.telephone ? `<td class="libre">${c ? esc(c.telephone) : ""}</td>` : ""}</tr>`;
                    }).join("")}
                    ${lignesVidesTable(nb >= 3 ? 0 : (Number(o.lignesVides) || 0), colonnesTable)}
                </tbody></table>`;
            }).join("")}</div>`;
        },
    },

    equipe_traques: {
        libelle: "Conducteurs, chefs de ligne, véhicules",
        description: "Par traque : conducteurs, chef ou cheffe de ligne et véhicules (plusieurs possibles, saisis dans le plan).",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Équipes des traques" },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur minimale d'une ligne (mm)", defaut: 8, min: 5, max: 20 },
        ],
        rendre(ctx, o) {
            if (ctx.traques.length === 0) return titreDuBloc(o, "Équipes des traques") + aucuneTraque();
            return `${titreDuBloc(o, "Équipes des traques")}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th style="width:22%">Traque</th><th style="width:25%">Conducteurs</th><th style="width:22%">Chef de ligne</th><th>Véhicules</th></tr></thead><tbody>
            ${ctx.traques.map((t) => `<tr>
                <td class="libre"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}; margin-right:1.5mm; vertical-align:middle"></i><strong>${esc(libelleTraqueImpression(t))}</strong></td>
                <td class="libre libre-multi">${htmlListe(t.conducteur)}</td><td class="libre libre-multi">${esc(t.chef_de_ligne)}</td><td class="libre libre-multi">${htmlVehicules(t.vehicules)}</td></tr>`).join("")}
            </tbody></table>`;
        },
    },

    saisie_prelevements: {
        libelle: "Tableau des prélèvements (à remplir)",
        description: "Cases pour noter les tirs et les animaux : une ligne par poste, une ligne par traque (quand il y a beaucoup de postes), ou des lignes vides.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Prélèvements" },
            { cle: "mode", type: "choix", libelle: "Lignes", defaut: "auto", choix: [["auto", "Automatique (par poste jusqu'à 24 postes, sinon par traque)"], ["postes", "Une ligne par poste"], ["traques", "Une ligne par traque"], ["vide", "Lignes vides"]] },
            { cle: "lignesVides", type: "nombre", libelle: "Lignes vides en plus", defaut: 2, min: 0, max: 30 },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 8, min: 5, max: 20 },
        ],
        rendre(ctx, o) {
            const total = ctx.traques.reduce((n, t) => n + postesEtMouvants(ctx, t).length, 0);
            const mode = o.mode === "auto" || !o.mode ? (total <= 24 ? "postes" : "traques") : o.mode;
            const pastille = (t) => `<i class="ib-pastille" style="background:${couleurTraque(t.numero)}; vertical-align:middle"></i> ${esc(libelleTraqueImpression(t))}`;
            if (mode === "traques") {
                const lignes = ctx.traques.map((t) => `<tr style="height:calc(var(--ib-h-ligne, 8mm) * 2.4)"><td class="libre">${pastille(t)}</td><td class="libre"></td><td class="libre"></td><td class="libre"></td></tr>`);
                return `${titreDuBloc(o, "Prélèvements")}
                <table class="ib-table" ${styleLigne(o)}><thead><tr><th style="width:22%">Traque</th><th style="width:8%">Tirs</th><th>Animaux prélevés (gibier, poste, sexe, poids)</th><th style="width:22%">Observations</th></tr></thead><tbody>
                ${lignes.join("")}${lignesVidesTable(Number(o.lignesVides) || 0, 4)}</tbody></table>`;
            }
            const lignes = [];
            if (mode !== "vide") {
                ctx.traques.forEach((t) => postesEtMouvants(ctx, t).forEach((p) => {
                    const c = chasseurDeCtx(ctx, p.chasseur_id);
                    lignes.push(`<tr><td class="libre">${pastille(t)}</td><td class="num libre ${p.mouvant ? "ib-mouvant" : ""}">${esc(p.num)}</td><td class="libre">${c ? esc(nomChasseurImpression(c)) : ""}</td><td class="libre"></td><td class="libre"></td><td class="libre"></td></tr>`);
                }));
            }
            return `${titreDuBloc(o, "Prélèvements")}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th style="width:17%">Traque</th><th class="num">Poste</th><th style="width:20%">Chasseur</th><th style="width:7%">Tirs</th><th>Animaux prélevés</th><th style="width:20%">Observations</th></tr></thead><tbody>
            ${lignes.join("")}${lignesVidesTable(Number(o.lignesVides) || 0, 6)}</tbody></table>`;
        },
    },

    saisie_heures: {
        libelle: "Heures des traques (à remplir)",
        description: "Lancement, fin et nombre de chiens pour chaque traque.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Déroulement" },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 7, min: 5, max: 20 },
        ],
        rendre(ctx, o) {
            if (ctx.traques.length === 0) return titreDuBloc(o, "Déroulement") + aucuneTraque();
            return `${titreDuBloc(o, "Déroulement")}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th>Traque</th><th style="width:15%">Lancement</th><th style="width:15%">Fin</th><th style="width:12%">Chiens</th><th style="width:30%">Remarques</th></tr></thead><tbody>
            ${ctx.traques.map((t) => `<tr><td class="libre"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}; vertical-align:middle"></i> <strong>${esc(libelleTraqueImpression(t))}</strong></td><td class="libre"></td><td class="libre"></td><td class="libre"></td><td class="libre"></td></tr>`).join("")}
            </tbody></table>`;
        },
    },

    bilan: {
        libelle: "Bilan par espèce (à remplir)",
        description: "Plan de chasse de la saison et colonne à remplir pour la journée.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Bilan de la journée" },
            { cle: "attribution", type: "bool", libelle: "Attribution et réalisé de la saison", defaut: true },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 7, min: 5, max: 20 },
        ],
        rendre(ctx, o) {
            const plans = ctx.plans.filter((p) => p.saison === saisonDeLaBattuePour(ctx));
            const lignes = plans.length ? plans.map((plan) => {
                const realise = ctx.prelevements.filter((p) => prelevementCompte(p, plan)).length;
                return `<tr><td class="libre">${esc(nomGibierDe(plan, ctx.categories, ctx.especes))}</td>${o.attribution ? `<td class="libre">${esc(plan.attribution)}</td><td class="libre">${realise}</td>` : ""}<td class="libre"></td></tr>`;
            }).join("") : lignesVidesTable(4, o.attribution ? 4 : 2);
            return `${titreDuBloc(o, "Bilan de la journée")}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th>Espèce</th>${o.attribution ? "<th>Attribution</th><th>Déjà réalisé</th>" : ""}<th>Prélevé aujourd'hui</th></tr></thead><tbody>${lignes}</tbody></table>`;
        },
    },

    presence: {
        libelle: "Présence et émargement",
        description: "Participants avec permis, assurance et case de signature.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Présence et émargement" },
            { cle: "assurance", type: "bool", libelle: "Assurance de chasse", defaut: true },
            { cle: "mention", type: "zone", libelle: "Mention au-dessus du tableau", defaut: "En signant, chaque participant atteste avoir pris connaissance des règles de sécurité." },
            { cle: "lignesVides", type: "nombre", libelle: "Lignes vides en plus", defaut: 3, min: 0, max: 40 },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 8, min: 5, max: 20 },
        ],
        rendre(ctx, o) {
            const colonnes = 3 + (o.assurance ? 1 : 0);
            return `${titreDuBloc(o, "Présence et émargement")}
            ${o.mention ? `<div class="ib-texte" style="font-size:0.9em; margin-bottom:1mm;">${esc(o.mention)}</div>` : ""}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th style="width:24%">Nom</th><th style="width:12%">Permis</th>${o.assurance ? "<th>Assurance</th>" : ""}<th style="width:26%">Signature</th></tr></thead><tbody>
            ${chasseursPresents(ctx).map((c) => {
                const e = etatAssuranceImpression(ctx, c);
                return `<tr><td class="libre">${esc(nomChasseurImpression(c))}</td><td class="libre">${esc(c.numero_permis)}</td>${o.assurance ? `<td class="libre ${e.alerte ? "ib-expiree" : ""}">${esc(e.texte)}</td>` : ""}<td class="libre"></td></tr>`;
            }).join("")}
            ${lignesVidesTable(Number(o.lignesVides) || 0, colonnes + 0)}</tbody></table>`;
        },
    },

    incidents: {
        libelle: "Incidents et observations (lignes)",
        description: "Lignes pour écrire à la main.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Incidents" },
            { cle: "lignes", type: "nombre", libelle: "Nombre de lignes", defaut: 4, min: 1, max: 30 },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 7, min: 5, max: 20 },
        ],
        rendre(ctx, o) {
            return `${titreDuBloc(o, "Incidents")}<div class="ib-lignes-ecriture" ${styleLigne(o)}>${"<div></div>".repeat(Math.max(1, Number(o.lignes) || 1))}</div>`;
        },
    },

    signature: {
        libelle: "Signatures",
        description: "Cases de signature (une par ligne de texte).",
        options: [
            { cle: "libelles", type: "zone", libelle: "Une signature par ligne", defaut: "Signature du responsable\nDate et heure" },
        ],
        rendre(ctx, o) {
            const libelles = String(o.libelles || "").split("\n").map((l) => l.trim()).filter(Boolean);
            return `<div class="ib-signature">${libelles.map((l) => `<div>${esc(remplacerVariables(l, ctx))}</div>`).join("")}</div>`;
        },
    },

    photo: {
        libelle: "Photo",
        description: "Une photo de ton choix (couverture, tableau de chasse, logo de la société). Elle est réduite automatiquement pour rester légère.",
        options: [
            { cle: "image", type: "image", libelle: "Photo", defaut: "" },
            { cle: "hauteurMm", type: "nombre", libelle: "Hauteur (mm)", defaut: 60, min: 15, max: 200 },
            { cle: "ajustement", type: "choix", libelle: "Cadrage de la photo", defaut: "cover", choix: [["cover", "Remplir le cadre (rogne les bords)"], ["contain", "Photo entière (marges possibles)"]] },
            { cle: "legende", type: "texte", libelle: "Légende (facultatif)", defaut: "" },
        ],
        rendre(ctx, o) {
            if (!o.image) return "";
            const h = Number(o.hauteurMm) || 60;
            return `<div class="ib-photo" style="height:${h}mm"><img src="${esc(o.image)}" alt="" style="object-fit:${o.ajustement === "contain" ? "contain" : "cover"}"></div>${o.legende ? `<div class="ib-photo-legende">${esc(o.legende)}</div>` : ""}`;
        },
    },

    texte_libre: {
        libelle: "Texte libre",
        description: "Un texte de ton choix ({date}, {secteur}, {rdv_lieu}, {rdv_heure}, {responsable} sont remplacés).",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre (facultatif)", defaut: "" },
            { cle: "texte", type: "zone", libelle: "Texte", defaut: "" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt, vide = automatique)", defaut: 0, min: 0, max: 24, pas: 0.5 },
            { cle: "justifie", type: "bool", libelle: "Texte justifié", defaut: true },
            { cle: "alignement", type: "choix", libelle: "Alignement", defaut: "gauche", choix: [["gauche", "À gauche"], ["centre", "Centré"]] },
            { cle: "cadre", type: "bool", libelle: "Encadré", defaut: false },
        ],
        rendre(ctx, o) {
            return `${titreDuBloc(o, "")}<div class="ib-texte ${o.cadre ? "cadre" : ""} ${o.alignement === "centre" ? "centre" : ""}" style="${styleTexte(o)}">${esc(remplacerVariablesParLigne(o.texte, ctx))}</div>`;
        },
    },

    espace: {
        libelle: "Espace ou filet",
        description: "Un blanc, avec ou sans trait.",
        options: [
            { cle: "filet", type: "bool", libelle: "Tracer un filet", defaut: false },
        ],
        defautsBloc: { taille: "fixe", hauteurMm: 6 },
        rendre(ctx, o) { return o.filet ? '<div class="ib-filet"></div>' : ""; },
    },
};

function blocTexteBattue(ctx, o, champ, titreDefaut) {
    const texte = o.source === "personnalise" ? remplacerVariables(o.texte, ctx) : ctx.battue[champ];
    if (!texte) return "";
    const colonnes = Number(o.colonnes) || 1;
    const style = `${styleTexte(o)}${colonnes > 1 ? `column-count:${colonnes}; column-gap:5mm;` : ""}`;
    return `${titreDuBloc(o, titreDefaut)}<div class="ib-texte" style="${style}">${esc(texte)}</div>`;
}

/** Traques affichées par un bloc carte (aucune case cochée = toutes). */
function traquesDuBloc(ctx, o) {
    const numeros = Array.isArray(o.traques) ? o.traques : [];
    return numeros.length === 0 ? ctx.traques : ctx.traques.filter((t) => numeros.includes(t.numero));
}

function legendeCarte(ctx, traques) {
    const utilises = new Set();
    traques.forEach((t) => elementsDeTraque(t).forEach((e) => utilises.add(e.type)));
    return `<div class="ib-legende">${traques.map((t) => `<span><i style="border-color:${couleurTraque(t.numero)}"></i>${esc(libelleTraqueImpression(t))}</span>`).join("")}
        ${utilises.has("sens") ? '<span><i style="border-color:#222; border-top-width:1.4mm"></i>Sens de la battue</span>' : ""}
        ${utilises.has("rabatteurs") ? '<span><i style="border-color:#444; border-top-style:dashed"></i>Rabatteurs</span>' : ""}
        ${utilises.has("poste_mouvant") ? '<span><i style="border-color:#c2410c; border-top-width:1.4mm; border-top-style:dotted"></i>Poste mouvant (M1, M2…)</span>' : ""}
        ${utilises.has("rapproche") ? '<span><i style="border-color:#d97706; border-top-style:dashed"></i>Zone de rapproché</span>' : ""}
        ${utilises.has("interdite") ? '<span><span style="display:inline-block;width:3mm;height:3mm;border-radius:50%;background:#b00020;vertical-align:middle;margin-right:1mm;"></span>Zone interdite de tir</span>' : ""}
        ${symbolesLegendeHtml()}</div>`;
}

// ----------------------------------------------------------------------------
// Configurations
// ----------------------------------------------------------------------------

let compteurUid = 0;

function nouveauBloc(cle, surcharges) {
    const def = BLOCS[cle];
    const options = {};
    def.options.forEach((opt) => { options[opt.cle] = opt.defaut; });
    compteurUid += 1;
    return {
        uid: `b${Date.now().toString(36)}${compteurUid}`, bloc: cle, actif: true,
        largeur: "pleine", taille: "auto", hauteurMm: 30,
        ...(def.defautsBloc || {}), ...(surcharges || {}).generaux,
        options: { ...options, ...((surcharges || {}).options || {}) },
    };
}

const STYLE_PAR_DEFAUT = {
    palette: "sologne", police: "serif", tailleBase: 10, marge: 8,
    cadreStyle: "double", titreStyle: "souligne", titreCasse: "maj", tableStyle: "grille", coins: "arrondis", fond: "blanc",
    couleursPerso: { primaire: "#2f4a33", secondaire: "#6b4a2b", accent: "#b8892f" },
};

function configParDefaut(type) {
    const b = (cle, options, generaux) => nouveauBloc(cle, { options, generaux });
    if (type === "carton") {
        return {
            version: 1, type: "carton", nom: "Carton Sologne",
            style: { ...STYLE_PAR_DEFAUT, tailleBase: 9.5, marge: 8 },
            faces: {
                recto: [
                    b("entete", {}),
                    b("infos", {}),
                    b("encart_postes", { lignes: 1, colonnes: "1", hauteurLigne: 6 }, { largeur: "moitie" }),
                    b("plan_chasse_jour", { tailleSonnerie: 12, hauteurLigne: 5.5, nombre: true }, { largeur: "moitie" }),
                    b("signaux", {}),
                    b("consignes", { taillePolice: 6.5, colonnes: "2" }),
                ],
                verso: [b("carte", { etiquettes: "numeros" }, { taille: "remplir" })],
            },
        };
    }
    if (type === "livret") {
        return {
            version: 1, type: "livret", nom: "Livret Sologne",
            style: { ...STYLE_PAR_DEFAUT, tailleBase: 9.5, marge: 8 },
            faces: {
                // couverture : titre, photo, mot d'accueil, rendez-vous
                page1: [
                    b("entete", {}),
                    b("photo", {}),
                    b("texte_libre", { titre: "", texte: "{responsable} vous accueille à {rdv_lieu}.\nBonne journée.", alignement: "centre", taillePolice: 12 }),
                    b("infos", {}),
                ],
                // intérieur gauche : la sécurité
                page2: [b("consignes", { titre: "Consignes de sécurité", taillePolice: 10.5, colonnes: "1" }), b("angle_tir", {})],
                // intérieur droit : la journée
                page3: [
                    b("encart_postes", { lignes: 1, colonnes: "1", hauteurLigne: 7 }),
                    b("plan_chasse_jour", { tailleSonnerie: 11, hauteurLigne: 6, nombre: true }),
                    b("signaux", {}),
                ],
                // dos : les cartes
                page4: [b("carte", { etiquettes: "numeros" }, { taille: "remplir" })],
            },
        };
    }
    return {
        version: 1, type: "fiche", nom: "Fiche de gestion Sologne",
        style: { ...STYLE_PAR_DEFAUT, tailleBase: 10, marge: 10 },
        faces: {
            recto: [
                b("entete", { titre: "Fiche de gestion", afficherDate: true, tailleTitre: 1 }),
                b("infos", { parcelle: true, nbParticipants: true }),
                b("plan_chasse_jour", { nombre: true, prelevement: true }),
                b("equipe_traques", { hauteurLigne: 9 }),
                b("postes_chasseurs", { colonnes: "auto", permis: false, lignesVides: 1, hauteurLigne: 6 }),
                b("notes", {}),
            ],
            verso: [
                b("carte", {}, { taille: "remplir" }),
                b("saisie_prelevements", { mode: "auto", lignesVides: 2, hauteurLigne: 7 }),
                b("saisie_heures", {}),
                b("incidents", { lignes: 2 }),
                b("signature", {}),
            ],
        },
    };
}

/** Complète une configuration enregistrée (anciennes versions, options manquantes) et retire les blocs inconnus. */
/** Faces d'un document : recto et verso, ou les quatre pages d'un A4 plié (livret). */
function clesFaces(type) {
    return type === "livret" ? ["page1", "page2", "page3", "page4"] : ["recto", "verso"];
}

function normaliserConfig(config, type) {
    const base = configParDefaut(type);
    const c = {
        version: 1, type, nom: (config && config.nom) || base.nom,
        style: { ...base.style, ...((config && config.style) || {}) },
        faces: Object.fromEntries(clesFaces(type).map((f) => [f, []])),
    };
    delete c.style.traitsCoupe;   // option supprimée : plus de trait de coupe
    // Anciennes mises en page : cadre (oui/non) et fond papier (oui/non) deviennent des choix.
    if (config && config.style && config.style.cadre === false && !config.style.cadreStyle) c.style.cadreStyle = "aucun";
    if (config && config.style && config.style.fondPapier && !config.style.fond) c.style.fond = "creme";
    delete c.style.cadre;
    delete c.style.fondPapier;
    c.style.couleursPerso = { ...STYLE_PAR_DEFAUT.couleursPerso, ...(c.style.couleursPerso || {}) };
    clesFaces(type).forEach((face) => {
        ((config && config.faces && config.faces[face]) || []).forEach((bloc) => {
            if (!BLOCS[bloc.bloc]) return;
            const neuf = nouveauBloc(bloc.bloc, { options: bloc.options });
            // Ancien titre par défaut « Battue » : la date prend sa place.
            if (bloc.bloc === "entete" && neuf.options.titre === "Battue") Object.assign(neuf.options, { titre: "{date}", afficherDate: false, tailleTitre: 1.2 });
            if (bloc.bloc === "angle_tir" && ANCIENS_TEXTES_ANGLE_TIR.includes(neuf.options.texte)) neuf.options.texte = TEXTE_ANGLE_TIR;
            c.faces[face].push({
                ...neuf, uid: bloc.uid || neuf.uid, actif: bloc.actif !== false,
                largeur: bloc.largeur === "moitie" ? "moitie" : "pleine",
                taille: ["auto", "remplir", "fixe"].includes(bloc.taille) ? bloc.taille : neuf.taille,
                hauteurMm: Number(bloc.hauteurMm) > 0 ? Number(bloc.hauteurMm) : neuf.hauteurMm,
            });
        });
    });
    return c;
}

// ----------------------------------------------------------------------------
// Rendu d'un document
// ----------------------------------------------------------------------------

function rendreBloc(bloc, ctx) {
    const def = BLOCS[bloc.bloc];
    const interieur = def.rendre(ctx, bloc.options, bloc);
    if (!interieur) return null;
    const style = bloc.taille === "fixe" ? `flex:none; height:${Number(bloc.hauteurMm) || 30}mm;` : "";
    return { bloc, html: `<div class="ib-bloc ${bloc.taille === "remplir" ? "remplir" : ""}" style="${style}">${interieur}</div>` };
}

function rendreFace(blocs, ctx) {
    const lignes = [];
    let pendante = null;
    blocs.filter((b) => b.actif).forEach((bloc) => {
        const rendu = rendreBloc(bloc, ctx);
        if (!rendu) return;
        if (bloc.largeur === "moitie") {
            if (pendante) { pendante.push(rendu); lignes.push(pendante); pendante = null; } else pendante = [rendu];
        } else {
            if (pendante) { lignes.push(pendante); pendante = null; }
            lignes.push([rendu]);
        }
    });
    if (pendante) lignes.push(pendante);
    return lignes.map((ligne) => {
        const remplir = ligne.some((x) => x.bloc.taille === "remplir");
        const seulMoitie = ligne.length === 1 && ligne[0].bloc.largeur === "moitie";
        return `<div class="ib-ligne ${remplir ? "remplir" : ""} ${seulMoitie ? "moitie-seule" : ""}">${ligne.map((x) => x.html).join("")}</div>`;
    }).join("");
}

function attributsRacine(config) {
    const st = config.style;
    const p = couleursDuStyle(st);
    const police = (POLICES[st.police] || POLICES.serif).pile;
    const marges = { primaire: p.primaire, secondaire: p.secondaire, accent: p.accent, filet: p.filet, papier: p.papier };
    const style = `--ib-primaire:${marges.primaire}; --ib-secondaire:${marges.secondaire}; --ib-accent:${marges.accent}; --ib-filet:${marges.filet}; --ib-papier:${marges.papier}; `
        + `--ib-police:${police}; --ib-base:${Number(st.tailleBase) || 9}pt; --ib-marge:${Number(st.marge) || 8}mm;`;
    const classes = ["ib-racine", `cadre-${st.cadreStyle}`, `titres-${st.titreStyle}`, `casse-${st.titreCasse}`, `tableaux-${st.tableStyle}`, `coins-${st.coins}`, `fond-${st.fond}`].join(" ");
    return { style, classes };
}

/** Retourne le HTML des feuilles A4 du document : [{ nom, html }] (recto puis verso). */
function rendreDocument(config, ctx) {
    const surface = (face) => `<div class="ib-cadre"></div><div class="ib-face-contenu" data-face="${face}">${rendreFace(config.faces[face], ctx)}</div>`;
    if (config.type === "livret") {
        // A4 paysage plié en deux : extérieur = dos (page 4) à gauche, couverture (page 1) à droite ;
        // intérieur = page 2 à gauche, page 3 à droite. Retournement sur le bord court.
        const demi = (face) => `<section class="ib-demi">${surface(face)}</section>`;
        return [
            { nom: "exterieur", html: `<div class="ib-feuille ib-paysage" data-face="exterieur">${demi("page4")}${demi("page1")}</div>` },
            { nom: "interieur", html: `<div class="ib-feuille ib-paysage" data-face="interieur">${demi("page2")}${demi("page3")}</div>` },
        ];
    }
    const feuilles = [];
    ["recto", "verso"].forEach((face) => {
        let interieur;
        if (config.type === "carton") {
            interieur = `<section class="ib-carton">${surface(face)}</section><section class="ib-carton">${surface(face)}</section>`;
        } else {
            interieur = `<section class="ib-page">${surface(face)}</section>`;
        }
        feuilles.push({ nom: face, html: `<div class="ib-feuille" data-face="${face}">${interieur}</div>` });
    });
    return feuilles;
}

/** Faces dont le contenu dépasse la page (à signaler : le texte serait coupé à l'impression). */
function detecterDebordements(racine) {
    const faces = [];
    racine.querySelectorAll(".ib-face-contenu").forEach((zone) => {
        const deborde = zone.scrollHeight > zone.clientHeight + 2 || zone.scrollWidth > zone.clientWidth + 2;
        zone.classList.toggle("deborde", deborde);
        if (deborde && !faces.includes(zone.dataset.face)) faces.push(zone.dataset.face);
    });
    return faces;
}

// ----------------------------------------------------------------------------
// Cartes
// ----------------------------------------------------------------------------

let cartesImpression = [];   // [{ uid, carte }]

function detruireCartesImpression() {
    cartesImpression.forEach((c) => { try { c.carte.remove(); } catch (e) { /* déjà retirée */ } });
    cartesImpression = [];
}

/** Dessine les cartes présentes dans la racine. Retourne une promesse résolue quand les fonds sont chargés. */
function initialiserCartesImpression(racine, ctx) {
    detruireCartesImpression();
    const attentes = [];
    racine.querySelectorAll(".ib-carte-leaflet").forEach((zone) => {
        const spec = JSON.parse(zone.dataset.carte);
        try {
            attentes.push(dessinerCarteImpression(zone, spec, ctx));
        } catch (erreur) {
            console.error("Carte indisponible :", erreur);
            zone.innerHTML = '<div style="padding:4mm; font-size:8pt; color:#a3442f;">Carte indisponible (connexion internet nécessaire).</div>';
        }
    });
    return Promise.all(attentes);
}

function dessinerCarteImpression(zone, spec, ctx) {
    const carte = L.map(zone, {
        zoomControl: false, scrollWheelZoom: false, dragging: false, doubleClickZoom: false, boxZoom: false,
        keyboard: false, touchZoom: false, attributionControl: true, zoomSnap: 0.25, zoomDelta: 0.5,
    });
    carte.attributionControl.setPrefix(false);
    cartesImpression.push({ uid: spec.uid, carte });
    const fonds = creerFondsCarteIGN();
    const fond = spec.fond === "satellite" ? fonds.satelliteIGN : spec.fond === "aucun" ? null : fonds.planIGN;
    if (fond) fond.addTo(carte);
    else zone.style.background = "#fbfaf5";
    const groupe = L.featureGroup().addTo(carte);          // contenu des traques : sert au cadrage
    const parcelles = L.featureGroup().addTo(carte);       // contours de parcelles : fond, hors cadrage
    const k = spec.echelle || 1;
    const traques = ctx.traques.filter((t) => spec.traques.includes(t.numero));

    // La parcelle de la battue n'est dessinée que si aucune des traques affichées n'a la sienne :
    // sinon elle apparaîtrait sur toutes les cartes (et fausserait le cadrage).
    const idsTraques = traques.map((t) => t.parcelle_id).filter(Boolean);
    // parcelle de la battue en repli seulement s'il n'y a qu'une traque (sinon elle s'afficherait sur la carte d'une autre)
    const idsParcelles = new Set(idsTraques.length > 0 ? idsTraques : (ctx.traques.length <= 1 ? [ctx.battue.parcelle_id].filter(Boolean) : []));
    idsParcelles.forEach((id) => {
        const parcelle = ctx.parcelles.find((p) => p.id === id);
        if (!parcelle || !parcelle.contour) return;
        const polygone = L.polygon(parcelle.contour, { color: "#5a7d4a", weight: 2, fillOpacity: 0.08 });
        if (spec.etiquettes === "noms") polygone.bindTooltip(echapper(parcelle.nom), { permanent: true, direction: "center", className: "etiquette-parcelle" });
        parcelles.addLayer(polygone);
    });
    traques.forEach((t) => {
        { const ind = indicesMouvants(elementsDeTraque(t)); elementsDeTraque(t).forEach((e) => dessinerElement(groupe, e, t.numero, { sansInfobulle: true, numeroMouvant: ind[e.id || e.cle], echelle: k })); }
        (t.parkings || []).forEach((p) => {
            groupe.addLayer(L.marker([p.lat, p.lng], { icon: iconeEchelle(iconePointCarte("🅿️", "#3a6b8a"), k) }));
        });
        (t.acces || []).forEach((a) => {
            groupe.addLayer(L.marker([a.lat, a.lng], { icon: iconeEchelle(iconePointCarte("🚪", "#8a6d3a"), k) }));
        });
        const nbPostes = postesDeTraque(ctx, t).length;
        postesDeTraque(ctx, t).forEach((poste, index) => {
            groupe.addLayer(L.marker([poste.lat, poste.lng], { icon: iconeEchelle(iconePosteCouleur(index + 1, couleurTraque(t.numero), nbPostes > 12 ? 20 : 26), k) }));
        });
    });

    parcelles.eachLayer((l) => l.bringToBack());
    carte.invalidateSize();
    if (spec.cadrage && Array.isArray(spec.cadrage.centre)) carte.setView(spec.cadrage.centre, spec.cadrage.zoom, { animate: false });
    else if (groupe.getLayers().length > 0) carte.fitBounds(groupe.getBounds(), { padding: [22, 22], maxZoom: 17 });
    else if (parcelles.getLayers().length > 0) carte.fitBounds(parcelles.getBounds(), { padding: [22, 22], maxZoom: 17 });
    else carte.setView([46.6, 2.5], 6);

    if (!fond) return Promise.resolve();
    return new Promise((resolve) => {
        let termine = false;
        const fin = () => { if (!termine) { termine = true; resolve(); } };
        fond.once("load", fin);
        setTimeout(fin, 9000);
    });
}

// ----------------------------------------------------------------------------
// Cadrage manuel : « Cadrer » rend les cartes d'un bloc déplaçables et zoomables, « Figer » les verrouille
// ----------------------------------------------------------------------------

let cadrageEnCours = null;   // uid du bloc en cours de cadrage
let synchroCadrage = false;

function cartesDuBloc(uid) {
    return cartesImpression.filter((c) => c.uid === uid).map((c) => c.carte);
}

function interactionCarte(carte, active) {
    ["dragging", "scrollWheelZoom", "doubleClickZoom", "boxZoom", "keyboard", "touchZoom"].forEach((h) => {
        if (carte[h]) carte[h][active ? "enable" : "disable"]();
    });
    if (active && !carte._zoomControlCadrage) {
        carte._zoomControlCadrage = L.control.zoom({ position: "topleft" }).addTo(carte);
    }
    if (!active && carte._zoomControlCadrage) {
        carte._zoomControlCadrage.remove();
        carte._zoomControlCadrage = null;
    }
    carte.getContainer().style.cursor = active ? "grab" : "";
}

function activerCadrage(uid) {
    terminerCadrage();
    const cartes = cartesDuBloc(uid);
    if (cartes.length === 0) return false;
    cadrageEnCours = uid;
    cartes.forEach((carte) => {
        interactionCarte(carte, true);
        carte.on("moveend", () => {
            if (synchroCadrage) return;
            synchroCadrage = true;
            cartes.forEach((autre) => { if (autre !== carte) autre.setView(carte.getCenter(), carte.getZoom(), { animate: false }); });
            synchroCadrage = false;
        });
    });
    return true;
}

function terminerCadrage() {
    if (!cadrageEnCours) return;
    cartesDuBloc(cadrageEnCours).forEach((carte) => { carte.off("moveend"); interactionCarte(carte, false); });
    cadrageEnCours = null;
}

/** Verrouille les cartes du bloc et retourne le cadrage à enregistrer : { centre: [lat, lng], zoom }. */
function figerCadrage(uid) {
    const cartes = cartesDuBloc(uid);
    const reference = cartes[0];
    terminerCadrage();
    if (!reference) return null;
    const c = reference.getCenter();
    return { centre: [Number(c.lat.toFixed(6)), Number(c.lng.toFixed(6))], zoom: reference.getZoom() };
}
