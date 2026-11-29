// ============================================================
// BIDIWS — DataTable
// Fichier : src/components/ui/DataTable/DataTable.tsx
// ============================================================
//
// Tableau dense. Quand la place manque (largeur du CONTENEUR, pas de la
// fenêtre : le menu latéral compte), chaque ligne s'empile et chaque
// cellule reprend le titre de sa colonne. Les rôles ARIA sont explicites
// pour que la structure de tableau survive à cette mise en page.
//
//   label   : nom du tableau, lu par les lecteurs d'écran.
//   columns : la première sert de titre à la ligne empilée.
//   actions : une action visible et/ou un ActionMenu, en fin de ligne.
//
// Le tableau n'affiche pas d'état vide : l'appelant choisit entre
// LoadingState, ErrorState, UnavailableState et EmptyState.

import type { ReactNode } from "react";
import "./DataTable.css";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
}

export interface DataTableProps<T> {
  label: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  actions?: (row: T) => ReactNode;
}

export function DataTable<T>({ label, columns, rows, rowKey, actions }: DataTableProps<T>) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table" role="table" aria-label={label}>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((c) => (
              <th key={c.key} role="columnheader" scope="col">{c.header}</th>
            ))}
            {actions && (
              <th role="columnheader" scope="col" className="ui-table__actions-head">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map((row) => (
            <tr key={rowKey(row)} role="row">
              {columns.map((c, i) => (
                <td key={c.key} role="cell" className={i === 0 ? "ui-table__title" : undefined}>
                  {i > 0 && <span className="ui-table__label" aria-hidden="true">{c.header}</span>}
                  <div className="ui-table__value">{c.cell(row)}</div>
                </td>
              ))}
              {actions && (
                <td role="cell" className="ui-table__actions">
                  <div className="ui-table__actions-inner">{actions(row)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
