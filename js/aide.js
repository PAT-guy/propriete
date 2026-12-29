(async () => {
    if (!(await protegerPage())) return;
    injecterNavigation("pages/aide.html");
    afficherBandeauDemoSiBesoin();
})();
