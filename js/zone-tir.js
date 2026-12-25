/**
 * Zone de tir d'un poste, calculée d'après le plan : autour du poste, on interdit
 *  - toute direction qui entre dans la traque (contour de la parcelle ou zone de battue dessinée),
 *  - toute direction qui vise un autre poste, un poste mouvant ou un parking,
 * chacune élargie de 30° de part et d'autre. Ce qui reste est la zone de tir.
 * Calcul volontairement prudent, et INDICATIF : il ignore maisons, routes et relief, absents du plan.
 */
const MARGE_TIR = 30;          // degrés
const TOLERANCE_CONTOUR = 30;  // m : un poste plus loin que ça à l'intérieur est au milieu de la traque

/** Repère local en mètres centré sur [lat, lng] : x vers l'est, y vers le nord. */
function repereLocal([lat0, lng0]) {
    const mLat = 111320, mLng = 111320 * Math.cos(lat0 * Math.PI / 180);
    return {
        versMetres: ([lat, lng]) => [(lng - lng0) * mLng, (lat - lat0) * mLat],
        versCarte: ([x, y]) => [lat0 + y / mLat, lng0 + x / mLng],
    };
}

function dansPolygone([x, y], poly) {
    let dedans = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) dedans = !dedans;
    }
    return dedans;
}

function pointSurSegment([x, y], [x1, y1], [x2, y2]) {
    const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
    const u = l2 ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / l2)) : 0;
    return [x1 + u * (x2 - x1), y1 + u * (y2 - y1)];
}

/**
 * poste : [lat, lng] ; contours : polygones de la traque ; dangers : lignes de points (un poste = un seul point).
 * Retourne { secteurs: [{ debut, fin }] } en degrés depuis le nord, sens horaire, ou { raison } :
 * "contour" (traque sans contour), "interieur" (poste au milieu de la traque), "aucune" (aucune direction sûre).
 */
function calculerZoneTir(poste, contours, dangers) {
    const repere = repereLocal(poste);
    const polys = (contours || []).filter((c) => Array.isArray(c) && c.length >= 3).map((c) => c.map(repere.versMetres));
    if (!polys.length) return { secteurs: [], raison: "contour" };

    // un poste est posé sur la limite à quelques mètres près : on raisonne depuis le point du contour le plus proche
    let origine = [0, 0], ecart = Infinity;
    polys.forEach((p) => p.forEach((a, i) => {
        const q = pointSurSegment([0, 0], a, p[(i + 1) % p.length]), d = Math.hypot(...q);
        if (d < ecart) { ecart = d; origine = q; }
    }));
    if (ecart > TOLERANCE_CONTOUR) {
        if (polys.some((p) => dansPolygone([0, 0], p))) return { secteurs: [], raison: "interieur" };
        origine = [0, 0];
    }

    const portee = 50 + Math.max(...polys.flat().map(([x, y]) => Math.hypot(x, y)));
    const vise = new Array(360).fill(false);
    for (let a = 0; a < 360; a++) {
        const sin = Math.sin(a * Math.PI / 180), cos = Math.cos(a * Math.PI / 180);
        for (let d = 5; d <= portee && !vise[a]; d += 5) {
            const p = [origine[0] + sin * d, origine[1] + cos * d];
            vise[a] = polys.some((poly) => dansPolygone(p, poly));
        }
    }
    const viser = ([x, y]) => {
        if (Math.hypot(x, y) < 3) return;   // même endroit que le poste
        const a = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;
        vise[Math.floor(a) % 360] = true; vise[Math.ceil(a) % 360] = true;
    };
    (dangers || []).forEach((ligne) => {
        const pts = ligne.map(repere.versMetres);
        pts.forEach((p, i) => {
            viser(p);
            if (i === 0) return;
            const [x1, y1] = pts[i - 1], n = Math.ceil(Math.hypot(p[0] - x1, p[1] - y1) / 2);
            for (let k = 1; k < n; k++) viser([x1 + (p[0] - x1) * k / n, y1 + (p[1] - y1) * k / n]);
        });
    });

    const interdit = vise.map((_, a) => {
        for (let k = -MARGE_TIR; k <= MARGE_TIR; k++) if (vise[(a + k + 360) % 360]) return true;
        return false;
    });
    const secteurs = [];
    const depart = interdit.indexOf(true);
    if (depart < 0) return { secteurs: [], raison: "contour" };   // rien d'interdit : plan inexploitable, on n'affirme rien
    for (let k = 1; k <= 360; k++) {
        const a = depart + k;
        if (interdit[a % 360]) continue;
        const s = secteurs[secteurs.length - 1];
        if (s && s.fin === a - 1) s.fin = a; else secteurs.push({ debut: a, fin: a });
    }
    const utiles = secteurs.filter((s) => s.fin - s.debut >= 5);
    return utiles.length ? { secteurs: utiles } : { secteurs: [], raison: "aucune" };
}

/** Dessine le disque interdit (rouge) et, par-dessus, les secteurs de tir (vert). Retourne la couche. */
function dessinerZoneTir(carte, poste, zone, rayon) {
    const r = rayon || 130, repere = repereLocal(poste);
    const secteur = (debut, fin) => {
        const pts = [];
        for (let a = debut; a <= fin; a += 2) pts.push(a);
        pts.push(fin);
        return pts.map((a) => repere.versCarte([Math.sin(a * Math.PI / 180) * r, Math.cos(a * Math.PI / 180) * r]));
    };
    const couche = L.layerGroup().addTo(carte);
    const s = zone.secteurs;
    s.forEach((x, i) => {
        const suivant = s[(i + 1) % s.length];
        const fin = suivant.debut + (suivant.debut < x.fin ? 360 : 0);
        L.polygon([poste, ...secteur(x.fin, s.length === 1 ? x.debut + 360 : fin)], { stroke: false, fillColor: "#b3261e", fillOpacity: 0.28, smoothFactor: 0, interactive: false, className: "zone-interdite" }).addTo(couche);
        L.polygon([poste, ...secteur(x.debut, x.fin)], { color: "#2f6b3a", weight: 3, fillColor: "#4caf50", fillOpacity: 0.4, smoothFactor: 0, interactive: false, className: "zone-tir" }).addTo(couche);
    });
    return couche;
}
