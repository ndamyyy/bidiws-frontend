// ============================================================
// BIDIWS — Signal de fin de session
// Fichier : src/api/sessionExpiree.ts
// ============================================================
//
// La couche HTTP vit hors de React et ne connaît pas le routeur : elle
// signale la perte de session ici, et AuthProvider (seul abonné) vide
// l'état et redirige via le routeur. Pas de window.location : avec
// HashRouter, écrire "/login" dans l'URL quitte l'application au lieu
// d'atteindre "#/login".

type Ecouteur = () => void;

const ecouteurs = new Set<Ecouteur>();

export const surSessionExpiree = (ecouteur: Ecouteur): (() => void) => {
  ecouteurs.add(ecouteur);
  return () => {
    ecouteurs.delete(ecouteur);
  };
};

export const signalerSessionExpiree = (): void => {
  ecouteurs.forEach((ecouteur) => ecouteur());
};
