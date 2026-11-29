// ============================================================
// BIDIWS — Input
// Fichier : src/components/ui/Input/Input.tsx
// ============================================================
//
// Champ de saisie sur une ligne. Libellé, aide et erreur viennent de
// FormField, qui les relie au champ. Label optionnel : sans lui, passer
// un aria-label.

import { forwardRef } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import { FormField } from "../FormField/FormField";
import "./Input.css";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** Ce qu'il faut savoir avant de saisir. */
  hint?: string;
  /** Message d'erreur : marque le champ invalide et s'y relie. */
  error?: string;
  /** Icône ou bouton en overlay à droite du champ (ex. afficher/masquer
   *  le mot de passe). Sans cette prop, le DOM rendu est inchangé. */
  trailingIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { label, hint, error, trailingIcon, id, required, className = "", ...rest },
    ref
  ) => (
    <FormField
      label={label}
      hint={hint}
      error={error}
      id={id}
      describedBy={rest["aria-describedby"]}
    >
      {(control) => {
        const field = (
          <input
            {...rest}
            ref={ref}
            id={control.id}
            required={required}
            aria-describedby={control["aria-describedby"]}
            aria-invalid={control["aria-invalid"] ?? rest["aria-invalid"]}
            className={["ui-control ui-input", error ? "ui-input--error" : "", trailingIcon ? "ui-input--with-trailing" : "", className].filter(Boolean).join(" ")}
          />
        );
        return trailingIcon ? (
          <div className="ui-field__control">
            {field}
            <span className="ui-field__trailing">{trailingIcon}</span>
          </div>
        ) : (
          field
        );
      }}
    </FormField>
  )
);

Input.displayName = "Input";
