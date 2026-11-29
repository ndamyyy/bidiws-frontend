// ============================================================
// BIDIWS — Disclosure
// Fichier : src/components/ui/Disclosure/Disclosure.tsx
// ============================================================
//
// Contenu secondaire replié. Repose sur <details> : clavier et lecteurs
// d'écran sont gérés par le navigateur. Le résumé doit dire ce que l'on
// trouvera, et combien.

import type { ReactNode } from "react";
import "./Disclosure.css";

export function Disclosure({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className="ui-disclosure">
      <summary className="ui-disclosure__summary">{summary}</summary>
      <div className="ui-disclosure__content">{children}</div>
    </details>
  );
}
