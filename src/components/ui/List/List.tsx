// ============================================================
// BIDIWS — List / ListRow
// Fichier : src/components/ui/List/List.tsx
// ============================================================
//
// La présentation par défaut d'une collection : des lignes séparées par
// un filet, sans carte par élément.
//
//   leading  : repère à gauche (numéro, icône).
//   title    : ce qu'on cherche en parcourant la liste.
//   children : précisions sous le titre.
//   trailing : statut ou action unique, à droite (passe dessous si la
//              place manque).
//   current  : ligne mise en évidence, annoncée par aria-current.

import type { ReactNode } from "react";
import "./List.css";

export function List({ label, children }: { label: string; children: ReactNode }) {
  return <ul className="ui-list" aria-label={label}>{children}</ul>;
}

export interface ListRowProps {
  title: ReactNode;
  leading?: ReactNode;
  trailing?: ReactNode;
  current?: boolean;
  children?: ReactNode;
}

export function ListRow({ title, leading, trailing, current, children }: ListRowProps) {
  return (
    <li className={`ui-list__row ${current ? "ui-list__row--current" : ""}`} aria-current={current ? "step" : undefined}>
      {leading && <div className="ui-list__leading">{leading}</div>}
      <div className="ui-list__main">
        <div className="ui-list__title">{title}</div>
        {children && <div className="ui-list__details">{children}</div>}
      </div>
      {trailing && <div className="ui-list__trailing">{trailing}</div>}
    </li>
  );
}
