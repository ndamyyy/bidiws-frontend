// ============================================================
// BIDIWS — Choix de la tournée à afficher au chauffeur
// Fichier : src/utils/choisirTournee.ts
// ============================================================

import type { StatutTournee, Tournee } from "../types";

const PRIORITE: Record<StatutTournee, number> = {
  EN_COURS : 0,
  PLANIFIEE: 1,
  TERMINEE : 2,
  ANNULEE  : 3,
};

// Un chauffeur peut avoir plusieurs tournées le même jour, et le backend
// ne garantit pas leur ordre : ne jamais prendre la première reçue.
const comparer = (a: Tournee, b: Tournee): number => {
  if (a.statut !== b.statut) return PRIORITE[a.statut] - PRIORITE[b.statut];
  switch (a.statut) {
    // Les tournées n'ont pas d'heure prévue : la première créée d'abord.
    case "PLANIFIEE": return a.id - b.id;
    case "EN_COURS" : return (b.heureDebut ?? "").localeCompare(a.heureDebut ?? "") || b.id - a.id;
    case "TERMINEE" : return (b.heureFin ?? "").localeCompare(a.heureFin ?? "") || b.id - a.id;
    default         : return b.id - a.id;
  }
};

/** En cours, sinon prochaine planifiée, sinon dernière terminée, sinon annulée. */
export const choisirTournee = (tournees: Tournee[] | undefined): Tournee | undefined =>
  [...(tournees ?? [])].sort(comparer)[0];
