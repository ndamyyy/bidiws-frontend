// ============================================================
// BIDIWS — EmptyState
// Fichier : src/components/ui/EmptyState/EmptyState.tsx
// ============================================================
//
// « La réponse est arrivée, et il n'y a rien. » Ne JAMAIS l'afficher
// pendant un chargement (LoadingState) ni après un échec (ErrorState) :
// ce serait présenter une panne comme une réalité.
//
//   title       : le fait (« Aucune tournée aujourd'hui »).
//   description : pourquoi, ou quoi faire ensuite.
//   action      : au plus une action, `primary` seulement si la page n'en
//                 a pas déjà une.

import type { ReactNode } from "react";
import "./EmptyState.css";

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  /** Décorative. */
  icon?: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <div className="ui-empty">
      {icon && <div className="ui-empty__icon" aria-hidden="true">{icon}</div>}
      <p className="ui-empty__title">{title}</p>
      {description && <p className="ui-empty__description">{description}</p>}
      {action && <div className="ui-empty__action">{action}</div>}
    </div>
  );
}
