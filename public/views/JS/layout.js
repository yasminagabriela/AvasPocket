// Insère le header et le footer communs (includes/*.html) à la place des
// balises <div data-include="header"></div> et <div data-include="footer"></div>.

// Sur ces pages le joueur n'est jamais connecté (le serveur le redirige sinon) :
// inutile d'afficher « Jouer » et « Se déconnecter » (.connecte-seulement).
const PAGES_DECONNECTE = ["/connexion.html", "/inscription.html"];

document.querySelectorAll("[data-include]").forEach(async (zone) => {
  try {
    const res = await fetch("/includes/" + zone.dataset.include + ".html");
    if (!res.ok) throw new Error(res.status);
    zone.outerHTML = await res.text();

    if (PAGES_DECONNECTE.includes(location.pathname)) {
      document.querySelectorAll(".connecte-seulement").forEach((el) => el.remove());
    }
  } catch (e) {
    console.error("Impossible de charger le header ou le footer « " + zone.dataset.include + " »", e);
  }
});
