// ============================================================
// BIDIWS — Libellés des rôles
// Fichier : src/pages/admin/AdminUsersPage/roles.ts
// ============================================================

import type { Role } from "../../../types";

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Admin",
  SYNDIC: "Syndic",
  BAILLEUR: "Bailleur",
  MAIRIE: "Mairie",
  GARDIEN: "Gardien",
  CHAUFFEUR: "Chauffeur",
  HABITANT: "Habitant",
};

export const ROLES = Object.keys(ROLE_LABEL) as Role[];
