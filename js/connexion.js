/** Écran de connexion (index.html). */

/** Un lien d'échange ouvert avant la connexion est repris juste après. */
function destinationApresConnexion() {
    let enAttente = null;
    try { enAttente = localStorage.getItem("foret_echange_en_attente"); } catch (e) { /* aucun */ }
    return enAttente ? "pages/echange.html" : "pages/battues.html";
}
afficherBandeauDemoSiBesoin();
document.getElementById("champ-email").value = modeDemonstrationActif() ? COMPTE_DEMO.email : CONFIG_COMPTE_EMAIL;
if (modeDemonstrationActif()) {
    document.getElementById("champ-mot-de-passe").value = COMPTE_DEMO.motDePasse;
}

// Si déjà connecté, inutile de repasser par l'écran de connexion.
(async () => {
    const { data } = await clientSupabase.auth.getSession();
    if (data.session) {
        window.location.href = destinationApresConnexion();
    }
})();

document.getElementById("formulaire-connexion").addEventListener("submit", async (evenement) => {
    evenement.preventDefault();
    const zoneMessage = document.getElementById("zone-message");
    zoneMessage.innerHTML = "";

    const email = document.getElementById("champ-email").value.trim();
    const motDePasse = document.getElementById("champ-mot-de-passe").value;

    const { error } = await clientSupabase.auth.signInWithPassword({ email, password: motDePasse });

    if (error) {
        const alerte = document.createElement("div");
        alerte.className = "message-alerte";
        alerte.textContent = `Connexion refusée : ${error.message}`;
        zoneMessage.append(alerte);
        return;
    }

    window.location.href = destinationApresConnexion();
});
