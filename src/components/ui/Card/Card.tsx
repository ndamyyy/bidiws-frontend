// ============================================================
// BIDIWS — Card
// Fichier : src/components/ui/Card/Card.tsx
// ============================================================
//
// Le seul conteneur en carte : une surface bordée qui regroupe un bloc
// (formulaire, panneau). Elle n'est pas cliquable et ne réagit pas au
// survol : une action passe par un bouton à l'intérieur.
//
// Autres responsabilités, à ne pas refaire avec Card :
//   état dominant d'un écran → StatusPanel ;
//   suite d'éléments         → List ; données en colonnes → DataTable ;
//   chiffres clés            → MetricStrip.

import type { HTMLAttributes, ReactNode } from "react";
import "./Card.css";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ className = "", children, ...rest }: CardProps) {
  return (
    <div className={["ui-card", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </div>
  );
}
