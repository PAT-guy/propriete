/**
 * Choix de parcelles cadastrales sur la carte, pour en faire une parcelle du domaine ou préparer une battue.
 * Les contours viennent du Parcellaire Express de l'IGN (service public data.geopf.fr).
 */

const URL_WFS_CADASTRE = "https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature"
    + "&TYPENAMES=CADASTRALPARCELS.PARCELLAIRE_EXPRESS:parcelle&OUTPUTFORMAT=application/json&SRSNAME=CRS:84&COUNT=50";

let choixCadastreActif = false;
const choixCadastre = new Map();   // identifiant cadastral -> { proprietes, geometrie, couche }
let coucheChoixCadastre = null;
let battueApresParcelle = false;

/** Le point [lng, lat] est-il dans l'anneau ? */
function pointDansAnneau([x, y], anneau) {
    let dedans = false;
    for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
        const [xi, yi] = anneau[i], [xj, yj] = anneau[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) dedans = !dedans;
    }
    return dedans;
}

const polygonesDe = (geometrie) => geometrie.type === "MultiPolygon" ? geometrie.coordinates : [geometrie.coordinates];

function geometrieContient(geometrie, point) {
    return polygonesDe(geometrie).some(([exterieur, ...trous]) =>
        pointDansAnneau(point, exterieur) && !trous.some((t) => pointDansAnneau(point, t)));
}

/** Réunit les parcelles choisies. Renvoie un bloc par ensemble de parcelles qui se touchent. */
function reunirParcelles(geometries) {
    return polygonClipping.union(...geometries.map(polygonesDe));
}

// ----------------------------------------------------------------------------
// Relier des blocs séparés par un chemin, une allée ou une petite route
// ----------------------------------------------------------------------------

const ECART_MAX_CHEMIN_M = 30;
const PAS_M = 8;

/** Réunion des parcelles choisies, les blocs voisins étant reliés par-dessus les chemins. */
function reunirEtRelier(geometries) {
    const separes = reunirParcelles(geometries);
    if (separes.length === 1) return { blocs: separes, relies: 0 };

    // calcul en mètres, à plat, autour de la première parcelle
    const [lng0, lat0] = separes[0][0][0];
    const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540;
    const enMetres = separes.map((polygone) => polygone.map((anneau) => anneau.map(([x, y]) => [auCm((x - lng0) * kx), auCm((y - lat0) * ky)])));

    const morceaux = enMetres.map((polygone) => decouperContour(polygone[0]));
    const ponts = [];
    for (let i = 0; i < morceaux.length; i++) {
        for (let j = 0; j < morceaux.length; j++) {
            if (i !== j) ponts.push(...pontsEntre(morceaux[i], morceaux[j]));
        }
    }
    if (!ponts.length) return { blocs: separes, relies: 0 };
    const reunis = ajouterPonts(enMetres, ponts);
    const blocs = reunis.map((polygone) => polygone.map((anneau) =>
        sansPointsAlignes(anneau).map(([x, y]) => [lng0 + x / kx, lat0 + y / ky])));
    return { blocs, relies: separes.length - blocs.length };
}

const auCm = (v) => Math.round(v * 100) / 100;

/** Réunit par paquets ; un paquet que la bibliothèque refuse (côtés presque confondus) est repris pont par pont. */
function ajouterPonts(blocs, ponts) {
    let total = polygonClipping.union(...blocs);
    const ajouter = (lot) => {
        try {
            total = polygonClipping.union(total, ...lot);
        } catch (erreur) {
            if (lot.length === 1) return;   // ses voisins couvrent le même passage
            ajouter(lot.slice(0, lot.length >> 1));
            ajouter(lot.slice(lot.length >> 1));
        }
    };
    for (let i = 0; i < ponts.length; i += 25) ajouter(ponts.slice(i, i + 25));
    return total;
}

/** Coupe chaque côté en segments courts : deux côtés ne se font souvent face que sur une partie. */
function decouperContour(anneau) {
    const segments = [];
    for (let i = 0; i < anneau.length - 1; i++) {
        const [a, b] = [anneau[i], anneau[i + 1]];
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PAS_M));
        const point = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
        for (let k = 0; k < n; k++) segments.push([point(k), point(k + 1)]);
    }
    return segments;
}

