// L'adresse est assemblée ici pour échapper aux robots les plus simples.
(() => {
    const adresse = ["patry.guylain41", "gmail.com"].join("@");
    document.getElementById("bouton-contact").href = `mailto:${adresse}?subject=${encodeURIComponent("Démonstration Forêt & Chasse")}`;
    document.getElementById("adresse-contact").textContent = adresse;
})();
