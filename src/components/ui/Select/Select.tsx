// ============================================================
// BIDIWS — Select
// Fichier : src/components/ui/Select/Select.tsx
// ============================================================
//
// Liste déroulante native (la meilleure sur mobile). Même habillage
// qu'Input, via FormField. Label optionnel : sans lui, passer un
// aria-label.

import { forwardRef } from "react";
import type { SelectHTMLAttributes } from "react";
import { FormField } from "../FormField/FormField";
import "./Select.css";

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  /** Ce qu'il faut savoir avant de choisir. */
  hint?: string;
  /** Message d'erreur : marque le champ invalide et s'y relie. */
  error?: string;
  options: SelectOption[];
  /** Option grisée en tête, ex. "Sélectionner..." — reprend le
   * placeholder répété partout (value="" désactivé par la validation
   * du formulaire, pas par l'attribut disabled sur l'<option>, pour
   * rester cohérent avec l'existant qui ne le fait pas non plus). */
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    { label, hint, error, options, placeholder, id, className = "", ...rest },
    ref
  ) => (
    <FormField
      label={label}
      hint={hint}
      error={error}
      id={id}
      describedBy={rest["aria-describedby"]}
    >
      {(control) => (
        <select
          {...rest}
          ref={ref}
          id={control.id}
          aria-describedby={control["aria-describedby"]}
          aria-invalid={control["aria-invalid"] ?? rest["aria-invalid"]}
          className={["ui-control ui-select", error ? "ui-select--error" : "", className].filter(Boolean).join(" ")}
        >
          {placeholder && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  )
);

Select.displayName = "Select";
