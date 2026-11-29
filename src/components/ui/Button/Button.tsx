// ============================================================
// BIDIWS — Button
// Fichier : src/components/ui/Button/Button.tsx
// ============================================================
//
// ── RÈGLE : UNE ACTION PRIMAIRE PAR ZONE ──
// Une « zone » est ce que l'œil traite d'un bloc : l'en-tête d'une page,
// une fenêtre, un formulaire, une carte ou une ligne de liste. Chacune
// a AU PLUS un bouton `primary` : l'action que l'utilisateur est venu
// faire. Deux primaires côte à côte ne désignent plus rien. Si deux
// actions semblent aussi importantes, l'une est `secondary`, ou la zone
// doit être découpée.
//
// ── Quelle variante ? ──
//   primary   : l'action qui fait avancer la tâche (Valider, Démarrer,
//               Créer, Envoyer, Enregistrer).
//   secondary : action utile mais pas principale, y compris « Annuler »
//               et « Réessayer ».
//   ghost     : action discrète ou répétée dans une liste, ou lien
//               d'action (Modifier, Fermer, Voir le détail).
//   danger    : action destructive ou irréversible UNIQUEMENT
//               (Désactiver, Supprimer, Retirer). Jamais pour attirer
//               l'attention ; signaler un problème n'est pas destructif.
//               Toujours séparée de la primaire et confirmée (useConfirm).
//   icon      : bouton sans texte, à l'icône universelle (fermer, menu,
//               thème). Préférer <IconButton>, qui impose un libellé.
//               Si l'icône peut prêter à confusion, écrire le texte.
//
// ── Quelle taille ? ──
//   sm (36px) : tableaux et listes denses, au pointeur. Au doigt et
//               sous 768px, elle passe à 44px.
//   md (44px) : taille par défaut, formulaires et fenêtres.
//   lg (56px) : l'action principale d'un écran de terrain (chauffeur,
//               gardien, habitant), visée d'une seule main.
//
// ── Ordre dans un groupe annuler / confirmer ──
// Annuler d'abord (à gauche), la confirmation ensuite (à droite).
//
// type="button" par défaut : un bouton ne soumet un formulaire que si
// on le demande avec type="submit".

import { forwardRef } from "react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Spinner } from "../Spinner/Spinner";
import "./Button.css";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "icon";
/** Variantes qui portent un texte visible. */
export type TextButtonVariant = Exclude<ButtonVariant, "icon">;
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonBaseProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> {
  size?: ButtonSize;
  /** Remplace l'icône par un indicateur, désactive le bouton (pas de
   * double envoi) et pose aria-busy. Le libellé reste en place. */
  loading?: boolean;
  fullWidth?: boolean;
}

type ButtonWithText = ButtonBaseProps & {
  variant?: TextButtonVariant;
  /** Icône avant le texte, décorative. */
  icon?: ReactNode;
  children: Exclude<ReactNode, null | undefined>;
  /** À n'utiliser que pour préciser un texte ambigu ; il doit alors
   * contenir le texte visible (commande vocale). */
  "aria-label"?: string;
};

// Sans texte, le nom accessible et l'icône sont obligatoires.
type ButtonIconOnly = ButtonBaseProps & {
  variant?: ButtonVariant;
  icon: ReactNode;
  children?: never;
  "aria-label": string;
};

export type ButtonProps = ButtonWithText | ButtonIconOnly;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      icon,
      fullWidth = false,
      disabled,
      type = "button",
      className = "",
      children,
      ...rest
    },
    ref
  ) => {
    const sansTexte = children === undefined || children === null || children === false || children === "";
    const classes = [
      "ui-btn",
      `ui-btn--${variant}`,
      `ui-btn--${size}`,
      sansTexte ? "ui-btn--icon-only" : "",
      fullWidth ? "ui-btn--full" : "",
      loading ? "ui-btn--loading" : "",
      className,
    ].filter(Boolean).join(" ");

    return (
      <button
        {...rest}
        ref={ref}
        type={type}
        className={classes}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
      >
        {loading ? (
          <Spinner size="sm" decorative className="ui-btn__spinner" />
        ) : (
          icon && <span className="ui-btn__icon" aria-hidden="true">{icon}</span>
        )}
        {!sansTexte && <span className="ui-btn__label">{children}</span>}
      </button>
    );
  }
);

Button.displayName = "Button";
