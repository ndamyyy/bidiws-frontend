// ============================================================
// BIDIWS — FormMessage
// Fichier : src/components/ui/FormMessage/FormMessage.tsx
// ============================================================
//
// Résultat d'une ACTION, affiché près du formulaire qui l'a lancée.
// Un échec de CHARGEMENT relève d'ErrorState ; une confirmation hors
// formulaire, d'un toast.
//
//   error   : l'action a échoué ou la saisie est à corriger (annoncé
//             immédiatement).
//   success : l'action a abouti.
//   warning : à savoir avant de continuer.

import type { ReactNode } from "react";
import "./FormMessage.css";

export interface FormMessageProps {
  variant?: "error" | "success" | "warning";
  className?: string;
  children: ReactNode;
}

export function FormMessage({ variant = "error", className = "", children }: FormMessageProps) {
  const classes = ["ui-message", `ui-message--${variant}`, className].filter(Boolean).join(" ");
  return (
    <div className={classes} role={variant === "error" ? "alert" : "status"}>
      {children}
    </div>
  );
}
