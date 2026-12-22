// Insère le header et le footer communs (includes/*.html) à la place des
// balises <div data-include="header"></div> et <div data-include="footer"></div>.

// Sur ces pages le joueur n'est jamais connecté (le serveur le redirige sinon) :
// inutile d'afficher le nom, les pièces, « Jouer » et « Se déconnecter » (.connecte-seulement).




const PAGES_DECONNECTE = ["/connexion.html", "/inscription.html"];
const estConnecte = !PAGES_DECONNECTE.includes(location.pathname);





document.querySelectorAll("[data-include]").forEach(async (zone) => {
  const nom = zone.dataset.include;
  try {
    const res = await fetch("/includes/" + nom + ".html");
    if (!res.ok) throw new Error(res.status);
    zone.outerHTML = await res.text();

    if (!estConnecte) {
      document.querySelectorAll(".connecte-seulement").forEach((el) => el.remove());
      // connexion / inscription : header réduit au logo dans le coin (voir .site-header--logo)
      document.querySelector(".site-header")?.classList.add("site-header--logo");
    } else if (nom === "header") {
      afficherJoueur();
      // Déconnexion = supprimer la session : DELETE /api/session
      document.getElementById("bouton-deconnexion")?.addEventListener("click", async () => {
        await fetch("/api/session", { method: "DELETE" });
        location.href = "/connexion.html";
      });
    }
  } catch (e) {
    console.error("Impossible de charger le header ou le footer « " + nom + " »", e);
  }
});






// Affiche « Bonjour <nom> · <pièce> <coins> » dans le header.
async function afficherJoueur() {
  try {
    const res = await fetch("/api/joueurs/moi");
    if (!res.ok) return; // pas connecté : la zone reste cachée
    const joueur = (await res.json()).donnees;  // format de l'API : { donnees: ... }

    // textContent (et pas innerHTML) : le nom est affiché tel quel, jamais exécuté comme du HTML.
    document.querySelector(".site-joueur-nom").textContent = joueur.username;
    document.querySelector(".site-joueur-pieces").textContent = joueur.pieces;
    document.querySelector(".site-joueur").hidden = false;
  } catch (e) {
    console.error("Impossible de charger les infos du joueur", e);
  }
}
