// ============================================================
// BIDIWS — FilterBar
// Fichier : src/components/ui/FilterBar/FilterBar.tsx
// ============================================================
//
// Rangée de filtres d'une liste : recherche, listes déroulantes ou
// FilterGroup, puis le nombre de résultats (annoncé) et, si un filtre
// est actif, « Réinitialiser » — un filtre mémorisé ne doit jamais
// masquer des lignes sans qu'on le voie.

import type { ReactNode } from "react";
import { Button } from "../Button/Button";
import "./FilterBar.css";

export interface FilterBarProps {
  children: ReactNode;
  shown: number;
  total: number;
  active: boolean;
  onReset: () => void;
}

export function FilterBar({ children, shown, total, active, onReset }: FilterBarProps) {
  return (
    <div className="ui-filter-bar">
      <div className="ui-filter-bar__fields">{children}</div>
      <div className="ui-filter-bar__summary">
        <p role="status">
          {active ? `${shown} résultat${shown > 1 ? "s" : ""} sur ${total}` : `${total} au total`}
        </p>
        {active && (
          <Button variant="ghost" size="sm" onClick={onReset}>Réinitialiser les filtres</Button>
        )}
      </div>
    </div>
  );
}
