/** Page « Mon domaine » : nom et blason. */

let identite = {};
let blasonChoisi = "";

/** Réduit l'image et la garde en PNG : un blason a souvent un fond transparent. */
function reduireBlason(fichier) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(fichier);
        const image = new Image();
        image.onload = () => {
            const k = Math.min(1, 500 / Math.max(image.width, image.height));
            const toile = document.createElement("canvas");
            toile.width = Math.round(image.width * k);
            toile.height = Math.round(image.height * k);
            toile.getContext("2d").drawImage(image, 0, 0, toile.width, toile.height);
            URL.revokeObjectURL(url);
            resolve(toile.toDataURL("image/png"));
        };
        image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image illisible")); };
        image.src = url;
    });
}

function afficherBlason() {
    const apercu = document.getElementById("apercu-blason");
    apercu.src = blasonChoisi || "../img/logo-chene-complet.svg";
    document.getElementById("legende-blason").textContent = blasonChoisi ? "Votre blason" : "Sans blason : le logo du site est utilisé.";
    document.getElementById("bouton-retirer-blason").hidden = !blasonChoisi;
}

(async () => {
    if (!(await protegerPage())) return;
    injecterNavigation("pages/domaine.html");
    afficherBandeauDemoSiBesoin();
    identite = await lireIdentite(clientSupabase);
    if (identite.id === null) {
        document.getElementById("message-domaine").textContent = "Lecture impossible : vérifiez le réseau puis rechargez la page.";
        document.querySelector("#formulaire-domaine button[type=submit]").disabled = true;
        return;
    }
    blasonChoisi = identite.blason || "";
    document.getElementById("champ-nom-domaine").value = identite.nom || "";
    afficherBlason();

    const message = document.getElementById("message-domaine");
    document.getElementById("champ-blason").addEventListener("change", async (e) => {
        if (!e.target.files[0]) return;
        try {
            blasonChoisi = await reduireBlason(e.target.files[0]);
            message.textContent = "Pensez à enregistrer.";
        } catch (erreur) {
            message.textContent = "Ce fichier n'est pas une image lisible.";
        }
        afficherBlason();
    });
    document.getElementById("bouton-retirer-blason").addEventListener("click", () => {
        blasonChoisi = "";
        document.getElementById("champ-blason").value = "";
        message.textContent = "Pensez à enregistrer.";
        afficherBlason();
    });
    document.getElementById("formulaire-domaine").addEventListener("submit", async (e) => {
        e.preventDefault();
        const valeurs = { type: "identite", nom: "identite", config: { nom: document.getElementById("champ-nom-domaine").value.trim(), blason: blasonChoisi } };
        const { data, error } = identite.id
            ? await clientSupabase.from("modeles_impression").update(valeurs).eq("id", identite.id)
            : await clientSupabase.from("modeles_impression").insert(valeurs).select().single();
        if (error) { message.textContent = "Échec : " + error.message; return; }
        if (!identite.id) identite.id = data.id;
        actualiserIdentite();
        message.textContent = "Enregistré. Le livret, la fiche et le lien des chasseurs l'utilisent.";
    });
})();
