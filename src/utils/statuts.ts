// ============================================================
// BIDIWS — Affichage des statuts (libellé + couleur)
// Fichier : src/utils/statuts.ts
// Source unique : ne pas redéfinir ces correspondances dans les pages.
// ============================================================

import type { BadgeVariant } from "../components/ui/Badge/Badge";
import type { StatutArret, StatutSignalement, StatutTournee } from "../types";

export type Statut = StatutTournee | StatutArret | StatutSignalement;

interface AffichageStatut {
  libelle : string;
  variante: BadgeVariant;
  /** Point animé : quelque chose est en train de se passer. */
  pulse  ?: boolean;
}

// Record<Statut, …> : un statut ajouté aux types sans être décrit ici
// fait échouer la compilation.
export const AFFICHAGE_STATUT: Record<Statut, AffichageStatut> = {
  // Tournées
  PLANIFIEE         : { libelle: "Planifiée",     variante: "neutral" },
  EN_COURS          : { libelle: "En cours",      variante: "warning", pulse: true },
  TERMINEE          : { libelle: "Terminée",      variante: "success" },
  ANNULEE           : { libelle: "Annulée",       variante: "danger"  },
  // Arrêts
  EN_ATTENTE        : { libelle: "En attente",    variante: "neutral" },
  EN_APPROCHE       : { libelle: "En approche",   variante: "warning", pulse: true },
  COLLECTE_PROBABLE : { libelle: "Probable",      variante: "info"    },
  COLLECTE_CONFIRMEE: { libelle: "Confirmé",      variante: "success" },
  INCIDENT          : { libelle: "Incident",      variante: "danger"  },
  // Signalements
  OUVERT            : { libelle: "Ouvert",        variante: "warning" },
  EN_TRAITEMENT     : { libelle: "En traitement", variante: "info"    },
  RESOLU            : { libelle: "Résolu",        variante: "success" },
  CLOS              : { libelle: "Clos",          variante: "neutral" },
};
