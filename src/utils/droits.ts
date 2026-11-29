// ============================================================
// BIDIWS — Ce que le backend autorise, pour ne proposer que cela
// Fichier : src/utils/droits.ts
// ============================================================
//
// MIROIR des @PreAuthorize du backend, pour l'AFFICHAGE seulement : le
// backend reste seul juge. À mettre à jour avec lui. Les routes du front
// (ProtectedRoute) ne sont pas concernées.

import type { Role } from "../types";

const parmi = (...roles: Role[]) => (role: Role | undefined): boolean =>
  role !== undefined && roles.includes(role);

/** GET /residences */
export const peutListerResidences = parmi("ADMIN", "MAIRIE", "SYNDIC", "GARDIEN");
/** POST /residences */
export const peutCreerResidence = parmi("ADMIN", "MAIRIE");
/** GET /tournees (liste) */
export const peutListerTournees = parmi("ADMIN", "MAIRIE");
/** Pas de liste pour le syndic, mais GET /arrets/residence et
 * GET /tournees/{id} lui sont ouverts sur ses résidences. */
export const peutSuivreParResidences = parmi("SYNDIC");
/** GET /signalements */
export const peutLireSignalements = parmi("ADMIN", "MAIRIE", "GARDIEN");
/** POST /calendriers-collecte et PATCH …/desactiver */
export const peutModifierCalendrier = parmi("ADMIN", "MAIRIE");
/** POST /conteneurs et PATCH …/desactiver */
export const peutGererConteneurs = parmi("ADMIN", "MAIRIE", "SYNDIC", "GARDIEN");
/** PATCH /arrets/{id}/statut (le chauffeur affecté passe par ses écrans) */
export const peutValiderArret = parmi("ADMIN", "MAIRIE");
