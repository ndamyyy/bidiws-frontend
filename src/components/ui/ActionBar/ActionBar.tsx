// ============================================================
// BIDIWS — ActionBar
// Fichier : src/components/ui/ActionBar/ActionBar.tsx
// ============================================================
//
// Porte l'action principale d'un écran de terrain, collée en bas : elle
// reste sous le pouce quelle que soit la longueur de la page. Une seule
// action `primary` (voir Button.tsx), en taille lg. À placer en dernier
// dans la page.
//
// `error` : échec de la dernière action, affiché au-dessus du bouton.

import type { ReactNode } from "react";
import "./ActionBar.css";

export interface ActionBarProps {
  children: ReactNode;
  error?: string;
}

export function ActionBar({ children, error }: ActionBarProps) {
  return (
    <div className="ui-action-bar">
      {error && <p className="ui-action-bar__error" role="alert">{error}</p>}
      {children}
    </div>
  );
}
