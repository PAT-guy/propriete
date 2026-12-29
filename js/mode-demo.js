/**
 * Mode démonstration : simule l'API Supabase utilisée par l'application,
 * avec des données conservées uniquement dans ce navigateur (localStorage).
 *
 * S'active automatiquement tant que js/config.js contient encore les
 * valeurs par défaut (projet Supabase non configuré). Permet de prendre
 * en main l'application avant de créer un vrai projet Supabase.
 *
 * Ce fichier couvre uniquement les opérations utilisées par l'application :
 * from().select/insert/update/delete, avec eq/in/gte/lte/order/limit/single,
 * ainsi qu'un auth minimal (un seul compte de démonstration) et un storage
 * minimal (fichiers encodés en base64 dans localStorage).
 */

/**
 * Démonstration de vente : « ?demo=1 » dans l'adresse ouvre, dans cet onglet seulement, un domaine fictif
 * complet, sans toucher au vrai site. « ?demo=0 » en sort. Tout ce qui est gardé sur l'appareil
 * (clés « foret_… ») est rangé à part, pour ne rien mélanger avec les vraies données.
 */
const DEMO_VITRINE = (() => {
    try {
        const choix = new URLSearchParams(window.location.search).get("demo");
        if (choix === "0") sessionStorage.removeItem("foret_vitrine");
        else if (choix !== null) sessionStorage.setItem("foret_vitrine", "1");
        return sessionStorage.getItem("foret_vitrine") === "1";
    } catch (e) { return false; }
})();

if (DEMO_VITRINE) {
    ["getItem", "setItem", "removeItem"].forEach((nom) => {
        const origine = Storage.prototype[nom];
        Storage.prototype[nom] = function (cle, ...reste) {
            const aPart = this === window.localStorage && String(cle).startsWith("foret_");
            return origine.call(this, aPart ? `vitrine:${cle}` : cle, ...reste);
        };
    });
}

const CLE_STOCKAGE_DEMO = "foret_demo_donnees_v1";
const CLE_SESSION_DEMO = "foret_demo_session_v1";
const COMPTE_DEMO = { email: "demo@foret.local", motDePasse: "demo" };

function genererIdentifiant() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === "x" ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

function chargerDonneesDemo() {
    const brut = localStorage.getItem(CLE_STOCKAGE_DEMO);
    if (brut) {
        const gardees = JSON.parse(brut);
        // la démonstration de vente se renouvelle quand sa prochaine battue est passée
        if (!DEMO_VITRINE || (gardees.vitrine_version === VERSION_VITRINE && gardees.vitrine_jusquau >= new Date().toISOString().slice(0, 10))) return gardees;
    }
    if (DEMO_VITRINE) {
        const vitrine = donneesVitrine();
        sauvegarderDonneesDemo(vitrine);
        return vitrine;
    }

    const especesDepart = ["Chevreuil", "Sanglier", "Cerf", "Daim", "Renard", "Lièvre", "Faisan"]
        .map((nom) => ({ id: genererIdentifiant(), nom }));

    const donnees = {
        proprietaires: [], parcelles: [], essences_parcelle: [],
        chasseurs: [], especes_gibier: especesDepart, plans_chasse: [],
        battues: [], participants_battue: [], prelevements: [],
        prestataires: [], chantiers: [],
        cotisations: [], factures: [], baux_chasse: [], documents: [],
        equipements: [], equipement_photos: [], animaux: [], consignes_signees: [], echeances: [], operations: [], documents_contenu: [],
    };
    sauvegarderDonneesDemo(donnees);
    return donnees;
}

function sauvegarderDonneesDemo(donnees) {
    localStorage.setItem(CLE_STOCKAGE_DEMO, JSON.stringify(donnees));
}

// Les mêmes colonnes uniques que dans schema.sql (especes_gibier.nom, categories_chasse.nom) : le mode
// démonstration doit refuser les mêmes doublons que la vraie base, sinon un bug de ce genre ne se verrait
// qu'une fois en ligne, jamais dans les tests.
const COLONNES_UNIQUES_DEMO = { especes_gibier: ["nom"], categories_chasse: ["nom"] };

