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
    const blocs = reunirParcelles(choisies.map((c) => c.geometrie));
    if (blocs.length > 1) {
        return resumerChoixCadastre(`Ces parcelles forment ${blocs.length} blocs séparés. Choisissez des parcelles qui se touchent, et créez une parcelle par bloc.`);
    }
    const { contour } = contourDepuisGeometrie({ type: "Polygon", coordinates: blocs[0] });
    const limites = limitesContour(contour);
    const surface = choisies.reduce((total, c) => total + (c.proprietes.contenance || 0), 0) / 10000;
    const communes = [...new Set(choisies.map((c) => c.proprietes.nom_com))];
    const references = choisies.map((c) => `${c.proprietes.nom_com} ${c.proprietes.section} ${c.proprietes.numero}`).join(", ");
    const nom = choisies.length === 1 ? referenceCourte(choisies[0]) : "";
    const trou = blocs[0].length > 1;

    activerChoixCadastre(false);
    ouvrirCreationParcelle(contour, { lat: (limites.nord + limites.sud) / 2, lng: (limites.est + limites.ouest) / 2 });
    battueApresParcelle = avecBattue;
    document.getElementById("champ-nom-parcelle").value = nom;
    document.getElementById("champ-reference-parcelle").value = references;
    document.getElementById("champ-commune-parcelle").value = communes.join(", ");
    document.getElementById("champ-surface-parcelle").value = surface ? surface.toFixed(2) : "";
    coucheDessinEnCours.clearLayers();
    L.polygon(contour, { color: "#5a7d4a", weight: 3, dashArray: "6" }).addTo(coucheDessinEnCours);
    if (trou) {
        document.getElementById("message-modale-parcelle").innerHTML =
            '<div class="message-alerte">Le bloc entoure une parcelle non choisie : elle sera incluse dans le contour.</div>';
    }
}

// Les boutons de la page (actions.js ne transmet pas vrai ou faux).
function creerParcelleDuChoix() { creerDepuisChoixCadastre(false); }
function preparerBattueDuChoix() { creerDepuisChoixCadastre(true); }
function annulerChoixCadastre() { activerChoixCadastre(false); }