function plusProche([x, y], segments) {
    let meilleur = null, distance = ECART_MAX_CHEMIN_M;
    for (const [a, b] of segments) {
        if (Math.min(a[0], b[0]) - x > distance || x - Math.max(a[0], b[0]) > distance
            || Math.min(a[1], b[1]) - y > distance || y - Math.max(a[1], b[1]) > distance) continue;
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        const d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
        if (d <= distance) { distance = d; meilleur = [a[0] + t * dx, a[1] + t * dy]; }
    }
    return meilleur;
}

/** Un petit quadrilatère par segment qui fait face à l'autre bloc, débordant d'un demi-mètre de chaque côté. */
function pontsEntre(source, cible) {
    const ponts = [];
    for (const [a, b] of source) {
        const pa = plusProche(a, cible), pb = plusProche(b, cible);
        if (!pa || !pb) continue;
        const points = [];
        for (const [s, c] of [[a, pa], [b, pb]]) {
            const d = Math.hypot(c[0] - s[0], c[1] - s[1]) || 1;
            const u = [(c[0] - s[0]) / d, (c[1] - s[1]) / d];
            points.push([s[0] - u[0] * 0.5, s[1] - u[1] * 0.5], [c[0] + u[0] * 0.5, c[1] + u[1] * 0.5]);
        }
        const enveloppe = enveloppeConvexe(points.map(([x, y]) => [auCm(x), auCm(y)]));
        if (enveloppe.length > 3) ponts.push([enveloppe]);
    }
    return ponts;
}

