// ============================================================
// BIDIWS — Switch
// Fichier : src/components/ui/Switch/Switch.tsx
// ============================================================
//
// Interrupteur à effet immédiat. `label` est le nom annoncé ; l'état
// vient de aria-checked. Le texte visible qui explique l'effet se relie
// par `describedBy`. Pour un choix validé plus tard, une case à cocher.

import "./Switch.css";

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  describedBy?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, describedBy, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      className="ui-switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span className="ui-switch__track" aria-hidden="true">
        <span className="ui-switch__thumb" />
      </span>
    </button>
  );
}
