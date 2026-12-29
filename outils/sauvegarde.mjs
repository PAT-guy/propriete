/**
 * Copie complète de la base dans un fichier que la page « Sauvegarde » du site sait rouvrir.
 * Usage : MOT_DE_PASSE_SITE=… node outils/sauvegarde.mjs fichier.json
 * Lancé chaque nuit par .github/workflows/sauvegarde.yml. Cette lecture évite aussi la mise en pause de la base.
 */
import { readFileSync, writeFileSync } from "node:fs";

const lire = (chemin) => readFileSync(new URL(chemin, import.meta.url), "utf8");
const config = lire("../js/config.js");
const reglage = (nom) => config.match(new RegExp(`const ${nom} = "([^"]+)"`))[1];
const adresse = process.env.ADRESSE_BASE || reglage("CONFIG_SUPABASE_URL");
const cle = reglage("CONFIG_SUPABASE_ANON_KEY");

// La liste des tables est celle de la page Sauvegarde : une seule liste à tenir à jour.
const liste = lire("../js/sauvegarde.js").match(/const TABLES_SAUVEGARDE = \[([\s\S]*?)\n\];/)[1];
const noms = [...liste.matchAll(/\["([a-z_]+)",/g)].map((m) => m[1]);

async function demander(chemin, options = {}) {
    const reponse = await fetch(adresse + chemin, { ...options, headers: { apikey: cle, "Content-Type": "application/json", ...options.headers } });
    if (reponse.status === 404 && chemin.startsWith("/rest/v1/")) return [];   // table pas encore créée (schema.sql à relancer)
    if (!reponse.ok) throw new Error(`${chemin.split("?")[0]} : erreur ${reponse.status}`);
    return reponse.json();
}

async function principal() {
    if (!process.env.MOT_DE_PASSE_SITE) throw new Error("le secret MOT_DE_PASSE_SITE est absent");
    const session = await demander("/auth/v1/token?grant_type=password", {
        method: "POST", body: JSON.stringify({ email: reglage("CONFIG_COMPTE_EMAIL"), password: process.env.MOT_DE_PASSE_SITE }),
    });
    const headers = { Authorization: `Bearer ${session.access_token}` };
    const tables = {};
    for (const table of noms) {
        tables[table] = [];
        for (let debut = 0; ; debut += 1000) {
            const lignes = await demander(`/rest/v1/${table}?select=*&order=id&limit=1000&offset=${debut}`, { headers });
            tables[table].push(...lignes);
            if (lignes.length < 1000) break;
        }
    }
    // Une base vide ou illisible ne doit pas passer pour une sauvegarde réussie.
    if (!tables.battues.length && !tables.chasseurs.length) throw new Error("ni battue ni chasseur dans la base : sauvegarde refusée");
    writeFileSync(process.argv[2], JSON.stringify({ application: "foret-chasse-sauvegarde", version: 1, date: new Date().toISOString(), tables }));
    console.log(`Sauvegarde faite : ${Object.values(tables).reduce((n, l) => n + l.length, 0)} éléments.`);
}

principal().catch((erreur) => { console.error(`Sauvegarde impossible : ${erreur.message}`); process.exit(1); });
