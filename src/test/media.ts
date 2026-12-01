// jsdom n'implémente pas matchMedia : on simule la seule préférence
// « réduire les animations », modifiable en cours de test.

const ecouteurs = new Set<() => void>();
let reduit = false;

export function simulerMouvement(valeur: boolean): void {
  reduit = valeur;
  window.matchMedia = (requete: string) =>
    ({
      media: requete,
      get matches() {
        return requete.includes("prefers-reduced-motion") && reduit;
      },
      addEventListener: (_type: string, ecouteur: () => void) => void ecouteurs.add(ecouteur),
      removeEventListener: (_type: string, ecouteur: () => void) => void ecouteurs.delete(ecouteur),
    }) as unknown as MediaQueryList;
}

/** L'utilisateur change son réglage système pendant que l'application tourne. */
export function changerMouvement(valeur: boolean): void {
  reduit = valeur;
  ecouteurs.forEach((ecouteur) => ecouteur());
}
