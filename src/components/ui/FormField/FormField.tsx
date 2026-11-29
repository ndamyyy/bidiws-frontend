// ============================================================
// BIDIWS — FormField
// Fichier : src/components/ui/FormField/FormField.tsx
// ============================================================
//
// Habillage commun d'un champ : libellé, aide, erreur, et leur liaison
// avec le contrôle. Input et Select s'appuient dessus ; pour tout autre
// contrôle (textarea, groupe particulier), l'utiliser directement en
// étalant `control` sur l'élément :
//
//   <FormField label="Description" hint="500 caractères au plus" error={erreur}>
//     {(control) => <textarea {...control} value={v} onChange={…} />}
//   </FormField>
//
//   label : toujours le fournir. Sans libellé visible, le contrôle doit
//           recevoir un aria-label. Un placeholder n'est pas un libellé.
//   hint  : ce qu'il faut savoir AVANT de saisir.
//   error : ce qui est à corriger ; il est annoncé et relié au champ.

import { useId } from "react";
import type { ReactNode } from "react";
import "./FormField.css";

export interface FormFieldControlProps {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  "aria-required"?: true;
}

export interface FormFieldProps {
  label?: string;
  hint?: string;
  error?: string;
  /** Affiche le repère « * » et pose aria-required. */
  required?: boolean;
  /** Identifiant du contrôle ; généré s'il est absent. */
  id?: string;
  /** Descriptions déjà reliées au contrôle, à conserver. */
  describedBy?: string;
  children: (control: FormFieldControlProps) => ReactNode;
}

export function FormField({ label, hint, error, required, id, describedBy, children }: FormFieldProps) {
  const generatedId = useId();
  const controlId = id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const descriptions = [describedBy, hintId, errorId].filter(Boolean).join(" ");

  return (
    <div className="ui-field">
      {label && (
        <label className="ui-field__label" htmlFor={controlId}>
          {label}
          {required && <span className="ui-field__required" aria-hidden="true"> *</span>}
        </label>
      )}
      {children({
        id: controlId,
        "aria-describedby": descriptions || undefined,
        "aria-invalid": error ? true : undefined,
        "aria-required": required ? true : undefined,
      })}
      {hint && <div className="ui-field__hint" id={hintId}>{hint}</div>}
      {/* Région toujours présente : un message qui apparaît est annoncé. */}
      <div aria-live="polite">
        {error && <div className="ui-field__error" id={errorId}>{error}</div>}
      </div>
    </div>
  );
}
