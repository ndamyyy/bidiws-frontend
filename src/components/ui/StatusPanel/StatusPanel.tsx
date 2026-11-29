// ============================================================
// BIDIWS — StatusPanel
// Fichier : src/components/ui/StatusPanel/StatusPanel.tsx
// ============================================================
//
// L'information dominante d'un écran : un état, en grand, puis ce qu'il
// faut en faire. Un seul par écran.
//
//   tone  : donne la couleur ; le titre doit dire l'état en toutes
//           lettres, la couleur n'ajoute rien à elle seule.
//   kicker: contexte au-dessus du titre (« Aujourd'hui »).
//   live  : annonce un changement d'état aux lecteurs d'écran.

import { useId } from "react";
import type { ReactNode } from "react";
import "./StatusPanel.css";

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusPanelProps {
  title: string;
  tone?: StatusTone;
  kicker?: string;
  icon?: ReactNode;
  live?: boolean;
  children?: ReactNode;
}

export function StatusPanel({ title, tone = "neutral", kicker, icon, live = false, children }: StatusPanelProps) {
  const titleId = useId();
  return (
    <section className={`ui-status ui-status--${tone}`} aria-labelledby={titleId}>
      {kicker && <p className="ui-status__kicker">{kicker}</p>}
      <div className="ui-status__heading" aria-live={live ? "polite" : undefined}>
        {icon && <span className="ui-status__icon" aria-hidden="true">{icon}</span>}
        <h2 className="ui-status__title" id={titleId}>{title}</h2>
      </div>
      {children && <div className="ui-status__body">{children}</div>}
    </section>
  );
}
