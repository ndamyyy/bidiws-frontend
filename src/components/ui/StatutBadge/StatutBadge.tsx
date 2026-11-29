// ============================================================
// BIDIWS — StatutBadge / ActifBadge
// Fichier : src/components/ui/StatutBadge/StatutBadge.tsx
// ============================================================

import { Badge } from "../Badge/Badge";
import { AFFICHAGE_STATUT, type Statut } from "../../../utils/statuts";

export function StatutBadge({ statut }: { statut: Statut }) {
  // Valeur inconnue envoyée par le backend : on l'affiche telle quelle
  // plutôt que de la faire passer pour un autre statut.
  const affichage = AFFICHAGE_STATUT[statut] ?? { libelle: statut, variante: "neutral" as const };

  return (
    // data-statut : permet à une page d'ajuster un statut précis en CSS.
    <Badge variant={affichage.variante} dot pulse={affichage.pulse} data-statut={statut}>
      {affichage.libelle}
    </Badge>
  );
}

export function ActifBadge({ actif }: { actif: boolean }) {
  return (
    <Badge variant={actif ? "success" : "neutral"} dot>
      {actif ? "Actif" : "Inactif"}
    </Badge>
  );
}
