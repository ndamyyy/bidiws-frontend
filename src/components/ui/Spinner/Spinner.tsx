// ============================================================
// BIDIWS — Spinner
// Fichier : src/components/ui/Spinner/Spinner.tsx
// ============================================================
//
// L'anneau seul, dimensionnable. Pour annoncer un chargement avec un
// texte, utiliser LoadingState ; pour un bouton, sa prop `loading`.

import type { HTMLAttributes } from "react";
import "./Spinner.css";

export type SpinnerSize = "sm" | "md" | "lg";

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement> {
  size?: SpinnerSize;
  /** Purement visuel : à utiliser quand le parent annonce déjà le
   * chargement (Button avec aria-busy, LoadingState). */
  decorative?: boolean;
}

export function Spinner({ size = "md", decorative = false, className = "", ...rest }: SpinnerProps) {
  const classes = ["ui-spinner", `ui-spinner--${size}`, className].filter(Boolean).join(" ");
  const annonce = decorative
    ? ({ "aria-hidden": true } as const)
    : ({ role: "status", "aria-label": "Chargement" } as const);
  return <span className={classes} {...annonce} {...rest} />;
}