function erreurDoublonDemo(table, colonne) {
    return { message: `duplicate key value violates unique constraint "${table}_${colonne}_unique"`, code: "23505" };
}

class RequeteTableDemo {
    constructor(nomTable) {
        this.nomTable = nomTable;
        this.filtres = [];
        this.triColonne = null;
        this.triDescendant = false;
        this.limiteLignes = null;
        this.veutUnSeul = false;
        this.plage = null;
        this.operation = "select";
        this.payload = null;
    }

    select() { return this; }

    eq(colonne, valeur) { this.filtres.push((l) => l[colonne] === valeur); return this; }
    neq(colonne, valeur) { this.filtres.push((l) => l[colonne] !== valeur); return this; }
    in(colonne, valeurs) { this.filtres.push((l) => valeurs.includes(l[colonne])); return this; }
    gte(colonne, valeur) { this.filtres.push((l) => l[colonne] >= valeur); return this; }
    lte(colonne, valeur) { this.filtres.push((l) => l[colonne] <= valeur); return this; }
    order(colonne, options) {
        this.triColonne = colonne;
        this.triDescendant = options && options.ascending === false;
        return this;
    }
    limit(n) { this.limiteLignes = n; return this; }
    range(de, a) { this.plage = [de, a]; return this; }
    single() { this.veutUnSeul = true; return this; }
    maybeSingle() { this.veutUnSeul = true; return this; }

    insert(objetOuTableau) { this.operation = "insert"; this.payload = objetOuTableau; return this; }
    update(objet) { this.operation = "update"; this.payload = objet; return this; }
    delete() { this.operation = "delete"; return this; }

    _executer() {
        const donnees = chargerDonneesDemo();
        if (!donnees[this.nomTable]) donnees[this.nomTable] = [];
        let lignes = donnees[this.nomTable];

        // Comme la vraie base (RLS : tout réservé au compte connecté) : sans session, une écriture
        // est refusée explicitement ; une lecture ne renvoie simplement rien (RLS filtre en silence,
        // sans distinguer « aucune ligne » de « pas le droit de les voir »).
        const connecte = !!localStorage.getItem(CLE_SESSION_DEMO);
        if (!connecte && this.operation !== "select") {
            return { data: null, error: { message: `new row violates row-level security policy for table "${this.nomTable}"`, code: "42501" } };
        }
        if (!connecte) return { data: this.veutUnSeul ? null : [], error: null };

        if (this.operation === "insert") {
            const nouveaux = (Array.isArray(this.payload) ? this.payload : [this.payload]).map((o) => ({
                id: genererIdentifiant(),
                created_at: new Date().toISOString(),
                ...(this.nomTable === "battues" ? { jeton_lecture: genererIdentifiant() } : {}),
                ...o,
            }));
            // Un seul insert échoue entièrement s'il crée un doublon (même avec plusieurs lignes à la fois),
            // comme le ferait la vraie base.
            for (const colonne of COLONNES_UNIQUES_DEMO[this.nomTable] || []) {
                const valeursPrises = new Set(lignes.map((l) => l[colonne]));
                for (const ligne of nouveaux) {
                    if (valeursPrises.has(ligne[colonne])) return { data: null, error: erreurDoublonDemo(this.nomTable, colonne) };
                    valeursPrises.add(ligne[colonne]);
                }
            }
            donnees[this.nomTable] = lignes.concat(nouveaux);
            sauvegarderDonneesDemo(donnees);
            const resultat = this.veutUnSeul ? nouveaux[0] : nouveaux;
            return { data: resultat, error: null };
        }

        // Applique les filtres pour select / update / delete
        const correspondent = lignes.filter((l) => this.filtres.every((f) => f(l)));

        if (this.operation === "update") {
            const idsAMettreAJour = new Set(correspondent.map((l) => l.id));
            for (const colonne of COLONNES_UNIQUES_DEMO[this.nomTable] || []) {
                if (!(colonne in this.payload)) continue;
                const conflit = lignes.some((l) => !idsAMettreAJour.has(l.id) && l[colonne] === this.payload[colonne]);
                if (conflit) return { data: null, error: erreurDoublonDemo(this.nomTable, colonne) };
            }
            donnees[this.nomTable] = lignes.map((l) =>
                idsAMettreAJour.has(l.id) ? { ...l, ...this.payload } : l
            );
            sauvegarderDonneesDemo(donnees);
            return { data: correspondent.map((l) => ({ ...l, ...this.payload })), error: null };
        }

        if (this.operation === "delete") {
            const idsASupprimer = new Set(correspondent.map((l) => l.id));
            donnees[this.nomTable] = lignes.filter((l) => !idsASupprimer.has(l.id));
            sauvegarderDonneesDemo(donnees);
            return { data: correspondent, error: null };
        }

        // select
        let resultat = [...correspondent];
        if (this.triColonne) {
            resultat.sort((a, b) => {
                const va = a[this.triColonne], vb = b[this.triColonne];
                if (va === vb) return 0;
                const sens = va > vb ? 1 : -1;
                return this.triDescendant ? -sens : sens;
            });
        }
        if (this.plage) resultat = resultat.slice(this.plage[0], this.plage[1] + 1);
        if (this.limiteLignes !== null) resultat = resultat.slice(0, this.limiteLignes);

        if (this.veutUnSeul) return { data: resultat[0] || null, error: null };
        return { data: resultat, error: null };
    }

