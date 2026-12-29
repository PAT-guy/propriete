/** Anciennes adresses : la fiche et le carnet mènent au livret A4 plié, le tableau de bord aux battues. */
const id = new URLSearchParams(window.location.search).get("id");
window.location.replace(id ? "pages/impression.html?doc=livret&id=" + encodeURIComponent(id) : "pages/battues.html");
