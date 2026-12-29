(async () => {
    if (!(await protegerPage())) return;
    injecterNavigation("pages/aide.html");
    afficherBandeauDemoSiBesoin();
})();

// Chrome et Edge proposent l'installation : on la met sur un bouton. Ailleurs, la marche à suivre est écrite.
let invitationInstaller = null;
window.addEventListener("beforeinstallprompt", (evenement) => {
    evenement.preventDefault();
    invitationInstaller = evenement;
    const bouton = document.getElementById("bouton-installer");
    bouton.hidden = false;
    bouton.onclick = async () => {
        bouton.hidden = true;
        await invitationInstaller.prompt();
    };
});
