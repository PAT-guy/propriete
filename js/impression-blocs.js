/**
 * Mise en page des documents imprimés : livret de battue (A4 paysage plié en deux) et fiche de gestion (A4 recto-verso).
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
    registre:  { libelle: "Registre (vert profond, ivoire)", primaire: "#1f3d2b", secondaire: "#5d5a4e", accent: "#1f3d2b", filet: "#b9b4a3", papier: "#faf7ef" },
    perso:     { libelle: "Personnalisée (couleurs au choix)", primaire: "#2f4a33", secondaire: "#6b4a2b", accent: "#b8892f", filet: "#c9b98f", papier: "#f7f1e3" },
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
    registre:  { libelle: "Registre (EB Garamond, fournie)", pile: '"EB Garamond Domaine", Garamond, "Palatino Linotype", Georgia, serif' },
    machine:   { libelle: "Machine à écrire", pile: '"Courier New", Courier, monospace' },
};

/** Choix d'apparence proposés dans le panneau : [clé du style, libellé, valeurs possibles]. */
const CHOIX_APPARENCE = [
    ["cadreStyle", "Cadre", [["double", "Double filet"], ["simple", "Filet simple"], ["epais", "Épais"], ["pointille", "Pointillé"], ["aucun", "Aucun"]]],
    ["titreStyle", "Titres de section", [["souligne", "Soulignés"], ["bandeau", "Bandeau coloré"], ["pastille", "Pastille"], ["simple", "Barre à gauche"], ["marge", "En marge"]]],
    ["cartes", "Fonds de carte", [["couleur", "En couleurs"], ["teintes", "Teintés, postes en couleurs"]]],
    ["titreCasse", "Casse des titres", [["maj", "MAJUSCULES"], ["normale", "Normale"]]],
    ["tableStyle", "Tableaux", [["grille", "Grille"], ["lignes", "Lignes horizontales"], ["zebre", "Zébré"], ["ouvert", "Sans bordures"]]],
    ["coins", "Coins", [["arrondis", "Arrondis"], ["droits", "Droits"], ["ronds", "Très arrondis"]]],
    ["fond", "Fond du papier", [["blanc", "Blanc"], ["creme", "Crème"], ["vert", "Vert très pâle"], ["gris", "Gris très pâle"]]],
];

