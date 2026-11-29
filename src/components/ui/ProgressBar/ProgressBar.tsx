// ============================================================
// BIDIWS — ProgressBar
// Fichier : src/components/ui/ProgressBar/ProgressBar.tsx
// ============================================================
//
// Avancement compté (arrêts traités, éléments envoyés). Repose sur
// l'élément natif <progress> : valeur annoncée par le navigateur, aucun
// style en ligne. `label` est visible ET sert de nom : il doit dire ce
// que l'on compte (« 3 arrêts traités sur 8 »).

import { useId } from "react";
import "./ProgressBar.css";

export interface ProgressBarProps {
  value: number;
  max: number;
  label: string;
}

export function ProgressBar({ value, max, label }: ProgressBarProps) {
  const labelId = useId();
  // max=0 rendrait <progress> invalide ; la barre reste alors vide.
  const borne = Math.max(max, 1);

  return (
    <div className="ui-progress">
      <span className="ui-progress__label" id={labelId}>{label}</span>
      <progress
        className="ui-progress__bar"
        value={Math.min(Math.max(value, 0), borne)}
        max={borne}
        aria-labelledby={labelId}
      />
    </div>
  );
}
