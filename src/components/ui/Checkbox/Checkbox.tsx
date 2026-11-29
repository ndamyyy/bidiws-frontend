// ============================================================
// BIDIWS — Checkbox
// Fichier : src/components/ui/Checkbox/Checkbox.tsx
// ============================================================
// Case native, validée avec le formulaire. Pour un effet immédiat : Switch.

import { forwardRef } from "react";
import type { InputHTMLAttributes, ReactNode } from "react";
import "./Checkbox.css";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
}

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(({ label, ...rest }, ref) => (
  <label className="ui-checkbox">
    <input {...rest} ref={ref} type="checkbox" className="ui-checkbox__input" />
    <span>{label}</span>
  </label>
));

Checkbox.displayName = "Checkbox";