    then(onResolve, onReject) {
        try {
            const resultat = this._executer();
            return Promise.resolve(resultat).then(onResolve, onReject);
        } catch (erreur) {
            return Promise.resolve({ data: null, error: { message: String(erreur) } }).then(onResolve, onReject);
        }
    }
}

class StorageDemo {
    from() { return this; }
    async upload(chemin, fichier) {
        const lecture = await new Promise((resolve) => {
            const lecteur = new FileReader();
            lecteur.onload = () => resolve(lecteur.result);
            lecteur.readAsDataURL(fichier);
        });
        const cle = "foret_demo_fichier_" + chemin;
        localStorage.setItem(cle, lecture);
        return { data: { path: chemin }, error: null };
    }
    getPublicUrl(chemin) {
        const cle = "foret_demo_fichier_" + chemin;
        return { data: { publicUrl: localStorage.getItem(cle) || "" } };
    }
    remove() { return { data: null, error: null }; }
}

class ClientSupabaseDemo {
    constructor() {
        this.auth = {
            getSession: async () => {
                const brut = localStorage.getItem(CLE_SESSION_DEMO);
                return { data: { session: brut ? JSON.parse(brut) : null } };
            },
            signInWithPassword: async ({ email, password }) => {
                if (email === COMPTE_DEMO.email && password === COMPTE_DEMO.motDePasse) {
                    const session = { user: { email } };
                    localStorage.setItem(CLE_SESSION_DEMO, JSON.stringify(session));
                    return { data: { session }, error: null };
                }
                return {
                    data: { session: null },
                    error: { message: `En mode démonstration, utilisez ${COMPTE_DEMO.email} / ${COMPTE_DEMO.motDePasse}` },
                };
            },
            signOut: async () => {
                localStorage.removeItem(CLE_SESSION_DEMO);
                return { error: null };
            },
            onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        };
        this.storage = new StorageDemo();
    }

    from(nomTable) {
        return new RequeteTableDemo(nomTable);
    }

