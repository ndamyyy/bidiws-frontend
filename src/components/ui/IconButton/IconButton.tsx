// ============================================================
// BIDIWS — IconButton
// Fichier : src/components/ui/IconButton/IconButton.tsx
// ============================================================
//
// Bouton réduit à une icône. `label` est obligatoire : il devient le nom
// lu par les lecteurs d'écran et l'infobulle. Il décrit l'action ET sa
// cible quand il y en a plusieurs (« Désactiver le conteneur C-12 »,
// pas « Désactiver »).
//
// À réserver aux icônes universelles (fermer, menu, thème, afficher) ou
// aux actions répétées à côté d'un libellé qui les explique. Dans le
// doute, un <Button> avec du texte.
//
//   tone="neutral" (défaut) : action courante.
//   tone="danger"           : action destructive (voir Button.tsx).
//
// Tailles : celles de Button. Bascule : passer aria-pressed ; section
// dépliable : passer aria-expanded.

import { forwardRef } from "react";
import type { ReactNode } from "react";
import { Button, type ButtonBaseProps } from "../Button/Button";

export interface IconButtonProps extends Omit<ButtonBaseProps, "fullWidth" | "title"> {
  label: string;
  icon: ReactNode;
  tone?: "neutral" | "danger";
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ label, icon, tone = "neutral", ...rest }, ref) => (
    <Button
      {...rest}
      ref={ref}
      variant={tone === "danger" ? "danger" : "icon"}
      icon={icon}
      aria-label={label}
      title={label}
    />
  )
);

IconButton.displayName = "IconButton";
