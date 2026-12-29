/**
 * Identité du domaine : son nom et son blason, affichés sur le livret, la fiche et le lien des chasseurs.
 * Gardée dans la table modeles_impression (type « identite »), donc comprise dans les sauvegardes.
 */
async function lireIdentite(client) {
    const { data } = await client.from("modeles_impression").select().eq("type", "identite");
    const derniere = (data || []).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).pop();
    return derniere ? { ...derniere.config, id: derniere.id } : {};
}
