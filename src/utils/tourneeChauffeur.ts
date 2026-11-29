// ============================================================
// BIDIWS — Déroulé d'une tournée côté chauffeur
// Fichier : src/utils/tourneeChauffeur.ts
// ============================================================

import type { Arret, StatutArret } from "../types";

/** Un arrêt « traité » n'attend plus d'action : le backend refuse de le
 * faire revenir en arrière. COLLECTE_PROBABLE reste à confirmer. */
export const estTraite = (statut: StatutArret): boolean =>
  statut === "COLLECTE_CONFIRMEE" || statut === "INCIDENT";

export const trierArrets = (arrets: Arret[]): Arret[] =>
  [...arrets].sort((a, b) => a.ordre - b.ordre || a.id - b.id);

/** Arrêts qui attendent un geste. `enFile` : ceux dont l'action est
 * enregistrée sur l'appareil, pas encore reçue par le serveur. */
export const arretsAFaire = (arrets: Arret[], enFile: ReadonlySet<number>): Arret[] =>
  trierArrets(arrets).filter((a) => !estTraite(a.statut) && !enFile.has(a.id));

/** L'arrêt mis en avant : celui que le chauffeur a choisi s'il est encore
 * à faire, sinon le premier dans l'ordre de la tournée. */
export const arretCourant = (aFaire: Arret[], choisiId: number | null): Arret | undefined =>
  aFaire.find((a) => a.id === choisiId) ?? aFaire[0];
