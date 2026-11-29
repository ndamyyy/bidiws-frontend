// ============================================================
// BIDIWS — Compte actif de cet onglet
// Fichier : src/utils/compteActif.ts
// ============================================================
//
// La file hors-ligne vit hors de React. AuthContext publie ici le compte
// authentifié ; sans compte publié, rien n'est mis en file ni rejoué.
// Ce n'est qu'une des deux protections : le jeton réellement envoyé est
// aussi vérifié, requête par requête (api/compteAttendu).

import type { Utilisateur } from "../types";

export interface CompteActif {
  utilisateurId: number;
  /** Ville de rattachement, quand le compte en a une. */
  villeId?: number;
}

let compte: CompteActif | null = null;
const ecouteurs = new Set<() => void>();

export const compteActif = (): CompteActif | null => compte;

export const definirCompteActif = (utilisateur: Pick<Utilisateur, "id" | "villeId"> | null): void => {
  const suivant: CompteActif | null = utilisateur
    // Le backend renvoie null, et non une absence, pour un compte sans ville.
    ? { utilisateurId: utilisateur.id, villeId: utilisateur.villeId ?? undefined }
    : null;
  if (compte?.utilisateurId === suivant?.utilisateurId && compte?.villeId === suivant?.villeId) return;
  compte = suivant;
  ecouteurs.forEach((ecouteur) => ecouteur());
};

export const surChangementDeCompte = (ecouteur: () => void): (() => void) => {
  ecouteurs.add(ecouteur);
  return () => {
    ecouteurs.delete(ecouteur);
  };
};