    rpc(nom, args = {}) {
        const executer = () => {
            const donnees = chargerDonneesDemo();
            const nomCourt = (c) => (c ? (c.prenom ? `${c.prenom} ${c.nom}` : c.nom) : null);
            const battue = (donnees.battues || []).find((b) => b.jeton_lecture === args.p_jeton);
            if (nom === "battue_par_jeton") {
                if (!battue) return { data: [], error: null };
                const responsable = battue.responsable_id ? (donnees.chasseurs || []).find((c) => c.id === battue.responsable_id) : null;
                return { data: [{
                    id: battue.id, date_battue: battue.date_battue, secteur: battue.secteur,
                    lieu_rdv: battue.lieu_rdv, heure_rdv: battue.heure_rdv,
                    regles_securite: battue.regles_securite, instructions: battue.instructions, plan_jour: battue.plan_jour,
                    responsable_nom: nomCourt(responsable),
                }], error: null };
            }
            if (nom === "traques_par_jeton") {
                if (!battue) return { data: [], error: null };
                const traques = (donnees.traques || []).filter((t) => t.battue_id === battue.id).sort((a, b) => (a.numero || 0) - (b.numero || 0));
                return { data: traques.map((t) => ({
                    id: t.id, numero: t.numero, nom: t.nom, mouvement: t.mouvement, ligne_rabatteurs: t.ligne_rabatteurs,
                    parkings: t.parkings, acces: t.acces, notes: t.notes, elements: t.elements,
                    conducteur: t.conducteur, chef_de_ligne: t.chef_de_ligne, vehicules: t.vehicules, plan_jour: t.plan_jour,
                })), error: null };
            }
            if (nom === "postes_par_jeton") {
                if (!battue) return { data: [], error: null };
                const idsTraques = new Set((donnees.traques || []).filter((t) => t.battue_id === battue.id).map((t) => t.id));
                const postes = (donnees.postes_traque || []).filter((p) => idsTraques.has(p.traque_id));
                return { data: postes.map((p) => ({
                    id: p.id, traque_id: p.traque_id, nom: p.nom, lat: p.lat, lng: p.lng,
                    chasseur_nom: nomCourt(p.chasseur_id ? (donnees.chasseurs || []).find((c) => c.id === p.chasseur_id) : null),
                })), error: null };
            }
            if (nom === "contours_par_jeton") {
                if (!battue) return { data: [], error: null };
                const traques = (donnees.traques || []).filter((t) => t.battue_id === battue.id);
                return { data: traques.map((t) => {
                    const id = t.parcelle_id || (traques.length === 1 ? battue.parcelle_id : null);
                    const parcelle = (donnees.parcelles || []).find((p) => p.id === id);
                    return { traque_id: t.id, contour: parcelle && parcelle.contour };
                }).filter((x) => x.contour), error: null };
            }
            if (nom === "identite_par_jeton") {
                const m = (donnees.modeles_impression || []).filter((x) => x.type === "identite").pop();
                return { data: battue && m ? [{ config: m.config }] : [], error: null };
            }
            if (nom === "categories_par_jeton") {
                if (!battue) return { data: [], error: null };
                return { data: [...(donnees.categories_chasse || [])].sort((a, b) => (a.ordre || 0) - (b.ordre || 0)), error: null };
            }
            return { data: null, error: { message: `rpc inconnue en mode démonstration : ${nom}` } };
        };
        return { then: (resolve, reject) => Promise.resolve().then(executer).then(resolve, reject) };
    }
}

function modeDemonstrationActif() {
    return DEMO_VITRINE || CONFIG_SUPABASE_URL.includes("VOTRE-PROJET") || CONFIG_SUPABASE_ANON_KEY.includes("VOTRE_CLE");
}

// ----------------------------------------------------------------------------
// Démonstration de vente : domaine, chasseurs et téléphones sont inventés
// (les numéros 06 39 98 … sont réservés à la fiction).
// ----------------------------------------------------------------------------

const JETON_VITRINE = "de300000-0000-4000-8000-000000000001";
const VERSION_VITRINE = 5;   // à augmenter quand les données changent : les visiteurs reçoivent les nouvelles

// Blason inventé du domaine fictif : écu, feuille de chêne et trois étangs.
const BLASON_VITRINE = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="400" height="460" viewBox="0 0 200 230">'
    + '<path d="M10 10H190V118C190 172 150 206 100 222C50 206 10 172 10 118Z" fill="#23402c" stroke="#b8892f" stroke-width="7"/>'
    + '<path d="M22 22H178V118C178 164 144 194 100 209C56 194 22 164 22 118Z" fill="none" stroke="#b8892f" stroke-width="1.5"/>'
    + '<path d="M100 34c8 8 4 14 10 17s16-2 17 6-11 10-9 15 17 2 15 11-15 6-16 12 11 9 5 15-16-1-19 4l-1 10h-4l-1-10c-3-5-13 2-19-4s6-9 5-15-14-3-16-12 13-6 15-11-10-7-9-15 11-3 17-6 2-9 10-17Z" fill="#e8d7a8"/>'
    + '<g fill="none" stroke="#8fb4c4" stroke-width="6" stroke-linecap="round"><path d="M50 143q12-9 25 0t25 0 25 0 25 0"/><path d="M58 160q11-9 21 0t21 0 21 0 21 0"/><path d="M72 177q9-9 19 0t18 0 19 0"/></g></svg>');