const ENTETE_SVG_TRAIT = 'style="fill:none; stroke:currentColor; stroke-width:1.5; stroke-linecap:round; stroke-linejoin:round" ';
const ORNEMENTS = {
    logo: { libelle: "Logo (Chêne et bois)", svg: '<svg viewBox="50 60 300 300" aria-hidden="true"><path d="M235.8 334.1L236.7 334.3L237.8 334.5L239.2 334.9L240.8 335.4L242.6 335.9L244.5 336.4L246.5 336.9L248.6 337.5L250.8 338.0L253.0 338.5L255.1 338.9L257.3 339.2L259.4 339.4L261.5 339.5L263.3 339.5L265.2 339.4L267.0 339.3L268.7 339.1L270.5 338.8L272.2 338.5L274.0 338.2L275.7 337.7L277.3 337.3L279.0 336.7L280.6 336.1L282.2 335.5L283.7 334.8L285.3 334.0L286.8 333.1L288.4 332.1L289.9 331.0L291.4 329.8L292.9 328.5L294.3 327.2L295.7 325.9L297.0 324.6L298.2 323.4L299.3 322.2L300.3 321.1L301.2 320.2L301.9 319.3L302.5 318.6L301.5 317.4L300.7 317.8L299.7 318.4L298.5 319.1L297.3 319.9L296.0 320.8L294.6 321.7L293.1 322.7L291.6 323.7L290.0 324.6L288.5 325.5L287.0 326.3L285.5 327.0L284.1 327.6L282.7 328.0L281.4 328.3L280.0 328.6L278.6 328.8L277.1 329.0L275.7 329.2L274.2 329.3L272.8 329.3L271.3 329.4L269.8 329.3L268.4 329.2L266.9 329.1L265.4 328.9L263.9 328.7L262.5 328.5L261.1 328.1L259.6 327.7L258.0 327.2L256.2 326.6L254.4 325.9L252.5 325.2L250.7 324.4L248.9 323.7L247.2 322.9L245.5 322.2L244.0 321.5L242.6 320.9L241.3 320.3L240.2 319.9Z"/><path d="M272.7 317.1L273.6 316.9L274.8 316.7L276.3 316.5L278.1 316.3L280.0 316.1L282.1 315.8L284.2 315.5L286.5 315.2L288.7 314.8L291.0 314.4L293.3 314.0L295.5 313.4L297.6 312.8L299.6 312.1L301.4 311.3L303.1 310.5L304.8 309.6L306.4 308.7L308.0 307.7L309.5 306.7L311.0 305.6L312.5 304.5L313.9 303.4L315.2 302.2L316.5 301.0L317.8 299.8L319.0 298.6L320.2 297.3L321.4 295.8L322.5 294.3L323.6 292.7L324.6 291.0L325.6 289.3L326.6 287.5L327.4 285.8L328.3 284.1L329.0 282.5L329.7 281.0L330.3 279.6L330.9 278.4L331.3 277.3L331.7 276.4L330.3 275.6L329.7 276.3L328.9 277.2L328.1 278.3L327.1 279.5L326.2 280.8L325.1 282.2L324.1 283.7L322.9 285.2L321.8 286.7L320.6 288.1L319.4 289.4L318.2 290.7L317.0 291.8L315.8 292.7L314.6 293.6L313.3 294.5L312.0 295.3L310.7 296.2L309.4 296.9L308.0 297.7L306.6 298.4L305.2 299.0L303.7 299.6L302.3 300.2L300.8 300.7L299.4 301.2L297.9 301.6L296.4 301.9L294.9 302.2L293.3 302.4L291.4 302.6L289.5 302.8L287.4 302.9L285.4 302.9L283.3 303.0L281.2 303.0L279.2 303.0L277.3 303.0L275.6 302.9L274.0 302.9L272.5 302.9L271.3 302.9Z"/><path d="M315.9 261.5L316.5 261.0L317.2 260.4L318.0 259.7L319.1 258.9L320.2 258.0L321.4 257.0L322.7 256.0L324.1 254.9L325.4 253.8L326.8 252.6L328.1 251.4L329.4 250.1L330.6 248.8L331.7 247.5L332.6 246.2L333.5 245.0L334.4 243.7L335.3 242.4L336.1 241.0L336.9 239.7L337.7 238.3L338.4 236.9L339.1 235.5L339.7 234.0L340.3 232.6L340.9 231.1L341.4 229.6L341.8 228.1L342.2 226.5L342.6 224.8L342.9 223.0L343.1 221.2L343.3 219.3L343.5 217.5L343.6 215.7L343.7 214.0L343.8 212.3L343.8 210.8L343.8 209.4L343.8 208.1L343.8 207.0L343.8 206.1L342.2 205.9L341.9 206.7L341.6 207.8L341.2 209.0L340.9 210.4L340.6 211.9L340.2 213.5L339.8 215.1L339.4 216.8L338.9 218.5L338.4 220.2L337.9 221.8L337.4 223.3L336.8 224.7L336.2 225.9L335.5 227.1L334.8 228.3L334.1 229.4L333.3 230.6L332.5 231.7L331.7 232.8L330.8 233.8L330.0 234.9L329.1 235.9L328.1 236.9L327.2 237.8L326.2 238.8L325.3 239.7L324.3 240.5L323.4 241.3L322.3 242.1L321.1 242.9L319.9 243.7L318.6 244.5L317.2 245.3L315.9 246.1L314.6 246.9L313.3 247.6L312.0 248.3L310.9 248.9L309.8 249.5L308.8 250.1L308.1 250.5Z"/><path d="M322.1 208.0L322.5 207.5L323.1 206.8L323.8 206.0L324.7 205.1L325.6 204.1L326.6 202.9L327.7 201.8L328.8 200.5L329.9 199.2L331.0 197.9L332.0 196.5L333.0 195.1L333.9 193.7L334.7 192.3L335.4 190.9L336.0 189.5L336.5 188.1L337.0 186.7L337.4 185.3L337.9 183.8L338.2 182.4L338.5 181.0L338.8 179.5L339.1 178.1L339.3 176.6L339.4 175.2L339.5 173.8L339.6 172.3L339.7 170.8L339.6 169.2L339.5 167.6L339.3 166.0L339.1 164.4L338.9 162.8L338.6 161.2L338.3 159.7L338.0 158.3L337.8 156.9L337.5 155.7L337.2 154.6L337.0 153.7L336.8 152.9L335.2 153.1L335.1 153.9L335.1 154.8L335.1 156.0L335.1 157.2L335.1 158.6L335.1 160.0L335.1 161.5L335.1 163.1L335.1 164.6L335.1 166.2L335.0 167.7L334.8 169.1L334.6 170.4L334.4 171.7L334.1 172.9L333.7 174.1L333.3 175.4L332.9 176.6L332.5 177.8L332.0 179.0L331.5 180.2L331.0 181.4L330.4 182.5L329.9 183.7L329.2 184.7L328.6 185.8L327.9 186.8L327.3 187.7L326.6 188.6L325.8 189.5L324.9 190.5L323.8 191.5L322.8 192.5L321.7 193.5L320.5 194.5L319.4 195.4L318.3 196.3L317.3 197.2L316.3 198.0L315.4 198.7L314.5 199.4L313.9 200.0Z"/><path d="M315.5 170.4L315.7 169.7L316.1 169.0L316.5 168.1L317.0 167.0L317.6 165.8L318.2 164.6L318.9 163.2L319.6 161.8L320.2 160.4L320.8 158.9L321.4 157.5L321.9 156.0L322.4 154.5L322.7 153.0L323.0 151.7L323.2 150.3L323.3 149.0L323.4 147.7L323.5 146.3L323.5 145.0L323.5 143.7L323.4 142.3L323.3 141.0L323.2 139.7L323.0 138.5L322.8 137.2L322.6 135.9L322.4 134.7L322.1 133.4L321.7 132.0L321.2 130.7L320.7 129.3L320.2 128.0L319.7 126.7L319.1 125.4L318.5 124.2L318.0 123.0L317.4 121.9L316.9 120.9L316.5 120.1L316.1 119.3L315.8 118.7L314.2 119.3L314.3 120.0L314.5 120.8L314.8 121.8L315.0 122.8L315.4 124.0L315.7 125.2L316.0 126.5L316.4 127.8L316.7 129.1L317.0 130.4L317.2 131.7L317.4 133.0L317.6 134.2L317.6 135.3L317.6 136.4L317.6 137.6L317.6 138.7L317.5 139.9L317.4 141.0L317.3 142.2L317.2 143.3L317.0 144.5L316.8 145.6L316.5 146.7L316.3 147.8L316.0 148.9L315.6 150.0L315.3 151.0L314.9 151.9L314.4 153.0L313.8 154.1L313.2 155.3L312.5 156.5L311.7 157.7L311.0 158.9L310.2 160.0L309.5 161.2L308.8 162.2L308.1 163.2L307.5 164.1L306.9 165.0L306.5 165.6Z"/><path d="M307.5 148.4L307.2 148.2L306.7 148.0L306.2 147.7L305.7 147.3L305.0 146.9L304.3 146.5L303.5 146.1L302.7 145.6L301.9 145.1L301.1 144.6L300.2 144.2L299.3 143.7L298.4 143.3L297.5 143.0L296.6 142.6L295.7 142.4L294.8 142.1L293.9 141.8L293.0 141.5L292.0 141.2L291.1 141.0L290.1 140.8L289.2 140.6L288.2 140.4L287.2 140.2L286.3 140.1L285.3 140.0L284.3 139.9L283.3 139.8L282.3 139.8L281.3 139.9L280.2 139.9L279.2 140.0L278.2 140.1L277.2 140.3L276.2 140.4L275.3 140.5L274.5 140.7L273.7 140.8L273.0 141.0L272.5 141.1L272.0 141.2L272.0 142.8L272.5 142.9L273.1 143.0L273.8 143.0L274.6 143.1L275.5 143.1L276.4 143.2L277.3 143.2L278.3 143.3L279.2 143.4L280.2 143.5L281.1 143.6L282.0 143.7L282.9 143.9L283.7 144.1L284.4 144.4L285.2 144.6L286.0 144.9L286.8 145.2L287.7 145.5L288.5 145.9L289.3 146.3L290.1 146.6L290.9 147.0L291.7 147.4L292.4 147.8L293.2 148.2L293.9 148.6L294.5 149.0L295.1 149.4L295.8 149.9L296.4 150.3L297.0 150.9L297.7 151.4L298.3 151.9L299.0 152.4L299.6 153.0L300.1 153.5L300.7 154.0L301.2 154.5L301.7 154.9L302.1 155.3L302.5 155.6Z"/><path d="M213.3 342.4L214.4 342.2L215.7 342.0L217.5 341.9L219.6 341.7L222.0 341.5L224.7 341.3L227.5 341.0L230.5 340.6L233.6 340.1L236.8 339.5L240.1 338.8L243.4 337.8L246.7 336.7L249.9 335.4L252.9 333.9L255.8 332.3L258.8 330.7L261.8 328.9L264.8 326.9L267.8 324.9L270.8 322.8L273.7 320.6L276.6 318.3L279.5 316.0L282.3 313.6L285.0 311.1L287.6 308.6L290.0 306.0L292.4 303.5L294.6 300.8L296.9 298.1L299.0 295.3L301.1 292.5L303.2 289.6L305.1 286.6L307.0 283.6L308.8 280.5L310.5 277.4L312.1 274.3L313.6 271.1L315.0 267.9L316.3 264.6L317.4 261.3L318.5 258.0L319.5 254.6L320.4 251.1L321.1 247.6L321.8 244.1L322.4 240.6L322.9 237.1L323.3 233.5L323.6 230.0L323.8 226.5L324.0 223.0L324.0 219.5L324.0 216.0L323.8 212.6L323.5 209.1L323.1 205.6L322.7 202.1L322.1 198.7L321.4 195.2L320.7 191.8L319.9 188.4L319.0 185.0L318.1 181.7L317.1 178.4L316.1 175.2L315.0 172.1L313.9 169.0L312.7 165.9L311.3 162.8L309.7 159.6L308.1 156.4L306.3 153.2L304.6 150.1L302.8 147.1L301.1 144.3L299.4 141.6L297.8 139.0L296.3 136.7L295.0 134.7L293.9 132.9L293.0 131.5L291.0 132.5L291.7 134.1L292.6 136.0L293.7 138.2L294.9 140.7L296.3 143.3L297.7 146.1L299.2 149.1L300.7 152.2L302.2 155.3L303.6 158.5L304.9 161.7L306.1 164.9L307.2 168.0L308.1 171.0L308.9 174.0L309.7 177.1L310.4 180.2L311.1 183.4L311.7 186.7L312.3 189.9L312.8 193.2L313.2 196.5L313.6 199.8L313.9 203.1L314.1 206.4L314.2 209.6L314.2 212.8L314.0 216.0L313.8 219.1L313.5 222.3L313.2 225.5L312.7 228.8L312.2 232.0L311.6 235.2L310.8 238.4L310.1 241.6L309.2 244.7L308.3 247.8L307.2 250.8L306.1 253.7L305.0 256.6L303.7 259.4L302.4 262.1L301.0 264.8L299.4 267.5L297.8 270.2L296.1 272.8L294.4 275.4L292.5 277.9L290.6 280.4L288.6 282.8L286.6 285.2L284.5 287.5L282.3 289.7L280.2 291.9L278.0 294.0L275.7 296.0L273.4 297.9L270.9 299.9L268.3 301.8L265.7 303.7L263.0 305.6L260.2 307.3L257.5 309.0L254.8 310.6L252.1 312.0L249.4 313.4L246.8 314.6L244.3 315.7L242.1 316.6L240.0 317.3L237.9 317.9L235.6 318.3L233.2 318.7L230.7 319.0L228.2 319.2L225.7 319.3L223.3 319.4L220.9 319.4L218.6 319.4L216.5 319.4L214.4 319.4L212.4 319.5L210.7 319.6Z"/><g transform="translate(400 0) scale(-1 1)"><path d="M235.8 334.1L236.7 334.3L237.8 334.5L239.2 334.9L240.8 335.4L242.6 335.9L244.5 336.4L246.5 336.9L248.6 337.5L250.8 338.0L253.0 338.5L255.1 338.9L257.3 339.2L259.4 339.4L261.5 339.5L263.3 339.5L265.2 339.4L267.0 339.3L268.7 339.1L270.5 338.8L272.2 338.5L274.0 338.2L275.7 337.7L277.3 337.3L279.0 336.7L280.6 336.1L282.2 335.5L283.7 334.8L285.3 334.0L286.8 333.1L288.4 332.1L289.9 331.0L291.4 329.8L292.9 328.5L294.3 327.2L295.7 325.9L297.0 324.6L298.2 323.4L299.3 322.2L300.3 321.1L301.2 320.2L301.9 319.3L302.5 318.6L301.5 317.4L300.7 317.8L299.7 318.4L298.5 319.1L297.3 319.9L296.0 320.8L294.6 321.7L293.1 322.7L291.6 323.7L290.0 324.6L288.5 325.5L287.0 326.3L285.5 327.0L284.1 327.6L282.7 328.0L281.4 328.3L280.0 328.6L278.6 328.8L277.1 329.0L275.7 329.2L274.2 329.3L272.8 329.3L271.3 329.4L269.8 329.3L268.4 329.2L266.9 329.1L265.4 328.9L263.9 328.7L262.5 328.5L261.1 328.1L259.6 327.7L258.0 327.2L256.2 326.6L254.4 325.9L252.5 325.2L250.7 324.4L248.9 323.7L247.2 322.9L245.5 322.2L244.0 321.5L242.6 320.9L241.3 320.3L240.2 319.9Z"/><path d="M272.7 317.1L273.6 316.9L274.8 316.7L276.3 316.5L278.1 316.3L280.0 316.1L282.1 315.8L284.2 315.5L286.5 315.2L288.7 314.8L291.0 314.4L293.3 314.0L295.5 313.4L297.6 312.8L299.6 312.1L301.4 311.3L303.1 310.5L304.8 309.6L306.4 308.7L308.0 307.7L309.5 306.7L311.0 305.6L312.5 304.5L313.9 303.4L315.2 302.2L316.5 301.0L317.8 299.8L319.0 298.6L320.2 297.3L321.4 295.8L322.5 294.3L323.6 292.7L324.6 291.0L325.6 289.3L326.6 287.5L327.4 285.8L328.3 284.1L329.0 282.5L329.7 281.0L330.3 279.6L330.9 278.4L331.3 277.3L331.7 276.4L330.3 275.6L329.7 276.3L328.9 277.2L328.1 278.3L327.1 279.5L326.2 280.8L325.1 282.2L324.1 283.7L322.9 285.2L321.8 286.7L320.6 288.1L319.4 289.4L318.2 290.7L317.0 291.8L315.8 292.7L314.6 293.6L313.3 294.5L312.0 295.3L310.7 296.2L309.4 296.9L308.0 297.7L306.6 298.4L305.2 299.0L303.7 299.6L302.3 300.2L300.8 300.7L299.4 301.2L297.9 301.6L296.4 301.9L294.9 302.2L293.3 302.4L291.4 302.6L289.5 302.8L287.4 302.9L285.4 302.9L283.3 303.0L281.2 303.0L279.2 303.0L277.3 303.0L275.6 302.9L274.0 302.9L272.5 302.9L271.3 302.9Z"/><path d="M315.9 261.5L316.5 261.0L317.2 260.4L318.0 259.7L319.1 258.9L320.2 258.0L321.4 257.0L322.7 256.0L324.1 254.9L325.4 253.8L326.8 252.6L328.1 251.4L329.4 250.1L330.6 248.8L331.7 247.5L332.6 246.2L333.5 245.0L334.4 243.7L335.3 242.4L336.1 241.0L336.9 239.7L337.7 238.3L338.4 236.9L339.1 235.5L339.7 234.0L340.3 232.6L340.9 231.1L341.4 229.6L341.8 228.1L342.2 226.5L342.6 224.8L342.9 223.0L343.1 221.2L343.3 219.3L343.5 217.5L343.6 215.7L343.7 214.0L343.8 212.3L343.8 210.8L343.8 209.4L343.8 208.1L343.8 207.0L343.8 206.1L342.2 205.9L341.9 206.7L341.6 207.8L341.2 209.0L340.9 210.4L340.6 211.9L340.2 213.5L339.8 215.1L339.4 216.8L338.9 218.5L338.4 220.2L337.9 221.8L337.4 223.3L336.8 224.7L336.2 225.9L335.5 227.1L334.8 228.3L334.1 229.4L333.3 230.6L332.5 231.7L331.7 232.8L330.8 233.8L330.0 234.9L329.1 235.9L328.1 236.9L327.2 237.8L326.2 238.8L325.3 239.7L324.3 240.5L323.4 241.3L322.3 242.1L321.1 242.9L319.9 243.7L318.6 244.5L317.2 245.3L315.9 246.1L314.6 246.9L313.3 247.6L312.0 248.3L310.9 248.9L309.8 249.5L308.8 250.1L308.1 250.5Z"/><path d="M322.1 208.0L322.5 207.5L323.1 206.8L323.8 206.0L324.7 205.1L325.6 204.1L326.6 202.9L327.7 201.8L328.8 200.5L329.9 199.2L331.0 197.9L332.0 196.5L333.0 195.1L333.9 193.7L334.7 192.3L335.4 190.9L336.0 189.5L336.5 188.1L337.0 186.7L337.4 185.3L337.9 183.8L338.2 182.4L338.5 181.0L338.8 179.5L339.1 178.1L339.3 176.6L339.4 175.2L339.5 173.8L339.6 172.3L339.7 170.8L339.6 169.2L339.5 167.6L339.3 166.0L339.1 164.4L338.9 162.8L338.6 161.2L338.3 159.7L338.0 158.3L337.8 156.9L337.5 155.7L337.2 154.6L337.0 153.7L336.8 152.9L335.2 153.1L335.1 153.9L335.1 154.8L335.1 156.0L335.1 157.2L335.1 158.6L335.1 160.0L335.1 161.5L335.1 163.1L335.1 164.6L335.1 166.2L335.0 167.7L334.8 169.1L334.6 170.4L334.4 171.7L334.1 172.9L333.7 174.1L333.3 175.4L332.9 176.6L332.5 177.8L332.0 179.0L331.5 180.2L331.0 181.4L330.4 182.5L329.9 183.7L329.2 184.7L328.6 185.8L327.9 186.8L327.3 187.7L326.6 188.6L325.8 189.5L324.9 190.5L323.8 191.5L322.8 192.5L321.7 193.5L320.5 194.5L319.4 195.4L318.3 196.3L317.3 197.2L316.3 198.0L315.4 198.7L314.5 199.4L313.9 200.0Z"/><path d="M315.5 170.4L315.7 169.7L316.1 169.0L316.5 168.1L317.0 167.0L317.6 165.8L318.2 164.6L318.9 163.2L319.6 161.8L320.2 160.4L320.8 158.9L321.4 157.5L321.9 156.0L322.4 154.5L322.7 153.0L323.0 151.7L323.2 150.3L323.3 149.0L323.4 147.7L323.5 146.3L323.5 145.0L323.5 143.7L323.4 142.3L323.3 141.0L323.2 139.7L323.0 138.5L322.8 137.2L322.6 135.9L322.4 134.7L322.1 133.4L321.7 132.0L321.2 130.7L320.7 129.3L320.2 128.0L319.7 126.7L319.1 125.4L318.5 124.2L318.0 123.0L317.4 121.9L316.9 120.9L316.5 120.1L316.1 119.3L315.8 118.7L314.2 119.3L314.3 120.0L314.5 120.8L314.8 121.8L315.0 122.8L315.4 124.0L315.7 125.2L316.0 126.5L316.4 127.8L316.7 129.1L317.0 130.4L317.2 131.7L317.4 133.0L317.6 134.2L317.6 135.3L317.6 136.4L317.6 137.6L317.6 138.7L317.5 139.9L317.4 141.0L317.3 142.2L317.2 143.3L317.0 144.5L316.8 145.6L316.5 146.7L316.3 147.8L316.0 148.9L315.6 150.0L315.3 151.0L314.9 151.9L314.4 153.0L313.8 154.1L313.2 155.3L312.5 156.5L311.7 157.7L311.0 158.9L310.2 160.0L309.5 161.2L308.8 162.2L308.1 163.2L307.5 164.1L306.9 165.0L306.5 165.6Z"/><path d="M307.5 148.4L307.2 148.2L306.7 148.0L306.2 147.7L305.7 147.3L305.0 146.9L304.3 146.5L303.5 146.1L302.7 145.6L301.9 145.1L301.1 144.6L300.2 144.2L299.3 143.7L298.4 143.3L297.5 143.0L296.6 142.6L295.7 142.4L294.8 142.1L293.9 141.8L293.0 141.5L292.0 141.2L291.1 141.0L290.1 140.8L289.2 140.6L288.2 140.4L287.2 140.2L286.3 140.1L285.3 140.0L284.3 139.9L283.3 139.8L282.3 139.8L281.3 139.9L280.2 139.9L279.2 140.0L278.2 140.1L277.2 140.3L276.2 140.4L275.3 140.5L274.5 140.7L273.7 140.8L273.0 141.0L272.5 141.1L272.0 141.2L272.0 142.8L272.5 142.9L273.1 143.0L273.8 143.0L274.6 143.1L275.5 143.1L276.4 143.2L277.3 143.2L278.3 143.3L279.2 143.4L280.2 143.5L281.1 143.6L282.0 143.7L282.9 143.9L283.7 144.1L284.4 144.4L285.2 144.6L286.0 144.9L286.8 145.2L287.7 145.5L288.5 145.9L289.3 146.3L290.1 146.6L290.9 147.0L291.7 147.4L292.4 147.8L293.2 148.2L293.9 148.6L294.5 149.0L295.1 149.4L295.8 149.9L296.4 150.3L297.0 150.9L297.7 151.4L298.3 151.9L299.0 152.4L299.6 153.0L300.1 153.5L300.7 154.0L301.2 154.5L301.7 154.9L302.1 155.3L302.5 155.6Z"/><path d="M213.3 342.4L214.4 342.2L215.7 342.0L217.5 341.9L219.6 341.7L222.0 341.5L224.7 341.3L227.5 341.0L230.5 340.6L233.6 340.1L236.8 339.5L240.1 338.8L243.4 337.8L246.7 336.7L249.9 335.4L252.9 333.9L255.8 332.3L258.8 330.7L261.8 328.9L264.8 326.9L267.8 324.9L270.8 322.8L273.7 320.6L276.6 318.3L279.5 316.0L282.3 313.6L285.0 311.1L287.6 308.6L290.0 306.0L292.4 303.5L294.6 300.8L296.9 298.1L299.0 295.3L301.1 292.5L303.2 289.6L305.1 286.6L307.0 283.6L308.8 280.5L310.5 277.4L312.1 274.3L313.6 271.1L315.0 267.9L316.3 264.6L317.4 261.3L318.5 258.0L319.5 254.6L320.4 251.1L321.1 247.6L321.8 244.1L322.4 240.6L322.9 237.1L323.3 233.5L323.6 230.0L323.8 226.5L324.0 223.0L324.0 219.5L324.0 216.0L323.8 212.6L323.5 209.1L323.1 205.6L322.7 202.1L322.1 198.7L321.4 195.2L320.7 191.8L319.9 188.4L319.0 185.0L318.1 181.7L317.1 178.4L316.1 175.2L315.0 172.1L313.9 169.0L312.7 165.9L311.3 162.8L309.7 159.6L308.1 156.4L306.3 153.2L304.6 150.1L302.8 147.1L301.1 144.3L299.4 141.6L297.8 139.0L296.3 136.7L295.0 134.7L293.9 132.9L293.0 131.5L291.0 132.5L291.7 134.1L292.6 136.0L293.7 138.2L294.9 140.7L296.3 143.3L297.7 146.1L299.2 149.1L300.7 152.2L302.2 155.3L303.6 158.5L304.9 161.7L306.1 164.9L307.2 168.0L308.1 171.0L308.9 174.0L309.7 177.1L310.4 180.2L311.1 183.4L311.7 186.7L312.3 189.9L312.8 193.2L313.2 196.5L313.6 199.8L313.9 203.1L314.1 206.4L314.2 209.6L314.2 212.8L314.0 216.0L313.8 219.1L313.5 222.3L313.2 225.5L312.7 228.8L312.2 232.0L311.6 235.2L310.8 238.4L310.1 241.6L309.2 244.7L308.3 247.8L307.2 250.8L306.1 253.7L305.0 256.6L303.7 259.4L302.4 262.1L301.0 264.8L299.4 267.5L297.8 270.2L296.1 272.8L294.4 275.4L292.5 277.9L290.6 280.4L288.6 282.8L286.6 285.2L284.5 287.5L282.3 289.7L280.2 291.9L278.0 294.0L275.7 296.0L273.4 297.9L270.9 299.9L268.3 301.8L265.7 303.7L263.0 305.6L260.2 307.3L257.5 309.0L254.8 310.6L252.1 312.0L249.4 313.4L246.8 314.6L244.3 315.7L242.1 316.6L240.0 317.3L237.9 317.9L235.6 318.3L233.2 318.7L230.7 319.0L228.2 319.2L225.7 319.3L223.3 319.4L220.9 319.4L218.6 319.4L216.5 319.4L214.4 319.4L212.4 319.5L210.7 319.6Z"/></g><g transform="translate(200 78) scale(1.12)" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M0 -8C4.4 -8.0 7.0 -7.6 11 -5C15.0 -2.4 17.8 0.4 20 5C22.2 9.6 22.6 13.2 22 18C21.4 22.8 17.4 25.6 17 29C16.6 32.4 17.0 35.2 20 35C23.0 34.8 27.0 29.2 32 28C37.0 26.8 41.2 26.8 45 29C48.8 31.2 50.8 34.6 51 39C51.2 43.4 50.0 47.0 46 51C42.0 55.0 34.4 56.2 31 59C27.6 61.8 26.4 64.6 29 65C31.6 65.4 37.8 61.0 44 61C50.2 61.0 55.6 61.8 60 65C64.4 68.2 66.2 72.2 66 77C65.8 81.8 64.6 85.4 59 89C53.4 92.6 44.0 93.0 38 95C32.0 97.0 28.0 98.2 29 99C30.0 99.8 38.0 97.6 43 99C48.0 100.4 51.6 102.4 54 106C56.4 109.6 57.0 113.2 55 117C53.0 120.8 50.2 123.0 44 125C37.8 127.0 29.0 125.8 24 127C19.0 128.2 17.8 129.6 19 131C20.2 132.4 26.8 131.8 30 134C33.2 136.2 35.4 138.8 35 142C34.6 145.2 32.4 148.0 28 150C23.6 152.0 17.0 150.0 13 152C9.0 154.0 9.4 156.0 8 160C6.6 164.0 7.6 167.2 6 172C4.4 176.8 2.4 184.0 0 184C-2.4 184.0 -4.4 176.8 -6 172C-7.6 167.2 -6.6 164.0 -8 160C-9.4 156.0 -9.0 154.0 -13 152C-17.0 150.0 -23.6 152.0 -28 150C-32.4 148.0 -34.6 145.2 -35 142C-35.4 138.8 -33.2 136.2 -30 134C-26.8 131.8 -20.2 132.4 -19 131C-17.8 129.6 -19.0 128.2 -24 127C-29.0 125.8 -37.8 127.0 -44 125C-50.2 123.0 -53.0 120.8 -55 117C-57.0 113.2 -56.4 109.6 -54 106C-51.6 102.4 -48.0 100.4 -43 99C-38.0 97.6 -30.0 99.8 -29 99C-28.0 98.2 -32.0 97.0 -38 95C-44.0 93.0 -53.4 92.6 -59 89C-64.6 85.4 -65.8 81.8 -66 77C-66.2 72.2 -64.4 68.2 -60 65C-55.6 61.8 -50.2 61.0 -44 61C-37.8 61.0 -31.6 65.4 -29 65C-26.4 64.6 -27.6 61.8 -31 59C-34.4 56.2 -42.0 55.0 -46 51C-50.0 47.0 -51.2 43.4 -51 39C-50.8 34.6 -48.8 31.2 -45 29C-41.2 26.8 -37.0 26.8 -32 28C-27.0 29.2 -23.0 34.8 -20 35C-17.0 35.2 -16.6 32.4 -17 29C-17.4 25.6 -21.4 22.8 -22 18C-22.6 13.2 -22.2 9.6 -20 5C-17.8 0.4 -15.0 -2.4 -11 -5C-7.0 -7.6 -4.4 -8.0 0 -8Z"/><path d="M0 26V212M0 62L30 44M0 62L-30 44M0 102L40 82M0 102L-40 82M0 136L28 116M0 136L-28 116"/></g></svg>' },
    chene: { libelle: "Feuille de chêne", svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.800c1.600 1 2 2.600 1.500 3.700 2-.8 3.700.3 3.200 1.900 2.100-.2 3.400 1.700 2.200 3.100 1.500.8 1.200 2.800-.6 3.100.6 1.500-1.200 2.800-3 2.100-.5 1.300-1.800 2-3.300 2s-2.800-.7-3.300-2c-1.800.7-3.600-.6-3-2.100-1.800-.3-2.100-2.300-.6-3.100-1.200-1.400.1-3.300 2.200-3.100-.5-1.600 1.200-2.700 3.200-1.900-.5-1.100-.1-2.700 1.500-3.700z"/><path d="M11.400 17v5h1.200v-5z"/></svg>' },
    gland: { libelle: "Gland", svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.2v2.4" style="stroke:currentColor; stroke-width:1.4; stroke-linecap:round"/><path d="M4.6 10.200C4.600 6.200 7.800 3.800 12 3.800s7.400 2.400 7.400 6.400z"/><path d="M5.800 11.800h12.400c-.2 4.600-2.800 8.400-6.200 10.400-3.400-2-6-5.800-6.200-10.400z"/></svg>' },
    cerf: { libelle: "Tête de cerf", svg: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.600 8.700 13.400c-.5-1.200.3-2.300 1.500-2.300h3.600c1.200 0 2 1.100 1.500 2.300z"/><path d="M8.500 11.800 4.800 10.300l2.600 3.400zM15.500 11.800l3.700-1.500-2.600 3.400z"/><g ${ENTETE_SVG_TRAIT}><path d="M10.400 10.600C8.800 8.400 8.200 6 8.200 2.800M9.200 8.300 6 7.800M8.500 5.700 5.500 4.300M8.300 4.200l1.800-1.600"/><path d="M13.600 10.600c1.600-2.200 2.200-4.600 2.200-7.800M14.800 8.300 18 7.800M15.500 5.700l3-1.400M15.700 4.200l-1.800-1.600"/></g></svg>` },
    cor: { libelle: "Cor de chasse", svg: `<svg viewBox="0 0 24 24" aria-hidden="true"><g style="fill:none; stroke:currentColor; stroke-width:2.1; stroke-linecap:round; stroke-linejoin:round"><path d="M6.600 6.800C2.800 8.600 2.200 14.800 6.800 17.400 11 19.600 17 17.600 17 12.600 17 8.400 12.400 6.400 9.400 8.600 6.800 10.600 7.200 14.400 10.200 15"/><path d="M6.600 6.800 4.600 4.200"/></g><path d="M16.200 10.600 22.200 7.200v9.400l-5.200-3z"/></svg>` },
};

function ornementSvg(o, ctx) {
    // Anciennes mises en page : « ornement » était une case à cocher (feuille de chêne).
    const cle = o.ornement === true ? "chene" : o.ornement === false || !o.ornement ? "aucun" : o.ornement;
    // Le blason du domaine prend la place du logo du site.
    if (cle === "logo" && ctx && ctx.identite && ctx.identite.blason) return `<span class="ib-ornement ib-blason"><img src="${esc(ctx.identite.blason)}" alt=""></span>`;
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
    return vehiculesDepuisTexte(texte).map((v) => `<div><strong>${esc(v.nom)}</strong>${v.conducteur || v.postes ? ` <span class="ib-precisions">${[v.conducteur ? esc(v.conducteur) : "", v.postes ? "postes " + esc(v.postes) : ""].filter(Boolean).join(", ")}</span>` : ""}</div>`).join("");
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
        rdv_lieu: ctx.battue.lieu_rdv || "", rdv_heure: heureFrancaise(ctx.battue.heure_rdv),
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

/** « Consignes signées le … » pour la saison de la battue, rien si le chasseur doit encore signer. */
function signatureDeLaSaison(ctx, chasseur) {
    if (!ctx.battue.date_battue || !(ctx.signatures || []).length) return "";
    const saison = saisonDeDate(ctx.battue.date_battue);
    const s = ctx.signatures.find((x) => x.chasseur_id === chasseur.id && x.saison === saison);
    return s ? `<small>Consignes signées le ${dateFrancaise(s.date_signature)}</small>` : "";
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
    return '<div class="ib-texte" style="color:#888;">Aucune traque : ajoutez-les dans le plan de battue.</div>';
}

function lignesVidesTable(n, colonnes) {
    return Array.from({ length: n }, () => `<tr>${'<td class="libre"></td>'.repeat(colonnes)}</tr>`).join("");
}

// ----------------------------------------------------------------------------
// Catalogue des blocs
// ----------------------------------------------------------------------------

const TEXTE_ANGLE_TIR = "Depuis votre poste, faites 5 pas vers votre voisin, puis 3 pas de côté : la ligne entre votre poste et ce point marque les 30°. Recommencez de l'autre côté, vers l'autre voisin ou vers un danger (maison, route). Ne tirez qu'entre ces deux limites, jamais dans la traque.";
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
    for (let x = -Y + 9; x < 400; x += 9) {   // coupées aux bords : rien ne dépasse quand le schéma rétrécit
        const x1 = Math.max(0, x), x2 = Math.min(400, x + Y);
        hachures += `M${x1} ${Y - (x1 - x)}L${x2} ${Y - (x2 - x)}`;
    }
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
            { cle: "style", type: "choix", libelle: "Style", defaut: "bandeau", choix: [["bandeau", "Bandeau coloré"], ["simple", "Simple, double filet"], ["centre", "Centré, ornements de chaque côté"], ["encadre", "Encadré"], ["minimal", "Minimal"], ["registre", "Registre"]] },
            { cle: "afficherDate", type: "bool", libelle: "Afficher la date sous le titre", defaut: false },
            { cle: "afficherSecteur", type: "bool", libelle: "Afficher le secteur", defaut: true },
            { cle: "ornement", type: "choix", libelle: "Ornement", defaut: "logo", choix: [["logo", "Logo (Chêne et bois)"], ["chene", "Feuille de chêne"], ["gland", "Gland"], ["cerf", "Tête de cerf"], ["cor", "Cor de chasse"], ["aucun", "Aucun"]] },
            { cle: "tailleTitre", type: "nombre", libelle: "Taille du titre (1 = normale)", defaut: 1.05, min: 0.6, max: 2, pas: 0.1 },
        ],
        rendre(ctx, o) {
            const domaine = (ctx.identite && ctx.identite.nom) || "";
            const sousTitre = [...new Set([o.afficherDate ? dateLonguePour(ctx) : "", domaine, o.afficherSecteur ? ctx.battue.secteur : ""].filter(Boolean))].join(", ");
            const style = ["bandeau", "simple", "centre", "encadre", "minimal"].includes(o.style) ? o.style : "bandeau";
            const echelle = Number(o.tailleTitre) > 0 ? Number(o.tailleTitre) : 1;
            const ornement = ornementSvg(o, ctx);
            if (o.style === "registre") {
                const jour = ctx.battue.date_battue ? new Date(ctx.battue.date_battue + "T12:00:00") : null;
                return `<header class="ib-entete ib-entete-registre" style="--ib-echelle-titre:${echelle}">
                    <div class="ib-registre-haut"><span>${esc([domaine, o.afficherSecteur ? ctx.battue.secteur : ""].filter(Boolean).join(", "))}</span>${ornement}</div>
                    <div class="ib-registre-surtitre">Battue${jour ? " du " + jour.toLocaleDateString("fr-FR", { weekday: "long" }) : ""}</div>
                    <div class="ib-titre">${esc(jour ? jour.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }).replace(/^1 /, "1er ") : remplacerVariables(o.titre, ctx))}</div>
                </header>`;
            }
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
            if (o.rdvLieu) champs.push(["Rendez-vous", ctx.battue.lieu_rdv || "à préciser"]);
            if (o.rdvHeure) champs.push(["Heure", heureFrancaise(ctx.battue.heure_rdv) || "à préciser"]);
            if (o.responsable) champs.push(["Responsable", responsable ? nomChasseurImpression(responsable) : "à préciser"]);
            if (o.parcelle) champs.push(["Parcelle", parcelle ? parcelle.nom : "à préciser"]);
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
            { cle: "presentation", type: "choix", libelle: "Présentation", defaut: "auto", choix: [["auto", "Par traque, si une traque a son propre plan"], ["traque", "Toujours par traque"], ["journee", "Une seule liste pour la journée"]] },
            { cle: "traque", type: "traque", libelle: "Traque affichée", defaut: "" },
            { cle: "nombre", type: "bool", libelle: "Colonne « à tirer » (nombre d'animaux)", defaut: true },
            { cle: "colonneNombre", type: "texte", libelle: "En-tête de la colonne « à tirer »", defaut: "À tirer" },
            { cle: "sonnerie", type: "choix", libelle: "Colonne sonnerie", defaut: "auto", choix: [["auto", "Seulement si une ligne a une sonnerie"], ["oui", "Toujours"], ["non", "Jamais"]] },
            { cle: "colonneSonnerie", type: "texte", libelle: "En-tête de la colonne sonnerie", defaut: "Sonnerie" },
            { cle: "prelevement", type: "bool", libelle: "Colonne « prélevé » à remplir", defaut: false },
            { cle: "precisions", type: "zone", libelle: "Règles sous le tableau (une par ligne, ex : 1 cerf par chasseur)", defaut: "" },
            { cle: "tailleSonnerie", type: "nombre", libelle: "Nombres et sonneries (pt)", defaut: 14, min: 8, max: 30 },
            { cle: "tailleTraque", type: "nombre", libelle: "Nom des traques (pt)", defaut: 0, min: 0, max: 30, pas: 0.5, zeroVide: true },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 6, min: 4, max: 15 },
        ],
        rendre(ctx, o) {
            const traqueChoisie = o.traque ? (ctx.traques || []).find((t) => String(t.numero) === String(o.traque)) : null;
            const lignesDuPlan = (plan) => (ctx.categories || []).map((c) => ({ c, l: (plan || []).find((x) => x.id === c.id) })).filter((x) => x.l && x.l.autorise);
            // groupes : une liste d'animaux par traque, ou une seule liste sans intitulé
            const traques = ctx.traques || [];
            const parTraque = !traqueChoisie && traques.length > 0
                && (o.presentation === "traque" || (o.presentation !== "journee" && traques.length > 1 && traques.some((t) => t.plan_jour)));
            const groupes = traqueChoisie ? [{ traques: [], lignes: lignesDuPlan(traqueChoisie.plan_jour || ctx.battue.plan_jour) }]
                : parTraque ? grouperTraquesParPlan(traques, (t) => lignesDuPlan(t.plan_jour || ctx.battue.plan_jour), o.presentation !== "traque")
                : [{ traques: [], lignes: lignesDuPlan(planChasseCombine(ctx.battue.plan_jour, traques, ctx.categories)) }];
            const lignes = groupes.flatMap((g) => g.lignes);
            if (lignes.length === 0) {
                return titreDuBloc(o, "Plan de chasse du jour") + '<div class="ib-texte" style="color:#888;">Plan de chasse du jour non renseigné : cochez les catégories dans la fiche de la battue.</div>';
            }
            // nom court de la catégorie, précisions (chevrette, chevrillard…) en petit dessous
            const libelle = (x) => libelleGibier(x) + (x.l.note ? `<br><span class="ib-precisions ib-note-traque">${esc(x.l.note)}</span>` : "");
            const libelleGibier = ({ c, l }) => (l.choix && l.choix.length === 1
                ? `<strong>${esc(l.choix[0])}</strong>`
                : l.choix && l.choix.length > 1
                ? `<strong>${esc(c.nom)}</strong><br><span class="ib-precisions">${l.choix.map(esc).join(", ")}</span>`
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
            const nbColonnes = 1 + (avecNombre ? 1 : 0) + (avecSonnerie ? 1 : 0) + (o.prelevement ? 1 : 0);
            const intitule = (g) => (g.traques.length ? `<tr class="nom-traque"${styleBandeau(o)}><td colspan="${nbColonnes}">${g.traques.map((t) =>
                `<span class="ib-nom-traque"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}"></i>${esc(libelleTraqueImpression(t))}</span>`).join("")}</td></tr>` : "");
            const aucun = `<tr><td class="libre" colspan="${nbColonnes}"><span class="ib-precisions">Aucun animal autorisé</span></td></tr>`;
            return `${titreDuBloc(o, "Plan de chasse du jour")}
            <table class="ib-table" ${styleLigne(o)}><thead><tr><th>Gibier</th>${avecNombre ? `<th class="num" style="width:18mm">${esc(o.colonneNombre || "À tirer")}</th>` : ""}${avecSonnerie ? `<th class="num" style="width:${sonnerieLongue ? "48%" : (o.colonneSonnerie ? "20mm" : "12mm")}">${esc(o.colonneSonnerie)}</th>` : ""}${o.prelevement ? '<th style="width:22mm">Prélevé</th>' : ""}</tr></thead><tbody>
            ${groupes.map((g) => intitule(g) + (g.lignes.length ? "" : aucun) + g.lignes.map((x) => `<tr><td class="libre">${libelle(x)}</td>${avecNombre ? cellNombre(x) : ""}${avecSonnerie ? cellSonnerie(x) : ""}${o.prelevement ? '<td class="libre"></td>' : ""}</tr>`).join("")).join("")}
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
            { cle: "texte", type: "zone", libelle: "Texte personnalisé (# titre, **gras**, __souligné__, !!rouge!!)", defaut: "" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt)", zeroVide: true, defaut: 0, min: 0, max: 14, pas: 0.5 },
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
            { cle: "texte", type: "zone", libelle: "Texte personnalisé (# titre, **gras**, __souligné__, !!rouge!!)", defaut: "" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt)", zeroVide: true, defaut: 0, min: 0, max: 14, pas: 0.5 },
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
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt)", zeroVide: true, defaut: 0, min: 0, max: 14, pas: 0.5 },
            { cle: "justifie", type: "bool", libelle: "Texte justifié", defaut: true },
        ],
        rendre(ctx, o) {
            if (!ctx.battue.notes) return "";
            return `${titreDuBloc(o, "Notes")}<div class="ib-texte" style="${styleTexte(o)}">${esc(ctx.battue.notes)}</div>`;
        },
    },

    postes_chasseurs: {
        libelle: "Postes et chasseurs",
        description: "Un seul tableau : une ligne par chasseur, une colonne par traque avec son numéro de poste. Ou un tableau par traque.",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre", defaut: "Postes et chasseurs" },
            { cle: "presentation", type: "choix", libelle: "Présentation", defaut: "unique", choix: [["unique", "Un seul tableau (chasseur, puis ses postes)"], ["traque", "Un tableau par traque (poste, puis son chasseur)"]] },
            { cle: "colonnes", type: "choix", libelle: "Traques côte à côte (un tableau par traque)", defaut: "auto", choix: [["auto", "Automatique (selon le nombre de traques)"], ["1", "1 colonne"], ["2", "2 colonnes"], ["3", "3 colonnes"]] },
            { cle: "permis", type: "bool", libelle: "N° de permis", defaut: false },
            { cle: "telephone", type: "bool", libelle: "Téléphone", defaut: false },
            { cle: "emmene", type: "bool", libelle: "« Emmené par » (d'après les postes déposés par chaque véhicule)", defaut: true },
            { cle: "lignesVides", type: "nombre", libelle: "Lignes vides en plus", defaut: 1, min: 0, max: 10 },
            { cle: "tailleTraque", type: "nombre", libelle: "Nom des traques (pt)", defaut: 0, min: 0, max: 30, pas: 0.5, zeroVide: true },
            { cle: "hauteurLigne", type: "nombre", libelle: "Hauteur d'une ligne (mm)", defaut: 6, min: 4, max: 15 },
        ],
        rendre(ctx, o) {
            if (ctx.traques.length === 0) return titreDuBloc(o, "Postes et chasseurs") + aucuneTraque();
            if (o.presentation !== "traque") return titreDuBloc(o, "Postes et chasseurs") + tableauChasseurs(ctx, o);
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
                    <tr class="nom-traque"${styleBandeau(o)}><td colspan="${colonnesTable}"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}; margin-right:1.5mm; vertical-align:middle"></i>${esc(libelleTraqueImpression(t))}${parcelle && parcelle.nom !== libelleTraqueImpression(t) ? ", " + esc(parcelle.nom) : ""}</td></tr>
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
                return `<tr><td class="libre">${esc(nomChasseurImpression(c))}</td><td class="libre">${esc(c.numero_permis)}</td>${o.assurance ? `<td class="libre ${e.alerte ? "ib-expiree" : ""}">${esc(e.texte)}</td>` : ""}<td class="libre">${signatureDeLaSaison(ctx, c)}</td></tr>`;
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
        description: "Une photo de votre choix (couverture, tableau de chasse, logo de la société). Elle est réduite automatiquement pour rester légère. Sans photo, le logo prend la place libre.",
        options: [
            { cle: "image", type: "image", libelle: "Photo", defaut: "" },
            { cle: "hauteurMm", type: "nombre", libelle: "Hauteur (mm)", defaut: 60, min: 15, max: 200 },
            { cle: "ajustement", type: "choix", libelle: "Cadrage de la photo", defaut: "cover", choix: [["cover", "Remplir le cadre (rogne les bords)"], ["contain", "Photo entière (marges possibles)"]] },
            { cle: "legende", type: "texte", libelle: "Légende (facultatif)", defaut: "" },
            { cle: "logoSansPhoto", type: "bool", libelle: "Sans photo : afficher le logo en grand", defaut: true },
        ],
        rendre(ctx, o) {
            const id = ctx.identite || {};
            const grand = id.blason ? `<img src="${esc(id.blason)}" alt="${esc(id.nom || "")}">` : `<img src="../img/logo-chene-complet.svg" alt="Forêt &amp; Chasse">`;
            if (!o.image) return o.logoSansPhoto ? `<div class="ib-logo-grand">${grand}</div>` : "";
            const h = Number(o.hauteurMm) || 60;
            return `<div class="ib-photo" style="height:${h}mm"><img src="${esc(o.image)}" alt="" style="object-fit:${o.ajustement === "contain" ? "contain" : "cover"}"></div>${o.legende ? `<div class="ib-photo-legende">${esc(o.legende)}</div>` : ""}`;
        },
    },

    texte_libre: {
        libelle: "Texte libre",
        description: "Un texte de votre choix ({date}, {secteur}, {rdv_lieu}, {rdv_heure}, {responsable} sont remplacés).",
        options: [
            { cle: "titre", type: "texte", libelle: "Titre (facultatif)", defaut: "" },
            { cle: "texte", type: "zone", libelle: "Texte (**gras**, __souligné__, !!rouge!!)", defaut: "" },
            { cle: "taillePolice", type: "nombre", libelle: "Taille du texte (pt)", zeroVide: true, defaut: 0, min: 0, max: 24, pas: 0.5 },
            { cle: "justifie", type: "bool", libelle: "Texte justifié", defaut: true },
            { cle: "alignement", type: "choix", libelle: "Alignement", defaut: "gauche", choix: [["gauche", "À gauche"], ["centre", "Centré"]] },
            { cle: "cadre", type: "bool", libelle: "Encadré", defaut: false },
        ],
        rendre(ctx, o) {
            return `${titreDuBloc(o, "")}<div class="ib-texte ${o.cadre ? "cadre" : ""} ${o.alignement === "centre" ? "centre" : ""} ib-texte-riche" style="${styleTexte(o)}">${htmlTexteRiche(remplacerVariablesParLigne(o.texte, ctx))}</div>`;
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

/** Taille choisie pour le nom des traques dans les bandeaux des tableaux (vide = celle du tableau). */
function styleBandeau(o) {
    const taille = Number(o.tailleTraque);
    return taille >= 5 ? ` style="font-size:${Math.min(taille, 30)}pt"` : "";
}

/**
 * Tableau unique : une ligne par chasseur (participants et chasseurs placés), une colonne par traque avec ses postes.
 * Assez de lignes vides suivent pour inscrire à la main un chasseur à chaque poste.
 */
function tableauChasseurs(ctx, o) {
    const colonnes = ctx.traques.map((t) => ({ t, postes: postesEtMouvants(ctx, t) }));
    const ids = new Set([...ctx.participants.map((p) => p.chasseur_id), ...colonnes.flatMap((c) => c.postes.map((p) => p.chasseur_id))]);
    const chasseurs = [...ids].map((id) => chasseurDeCtx(ctx, id)).filter(Boolean)
        .sort((a, b) => nomChasseurImpression(a).localeCompare(nomChasseurImpression(b), "fr", { sensitivity: "base" }));
    const lignes = Math.max(chasseurs.length + (Number(o.lignesVides) || 0), ...colonnes.map((c) => c.postes.length));
    // au-delà de 18 lignes, elles se resserrent un peu pour que le tableau tienne dans la page
    const demande = Number(o.hauteurLigne) || 6;
    const hauteur = lignes > 18 ? Math.min(demande, Math.max(4.2, demande * 18 / lignes)) : demande;
    const casePostes = ({ t, postes }, c) => postes.filter((p) => p.chasseur_id === c.id).map((p) => {
        const v = o.emmene === false || p.mouvant ? null : vehiculePourPoste(t.vehicules, Number(p.num));
        return `<strong>${esc(p.num)}</strong>${v ? ` <small>(${esc(v.conducteur || v.nom)})</small>` : ""}`;
    }).join(", ");
    // postes sans chasseur, signalés dès que l'attribution a commencé dans la traque
    const libres = colonnes.filter((c) => c.postes.some((p) => p.chasseur_id)).map((c) => ({ t: c.t, nums: c.postes.filter((p) => !p.chasseur_id).map((p) => p.num) })).filter((c) => c.nums.length);
    return `<table class="ib-table ib-table-chasseurs" style="--ib-h-ligne:${Math.round(hauteur * 100) / 100}mm"><thead>
        <tr class="nom-traque"${styleBandeau(o)}><td>Chasseur</td>${o.permis ? "<td>Permis</td>" : ""}${o.telephone ? "<td>Téléphone</td>" : ""}
        ${colonnes.map(({ t }) => `<td class="poste"><i class="ib-pastille" style="background:${couleurTraque(t.numero)}; margin-right:1.5mm; vertical-align:middle"></i>${esc(libelleTraqueImpression(t))}</td>`).join("")}</tr></thead><tbody>
        ${chasseurs.map((c) => `<tr><td class="libre">${esc(nomChasseurImpression(c))}</td>${o.permis ? `<td class="libre">${esc(c.numero_permis)}</td>` : ""}${o.telephone ? `<td class="libre">${esc(c.telephone)}</td>` : ""}${colonnes.map((col) => `<td class="libre poste">${casePostes(col, c)}</td>`).join("")}</tr>`).join("")}
        ${lignesVidesTable(lignes - chasseurs.length, 1 + (o.permis ? 1 : 0) + (o.telephone ? 1 : 0) + colonnes.length)}
        </tbody></table>${libres.length ? `<div class="ib-postes-libres">Postes sans chasseur : ${libres.map((c) => `${esc(libelleTraqueImpression(c.t))} ${c.nums.map(esc).join(", ")}`).join(" ; ")}</div>` : ""}`;
}

/** Une liste d'animaux par traque ; les traques qui ont exactement les mêmes animaux partagent la leur (regrouper). */
function grouperTraquesParPlan(traques, lignesDe, regrouper) {
    const groupes = [];
    traques.forEach((t) => {
        const lignes = lignesDe(t);
        const cle = JSON.stringify(lignes.map((x) => [x.c.id, x.l.nombre ?? null, x.l.choix || []]));
        const existant = regrouper && groupes.find((g) => g.cle === cle);
        if (existant) existant.traques.push(t); else groupes.push({ cle, traques: [t], lignes });
    });
    return groupes;
}

function blocTexteBattue(ctx, o, champ, titreDefaut) {
    const texte = o.source === "personnalise" ? remplacerVariables(o.texte, ctx) : reglesAJour(ctx.battue[champ]);
    if (!texte) return "";
    const colonnes = Number(o.colonnes) || 1;
    const style = `${styleTexte(o)}${colonnes > 1 ? `column-count:${colonnes}; column-gap:5mm;` : ""}`;
    return `${titreDuBloc(o, titreDefaut)}<div class="ib-texte ib-texte-riche" style="${style}">${htmlTexteRiche(texte)}</div>`;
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
        ${symbolesLegendeHtml(traques.some((t) => (t.acces || []).some((a) => a.autre)))}</div>`;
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
        largeur: "pleine", taille: "auto", hauteurMm: 30, taillePt: 0,
        ...(def.defautsBloc || {}), ...(surcharges || {}).generaux,
        options: { ...options, ...((surcharges || {}).options || {}) },
    };
}

const STYLE_PAR_DEFAUT = {
    palette: "sologne", police: "serif", tailleBase: 10, marge: 8,
    cadreStyle: "double", titreStyle: "souligne", titreCasse: "maj", tableStyle: "grille", coins: "arrondis", fond: "blanc", cartes: "couleur",
    couleursPerso: { primaire: "#2f4a33", secondaire: "#6b4a2b", accent: "#b8892f" },
};

function configParDefaut(type) {
    const b = (cle, options, generaux) => nouveauBloc(cle, { options, generaux });
    if (type === "livret") {
        return {
            version: 1, type: "livret", nom: "Livret Sologne",
            style: { ...STYLE_PAR_DEFAUT, tailleBase: 9.5, marge: 8 },
            faces: {
                // couverture : titre, photo, mot d'accueil, rendez-vous
                page1: [
                    b("entete", {}),
                    b("photo", {}),
                    b("texte_libre", { titre: "", texte: "Bienvenue.\nBonne chasse à tous.", alignement: "centre", taillePolice: 12 }),
                    b("infos", {}),
                ],
                // intérieur gauche : la sécurité
                page2: [b("consignes", { titre: "Consignes de sécurité", taillePolice: 11.5, colonnes: "1" })],
                // intérieur droit : la journée
                page3: [
                    b("encart_postes", { lignes: 1, colonnes: "1", hauteurLigne: 7 }),
                    b("plan_chasse_jour", { tailleSonnerie: 11, hauteurLigne: 6, nombre: true }),
                    b("signaux", {}),
                    b("angle_tir", {}),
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

/** Second style fourni pour le livret : grille de registre, Garamond, ivoire et vert profond. */
function configRegistre(traques) {
    const b = (cle, options, generaux) => nouveauBloc(cle, { options, generaux });
    const chiffres = ["I", "II", "III"];
    // au-delà de trois traques, une seule carte : des vignettes ne se liraient plus
    const cartes = traques.length >= 2 && traques.length <= 3
        ? traques.map((t, i) => b("carte", { traques: [t.numero], titre: `${chiffres[i]}. ${t.nom || "Traque " + t.numero}`, legende: false, taillePictos: "0.8" }, { taille: "remplir" }))
        : [b("carte", { legende: true }, { taille: "remplir" })];
    return {
        version: 1, type: "livret", nom: "Livret Registre",
        style: { ...STYLE_PAR_DEFAUT, palette: "registre", police: "registre", tailleBase: 10, marge: 10, cadreStyle: "aucun",
            titreStyle: "marge", titreCasse: "normale", tableStyle: "lignes", coins: "droits", fond: "creme", cartes: "teintes" },
        faces: {
            page1: [b("entete", { style: "registre", afficherSecteur: false }), b("infos", {}), ...cartes],
            page2: [b("consignes", { titre: "", taillePolice: 11.5, colonnes: "1", justifie: false })],
            page3: [
                b("encart_postes", { titre: "Vos postes", lignes: 1, colonnes: "1", hauteurLigne: 7 }),
                b("plan_chasse_jour", { titre: "Tableau du jour", tailleSonnerie: 12, hauteurLigne: 6, nombre: true }),
                b("signaux", {}),
            ],
            page4: [
                b("angle_tir", { titre: "Angle de tir" }),
                b("texte_libre", { titre: "", texte: "Bienvenue.\nBonne chasse à tous.", alignement: "centre", taillePolice: 13 }),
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
            if (bloc.bloc === "entete" && neuf.options.titre === "Battue") Object.assign(neuf.options, { titre: "{date}", afficherDate: false, tailleTitre: 1.05 });
            if (bloc.bloc === "angle_tir" && ANCIENS_TEXTES_ANGLE_TIR.includes(neuf.options.texte)) neuf.options.texte = TEXTE_ANGLE_TIR;
            c.faces[face].push({
                ...neuf, uid: bloc.uid || neuf.uid, actif: bloc.actif !== false,
                largeur: bloc.largeur === "moitie" ? "moitie" : "pleine",
                taille: ["auto", "remplir", "fixe"].includes(bloc.taille) ? bloc.taille : neuf.taille,
                hauteurMm: Number(bloc.hauteurMm) > 0 ? Number(bloc.hauteurMm) : neuf.hauteurMm,
                taillePt: Number(bloc.taillePt) > 0 ? Number(bloc.taillePt) : 0,
            });
        });
    });
    return c;
}

// ----------------------------------------------------------------------------
// Rendu d'un document
// ----------------------------------------------------------------------------

/** Vrai si le bloc prend le réglage commun « Taille du texte » : pas s'il a déjà le sien, ni s'il ne contient pas de texte. */
function aTailleGenerale(cle) {
    return cle !== "espace" && !BLOCS[cle].options.some((opt) => opt.cle === "taillePolice");
}

function rendreBloc(bloc, ctx) {
    const def = BLOCS[bloc.bloc];
    const interieur = def.rendre(ctx, bloc.options, bloc);
    if (!interieur) return null;
    const style = bloc.taille === "fixe" ? `flex:none; height:${Number(bloc.hauteurMm) || 30}mm;` : "";
    // taille du texte propre au bloc : tout son contenu suit (tailles relatives), sauf le titre de section
    const police = aTailleGenerale(bloc.bloc) && Number(bloc.taillePt) >= 5 ? `font-size:${Math.min(Number(bloc.taillePt), 30)}pt;` : "";
    return { bloc, html: `<div data-bloc-uid="${bloc.uid}" class="ib-bloc ${bloc.taille === "remplir" ? "remplir" : ""}" style="${style}${police}">${interieur}</div>` };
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
    const classes = ["ib-racine", `cadre-${st.cadreStyle}`, `titres-${st.titreStyle}`, `casse-${st.titreCasse}`, `tableaux-${st.tableStyle}`, `coins-${st.coins}`, `fond-${st.fond}`, `cartes-${st.cartes}`].join(" ");
    return { style, classes };
}

/** Retourne le HTML des feuilles A4 du document : [{ nom, html }] (recto puis verso). */
function rendreDocument(config, ctx) {
    const surface = (face) => `<div class="ib-cadre"></div><div class="ib-face-contenu" data-face="${face}">${rendreFace(config.faces[face], ctx)}</div>`;
    if (config.type === "livret") {
        // A4 paysage plié en deux : extérieur = dos (page 4) à gauche, couverture (page 1) à droite ;
        // intérieur = page 2 à gauche, page 3 à droite. L'intérieur est tourné à l'impression selon l'imprimante (voir preparerRetournement).
        const demi = (face) => `<section class="ib-demi">${surface(face)}</section>`;
        return [
            { nom: "exterieur", html: `<div class="ib-feuille ib-paysage" data-face="exterieur">${demi("page4")}${demi("page1")}</div>` },
            { nom: "interieur", html: `<div class="ib-feuille ib-paysage" data-face="interieur">${demi("page2")}${demi("page3")}</div>` },
        ];
    }
    return ["recto", "verso"].map((face) => ({ nom: face, html: `<div class="ib-feuille" data-face="${face}"><section class="ib-page">${surface(face)}</section></div>` }));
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
            const m = L.marker([a.lat, a.lng], { icon: iconeEchelle(iconeAcces(a), k) });
            groupe.addLayer(a.autre ? nomSurCarte(m, a) : m);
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