const sens = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function enveloppeConvexe(points) {
    const tries = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const moitie = (liste) => {
        const h = [];
        for (const p of liste) {
            while (h.length > 1 && sens(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop();
            h.push(p);
        }
        return h.slice(0, -1);
    };
    const tour = [...moitie(tries), ...moitie([...tries].reverse())];
    return [...tour, tour[0]];
}

/** Retire les points qui n'apportent rien (moins de 20 cm d'écart à la ligne droite). */
function sansPointsAlignes(anneau) {
    const points = anneau.slice(0, -1);
    for (let i = 0; i < points.length && points.length > 3;) {
        const a = points[(i + points.length - 1) % points.length], b = points[(i + 1) % points.length];
        const base = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const ecart = base ? Math.abs(sens(a, b, points[i])) / base : Math.hypot(points[i][0] - a[0], points[i][1] - a[1]);
        if (ecart < 0.2) points.splice(i, 1); else i++;
    }
    return [...points, points[0]];
}

function basculerChoixCadastre() {
    activerChoixCadastre(!choixCadastreActif);
}

function activerChoixCadastre(actif) {
    choixCadastreActif = actif;
    document.getElementById("barre-choix-cadastre").style.display = actif ? "flex" : "none";
    document.getElementById("bouton-choisir-cadastre").classList.toggle("actif", actif);
    // les parcelles déjà enregistrées ne doivent pas intercepter les clics pendant le choix
    carteParcelles.getContainer().classList.toggle("choix-cadastre", actif);
    if (actif) {
        carteParcelles.closePopup();
        montrerCadastre(carteParcelles, true);
        if (!coucheChoixCadastre) coucheChoixCadastre = L.featureGroup().addTo(carteParcelles);
        if (carteParcelles.getZoom() < 15) carteParcelles.setZoom(15);
    } else {
        choixCadastre.clear();
        if (coucheChoixCadastre) coucheChoixCadastre.clearLayers();
    }
    resumerChoixCadastre(actif ? "Touchez une parcelle cadastrale pour la choisir, puis une autre." : "");
}

function resumerChoixCadastre(message) {
    const choisies = [...choixCadastre.values()];
    const surface = choisies.reduce((total, c) => total + (c.proprietes.contenance || 0), 0) / 10000;
    document.getElementById("resume-choix-cadastre").textContent = message
        || (choisies.length ? `${choisies.length} parcelle(s) : ${choisies.map(referenceCourte).join(", ")}, soit ${hectares(Math.round(surface * 100) / 100)}` : "Aucune parcelle choisie.");
    document.querySelectorAll("[data-besoin-choix]").forEach((b) => { b.disabled = choisies.length === 0; });
}

const referenceCourte = (c) => `${c.proprietes.section} ${parseInt(c.proprietes.numero, 10)}`;

async function toucherCadastre(evenement) {
    if (!choixCadastreActif) return;
    const { lat, lng } = evenement.latlng;
    // une parcelle déjà choisie se retire sans interroger le réseau
    for (const [id, c] of choixCadastre) {
        if (geometrieContient(c.geometrie, [lng, lat])) {
            coucheChoixCadastre.removeLayer(c.couche);
            choixCadastre.delete(id);
            return resumerChoixCadastre();
        }
    }
    resumerChoixCadastre("Recherche de la parcelle...");
    const d = 0.000005;
    try {
        const reponse = await fetch(`${URL_WFS_CADASTRE}&BBOX=${lng - d},${lat - d},${lng + d},${lat + d},CRS:84`);
        if (!reponse.ok) throw new Error(reponse.status);
        const trouvee = (await reponse.json()).features.find((f) => geometrieContient(f.geometry, [lng, lat]));
        if (!choixCadastreActif) return;
        if (!trouvee) return resumerChoixCadastre("Pas de parcelle cadastrale à cet endroit (route, rivière ou domaine public).");
        const id = trouvee.properties.idu || trouvee.id;
        if (!choixCadastre.has(id)) {
            const couche = L.geoJSON(trouvee.geometry, { interactive: false, style: { color: "#d9480f", weight: 3, fillOpacity: 0.3 } });
            coucheChoixCadastre.addLayer(couche);
            choixCadastre.set(id, { proprietes: trouvee.properties, geometrie: trouvee.geometry, couche });
        }
        resumerChoixCadastre();
    } catch (erreur) {
        resumerChoixCadastre("Cadastre injoignable : vérifiez votre connexion internet.");
    }
}

/** Ouvre la fiche d'une nouvelle parcelle à partir du choix ; avecBattue prépare la battue ensuite. */
function creerDepuisChoixCadastre(avecBattue) {
    const choisies = [...choixCadastre.values()];
    if (!choisies.length) return;
    const { blocs, relies } = reunirEtRelier(choisies.map((c) => c.geometrie));
    if (blocs.length > 1) {
        return resumerChoixCadastre(`Ces parcelles forment ${blocs.length} blocs distants de plus de ${ECART_MAX_CHEMIN_M} m. Créez une parcelle par bloc.`);
    }
    const { contour } = contourDepuisGeometrie({ type: "Polygon", coordinates: blocs[0] });
    const limites = limitesContour(contour);
    const surface = choisies.reduce((total, c) => total + (c.proprietes.contenance || 0), 0) / 10000;
    const communes = [...new Set(choisies.map((c) => c.proprietes.nom_com))];
    const references = choisies.map((c) => `${c.proprietes.nom_com} ${c.proprietes.section} ${c.proprietes.numero}`).join(", ");
    const nom = choisies.length === 1 ? referenceCourte(choisies[0]) : "";
    const trou = blocs[0].slice(1).some((anneau) => surfaceContour(anneau.map(([x, y]) => [y, x])) > 0.2);

    activerChoixCadastre(false);
    ouvrirCreationParcelle(contour, { lat: (limites.nord + limites.sud) / 2, lng: (limites.est + limites.ouest) / 2 });
    battueApresParcelle = avecBattue;
    document.getElementById("champ-nom-parcelle").value = nom;
    document.getElementById("champ-reference-parcelle").value = references;
    document.getElementById("champ-commune-parcelle").value = communes.join(", ");
    document.getElementById("champ-surface-parcelle").value = surface ? surface.toFixed(2) : "";
    coucheDessinEnCours.clearLayers();
    L.polygon(contour, { color: "#5a7d4a", weight: 3, dashArray: "6" }).addTo(coucheDessinEnCours);
    const remarques = [];
    if (relies) remarques.push("Les parcelles séparées par un chemin sont réunies dans un même contour. La surface ne compte que le cadastre choisi.");
    if (trou) remarques.push("Le contour entoure des terrains non choisis : ils y sont inclus. Vérifiez le tracé sur la carte.");
    if (remarques.length) {
        document.getElementById("message-modale-parcelle").innerHTML =
            remarques.map((r) => `<div class="message-alerte">${r}</div>`).join("");
    }
}

// Les boutons de la page (actions.js ne transmet pas vrai ou faux).
function creerParcelleDuChoix() { creerDepuisChoixCadastre(false); }
function preparerBattueDuChoix() { creerDepuisChoixCadastre(true); }
function annulerChoixCadastre() { activerChoixCadastre(false); }