function donneesVitrine() {
    const jour = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    let prochain = 10;
    while (new Date(jour(prochain)).getDay() !== 6) prochain++;   // un samedi
    const saison = (() => { const d = new Date(jour(prochain)); const a = d.getFullYear(); return d.getMonth() >= 6 ? `${a}-${a + 1}` : `${a - 1}-${a}`; })();
    const cree = new Date().toISOString();
    const avec = (id, o) => ({ id, created_at: cree, ...o });

    const chasseurs = [["Delorme", "Antoine"], ["Vasseur", "Claire"], ["Morel", "Julien"], ["Lancelot", "Hubert"],
        ["Perrin", "Sophie"], ["Garnier", "Marc"], ["Roussel", "Élise"], ["Chevalier", "Paul"], ["Marchand", "Louis"],
        ["Fontaine", "Camille"], ["Aubert", "Nicolas"], ["Besson", "Henri"], ["Carpentier", "Jeanne"], ["Dumas", "Olivier"]]
        .map(([nom, prenom], i) => avec(`vit-ch${i + 1}`, { nom, prenom, actif: true, telephone: `06 39 98 ${String(10 + i)} ${String(40 + i)}`,
            numero_permis: `DEMO-${1001 + i}`, assurance_assureur: "Assureur (exemple)", assurance_numero_contrat: `EX-${500 + i}`,
            assurance_validite: jour(i === 12 ? -20 : 200), permis_validation_saison: i === 12 ? null : saison }));

    const categories = [["Chevreuil", "2", ["Chevreuil", "Chevrette", "Chevrillard"]], ["Cerf -8", "6"], ["Cerf +8", "6"],
        ["Biche", "4"], ["Jeune", "3"], ["Sanglier", ""], ["Renard", ""]]
        .map(([nom, sonnerie, precisions], i) => avec(`vit-cat${i + 1}`, { nom, sonnerie, precisions: precisions || null, ordre: i + 1 }));
    const planJour = [["vit-cat1", 3], ["vit-cat4", 2], ["vit-cat5", 2], ["vit-cat6", null], ["vit-cat7", null]]
        .map(([id, nombre]) => ({ id, autorise: true, nombre, choix: [] }));

    const rectangle = (lat, lng) => [[lat + 0.0018, lng - 0.0033], [lat + 0.0021, lng + 0.0030], [lat - 0.0017, lng + 0.0034], [lat - 0.0019, lng - 0.0030]];
    const zoneA = rectangle(47.58, 1.5385), zoneB = rectangle(47.58, 1.5495);
    const parcelles = [["vit-p1", "Les Grands Chênes", zoneA, 47.58, 1.5385, 24.6, "Chênaie"], ["vit-p2", "La Pinède", zoneB, 47.58, 1.5495, 23.1, "Pins sylvestres"]]
        .map(([id, nom, contour, lat, lng, surface_ha, type_peuplement]) => avec(id, { nom, contour, centre: { lat, lng }, surface_ha, type_peuplement, commune: "Sologne (exemple)", proprietaire_id: null,
            ...(id === "vit-p1" ? { prochaine_intervention: "Élagage des chênes d'avenir", prochaine_intervention_date: jour(45) } : {}) }));

    const element = (id, type, forme, points, nom) => ({ id, type, forme, points, nom: nom || null, notes: null, fleche: type === "sens" || type === "rabatteurs" });
    const traques = [], postes = [];
    const traque = (battue, numero, prefixe, o, positions, chasseursDe) => {
        const id = `${prefixe}-t${numero}`;
        traques.push(avec(id, { battue_id: battue, numero, notes: null, plan_jour: null, mouvement: null, ligne_rabatteurs: null, ...o }));
        positions.forEach(([lat, lng], i) => postes.push(avec(`${id}-p${i + 1}`, { traque_id: id, poste_id: null, nom: `Poste ${i + 1}`, lat, lng,
            chasseur_id: chasseursDe ? chasseursDe[i] : null })));
    };
    const journee = (battue, prefixe, attribuer) => {
        traque(battue, 1, prefixe, {
            nom: "Les Grands Chênes", parcelle_id: "vit-p1", conducteur: "Marc Garnier", chef_de_ligne: "Hubert Lancelot",
            vehicules: "Land Rover|1 à 3|Marc Garnier\nPick-up|4 à 6|Paul Chevalier",
            elements: [element("a-zone", "zone", "polygone", zoneA), element("a-rab", "rabatteurs", "ligne", [[47.5815, 1.5359], [47.5785, 1.536]]),
                element("a-sens", "sens", "ligne", [[47.58, 1.5365], [47.5801, 1.5401]])],
            parkings: [{ nom: "Pavillon de chasse", lat: 47.5768, lng: 1.5387 }],
            acces: [{ nom: "Barrière sud", lat: 47.5776, lng: 1.5417 }, { nom: "Mirador", lat: 47.5828, lng: 1.537, autre: true }],
        }, [[47.5817, 1.5419], [47.5808, 1.542], [47.5798, 1.5421], [47.5788, 1.5422], [47.58225, 1.539], [47.58215, 1.5373]],
        attribuer && ["vit-ch1", "vit-ch2", "vit-ch3", "vit-ch5", "vit-ch6", "vit-ch7"]);
        traque(battue, 2, prefixe, {
            nom: "La Pinède", parcelle_id: "vit-p2", conducteur: "Paul Chevalier", chef_de_ligne: "Antoine Delorme",
            vehicules: "Land Rover|1 à 3|Marc Garnier\nPick-up|4 à 6|Paul Chevalier",
            elements: [element("b-zone", "zone", "polygone", zoneB), element("b-rab", "rabatteurs", "ligne", [[47.5815, 1.5522], [47.5786, 1.5523]]),
                element("b-sens", "sens", "ligne", [[47.5801, 1.5518], [47.58, 1.5479]])],
            parkings: [{ nom: "Carrefour de la Pinède", lat: 47.5768, lng: 1.5485 }], acces: [],
        }, [[47.5816, 1.5459], [47.5807, 1.546], [47.5797, 1.5461], [47.5787, 1.5462], [47.5778, 1.5483], [47.5779, 1.5505]],
        attribuer && ["vit-ch8", "vit-ch9", "vit-ch10", "vit-ch11", "vit-ch12", "vit-ch14"]);
    };
    journee("vit-battue", "vit-a", true);
    journee("vit-passee", "vit-b", true);
    journee("vit-modele", "vit-c", false);

    const battue = (id, o) => avec(id, { est_modele: false, nom_modele: null, secteur: "Grands Chênes et Pinède", parcelle_id: null,
        responsable_id: "vit-ch4", lieu_rdv: "Pavillon de chasse", heure_rdv: "08:30", plan_jour: planJour,
        regles_securite: typeof MODELE_REGLES_SECURITE === "string" ? MODELE_REGLES_SECURITE : null,
        instructions: "- Café au pavillon à partir de 8 h.\n- Rond à 8 h 30, départ des véhicules à 9 h.\n- Déjeuner au pavillon entre les deux traques.",
        notes: null, parkings: null, postes: null, contour: null, jeton_lecture: `${id}-jeton`, ...o });
    const invites = ["1", "2", "3", "5", "6", "7", "8", "9", "10", "11", "12", "14"].map((n) => `vit-ch${n}`);

    return {
        vitrine_jusquau: jour(prochain), vitrine_version: VERSION_VITRINE,
        proprietaires: [], essences_parcelle: [], cotisations: [], factures: [],
        baux_chasse: [avec("vit-bail1", { locataire: "Société de chasse (exemple)", nature: "Chasse", perimetre: "Bois du nord", date_debut: jour(-400), date_fin: jour(150), montant_annuel: 3200, notes: null }),
            avec("vit-bail2", { locataire: "Exploitant agricole (exemple)", nature: "Terre agricole", perimetre: "Les prés bas", date_debut: jour(-900), date_fin: jour(900), montant_annuel: 1400, notes: null })],
        documents: [], documents_contenu: [], equipement_photos: [],
        equipements: [
            ["vit-eq1", "Mirador", "Mirador de la Barrière", "bon", 47.5816, 1.5459, null, -40, null, null],
            ["vit-eq2", "Mirador", "Mirador du Grand Chêne", "a_reparer", 47.5788, 1.5422, null, -200, "Changer deux barreaux d'échelle", 10],
            ["vit-eq3", "Barrière", "Barrière sud", "bon", 47.5776, 1.5417, null, -60, null, null],
            ["vit-eq4", "Étang", "Étang du milieu", "bon", 47.5756, 1.544, [[47.5762, 1.5428], [47.5764, 1.5452], [47.575, 1.5456], [47.5747, 1.5433]], -90, "Vidange et pêche", 60],
            ["vit-eq5", "Clôture", "Clôture de la plantation", "a_reparer", 47.5831, 1.5418, [[47.5832, 1.54], [47.5833, 1.5421], [47.5828, 1.5433]], -30, "Reprendre le bas, côté allée", 25],
            ["vit-eq6", "Allée", "Allée forestière", "bon", 47.578, 1.544, [[47.5776, 1.5417], [47.5779, 1.5444], [47.5783, 1.5478]], -20, "Passer l'épareuse", 120],
        ].map(([id, type, nom, etat, lat, lng, forme, vu, action, dans]) => avec(id, { type, nom, etat, lat, lng, forme, annee_pose: null,
            date_verification: jour(vu), prochaine_action: action, prochaine_action_date: dans === null ? null : jour(dans), notes: null })),
        animaux: [["vit-a1", "recupere", "vit-cat1", "vit-ch2", 47.5808, 1.5408, null, null], ["vit-a2", "recupere", "vit-cat6", "vit-ch3", 47.5795, 1.5402, null, null],
            ["vit-a3", "blesse", "vit-cat6", "vit-ch9", 47.5802, 1.5472, "Conducteur (exemple)", "06 39 98 80 80"]]
            .map(([id, etat, categorie_id, chasseur_id, lat, lng, conducteur, telephone_conducteur]) => avec(id, { date_tir: jour(-21), saison: (() => { const [a, m] = jour(-21).split("-").map(Number); return m >= 7 ? `${a}-${a + 1}` : `${a - 1}-${a}`; })(),
                battue_id: "vit-passee", traque_id: null, categorie_id, chasseur_id, etat, lat, lng, conducteur, telephone_conducteur, notes: null })),
        consignes_signees: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"].map((n) => avec(`vit-sig${n}`, { chasseur_id: `vit-ch${n}`, saison, date_signature: jour(-21) })),
        echeances: [avec("vit-ech1", { titre: "Assurance responsabilité civile du domaine", date_echeance: jour(35), chaque_annee: true, notes: null })],
        operations: [["depense", "Assurance", 640, -50], ["depense", "Impôts et taxes", 1850, -80]]
            .map(([sens, poste, montant, n], i) => avec(`vit-op${i}`, { sens, poste, libelle: null, montant, date_operation: jour(n) })),
        postes_chasse: [], versions_plan: [],
        modeles_impression: [avec("vit-identite", { type: "identite", nom: "identite", config: { nom: "Domaine des Trois Étangs", blason: BLASON_VITRINE } }),
            avec("vit-declaration", { type: "declaration", nom: "declaration", config: { heures: 72, categories: ["vit-cat2", "vit-cat3", "vit-cat4"], depuis: jour(-30) } })],
        especes_gibier: ["Chevreuil", "Sanglier", "Cerf", "Daim", "Renard", "Lièvre", "Faisan"].map((nom, i) => avec(`vit-e${i}`, { nom })),
        chasseurs, categories_chasse: categories, parcelles, traques, postes_traque: postes,
        battues: [battue("vit-battue", { date_battue: jour(prochain), jeton_lecture: JETON_VITRINE }),
            battue("vit-passee", { date_battue: jour(-21) }),
            battue("vit-modele", { date_battue: null, est_modele: true, nom_modele: "Chênes et Pinède", responsable_id: null })],
        participants_battue: ["vit-battue", "vit-passee"].flatMap((b) => invites.map((c, i) => avec(`${b}-part${i}`, { battue_id: b, chasseur_id: c, poste: null }))),
        plans_chasse: [["vit-cat1", 14], ["vit-cat2", 2], ["vit-cat3", 1], ["vit-cat4", 6], ["vit-cat5", 6]]
            .map(([categorie_id, attribution], i) => avec(`vit-plan${i}`, { saison, categorie_id, espece_id: null, attribution, notes: null })),
        prelevements: [["vit-cat1", 1, "vit-ch2", "Femelle"], ["vit-cat6", 1, "vit-ch3", "Mâle"], ["vit-cat6", 1, "vit-ch5", "Femelle"],
            ["vit-cat4", 2, "vit-ch9", "Femelle"], ["vit-cat1", 2, "vit-ch11", "Mâle"]]
            .map(([categorie_id, t, chasseur_id, sexe], i) => avec(`vit-prel${i}`, { date_prelevement: jour(-21), saison, categorie_id, espece_id: null,
                chasseur_id, battue_id: "vit-passee", traque_id: `vit-b-t${t}`, sexe, poids_kg: null, poste: null, commentaire: null, bracelet: `00${41 + i}` })),
        prestataires: [avec("vit-presta", { nom: "Entreprise forestière (exemple)", specialite: "Débardage", contact: null, telephone: "06 39 98 70 70", email: null, notes: null })],
        chantiers: [avec("vit-chantier1", { titre: "Éclaircie de la Pinède", type_travaux: "Éclaircie", statut: "Planifié", parcelle_id: "vit-p2",
                prestataire_id: "vit-presta", date_debut: jour(75), date_fin_prevue: jour(105), cout_estime: 4200 }),
            avec("vit-chantier2", { titre: "Entretien des layons", type_travaux: "Entretien", statut: "Terminé", parcelle_id: "vit-p1",
                prestataire_id: "vit-presta", date_debut: jour(-90), date_fin_reelle: jour(-80), cout_estime: 1000, cout_reel: 950, volume_bois_m3: 38, recette_bois: 1520 }),
            avec("vit-chantier3", { titre: "Débardage des grumes", type_travaux: "Coupe", statut: "En cours", parcelle_id: "vit-p2",
                prestataire_id: "vit-presta", date_debut: jour(-10), date_fin_prevue: jour(20), cout_estime: 1800 })],
    };
}

