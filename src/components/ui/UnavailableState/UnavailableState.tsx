// ============================================================
// BIDIWS — UnavailableState
// Fichier : src/components/ui/UnavailableState/UnavailableState.tsx
// ============================================================
//
// Donnée que l'on NE PEUT PAS obtenir ici (droits du rôle, information
// que le backend ne fournit pas). Ni une panne (ErrorState, avec
// « Réessayer »), ni une absence (EmptyState, qui affirme qu'il n'y a
// rien).

import "./UnavailableState.css";

export function UnavailableState({ title, reason }: { title: string; reason: string }) {
  return (
    <div className="ui-unavailable">
      <p className="ui-unavailable__title">{title}</p>
      <p className="ui-unavailable__reason">{reason}</p>
    </div>
  );
}
