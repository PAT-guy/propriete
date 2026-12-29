/**
 * Actions des boutons et des champs. Une balise porte data-clic, data-change ou data-saisie, par exemple
 * data-clic="supprimerPlan('123')", et la fonction du même nom est appelée. Le navigateur peut ainsi refuser
 * tout code écrit dans une page (voir la règle Content-Security-Policy en tête des pages).
 * Une valeur s'écrit 'texte', 12, this, this.value, this.checked ou le nom d'une fonction.
 */
(() => {
    // Le site ne s'affiche pas à l'intérieur d'un autre : un bouton pourrait y être caché sous un faux.
    if (window.top !== window.self) { document.documentElement.replaceChildren(); return; }

    /** Seules les fonctions du site répondent, jamais celles du navigateur. */
    function fonctionDuSite(nom) {
        const f = Object.prototype.hasOwnProperty.call(window, nom) ? window[nom] : null;
        if (typeof f !== "function" || /\{\s*\[native code\]\s*\}/.test(Function.prototype.toString.call(f))) throw new Error(`Action inconnue : ${nom}`);
        return f;
    }

    function valeur(ecrite, element) {
        if (/^'[^']*'$/.test(ecrite)) return ecrite.slice(1, -1);
        if (/^-?\d+$/.test(ecrite)) return Number(ecrite);
        if (ecrite === "this") return element;
        if (ecrite === "this.value") return element.value;
        if (ecrite === "this.checked") return element.checked;
        return fonctionDuSite(ecrite);
    }

    function executer(element, attribut) {
        const action = element.getAttribute(attribut).trim();
        if (!action) return;   // vide : l'élément absorbe l'action de son parent
        const forme = action.match(/^([A-Za-z]\w*)\((.*)\)$/);
        if (!forme) throw new Error(`Action illisible : ${action}`);
        const valeurs = forme[2].match(/'[^']*'|[^,\s]+/g) || [];
        fonctionDuSite(forme[1])(...valeurs.map((v) => valeur(v, element)));
    }

    [["click", "data-clic"], ["change", "data-change"], ["input", "data-saisie"]].forEach(([evenement, attribut]) => {
        document.addEventListener(evenement, (e) => {
            const element = e.target.closest && e.target.closest(`[${attribut}]`);
            if (element && !element.disabled) executer(element, attribut);
        });
    });
})();

function imprimerPage() {
    window.print();
}

function selectionnerTexte(champ) {
    champ.select();
}