if (DEMO_VITRINE) {
    try {
        localStorage.setItem(CLE_SESSION_DEMO, JSON.stringify({ user: { email: COMPTE_DEMO.email } }));
        if (!localStorage.getItem("foret_derniere_sauvegarde")) localStorage.setItem("foret_derniere_sauvegarde", new Date().toISOString());
    } catch (e) { /* stockage indisponible */ }

    // Un document ouvert dans un nouvel onglet reste dans la démonstration.
    document.addEventListener("click", (e) => {
        const a = e.target.closest && e.target.closest('a[target="_blank"]');
        if (!a || new URL(a.href).origin !== window.location.origin) return;
        const adresse = new URL(a.href);
        adresse.searchParams.set("demo", "1");
        a.href = adresse.href;
    }, true);

    document.addEventListener("DOMContentLoaded", () => {
        const racine = window.location.pathname.includes("/pages/") ? "../" : "";
        const bandeau = document.createElement("div");
        bandeau.id = "bandeau-vitrine";
        bandeau.className = "sans-impression";
        bandeau.style.cssText = "background:#b8892f; color:#1f2a1c; text-align:center; padding:8px; font-size:13px; font-weight:600;";
        bandeau.innerHTML = `Démonstration, domaine fictif. Vos essais restent sur cet appareil.
            <a href="${racine}demo.html" style="color:inherit; margin-left:10px;">Visite guidée</a>
            <a href="${racine}demo.html#contact" style="color:inherit; margin-left:10px;">Contact</a>
            <a href="#" data-recommencer style="color:inherit; margin-left:10px;">Recommencer</a>
            <a href="${racine}index.html?demo=0" style="color:inherit; margin-left:10px;">Quitter</a>`;
        bandeau.querySelector("[data-recommencer]").addEventListener("click", (e) => {
            e.preventDefault();
            localStorage.removeItem(CLE_STOCKAGE_DEMO);
            window.location.href = `${racine}demo.html`;
        });
        document.body.prepend(bandeau);
    });
}
