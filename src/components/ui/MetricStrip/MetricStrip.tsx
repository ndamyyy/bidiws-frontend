// ============================================================
// BIDIWS — MetricStrip
// Fichier : src/components/ui/MetricStrip/MetricStrip.tsx
// ============================================================
//
// Quelques chiffres de contexte sur une ligne, sans cartes : ils
// accompagnent la liste des points à traiter, ils ne la remplacent pas.
// value undefined = indisponible (chargement, erreur ou droits), affiché
// « — » : jamais 0.

import "./MetricStrip.css";

export interface Metric {
  label: string;
  value: number | string | undefined;
}

export function MetricStrip({ label, metrics }: { label: string; metrics: Metric[] }) {
  return (
    <dl className="ui-metrics" aria-label={label}>
      {metrics.map((m) => (
        <div key={m.label} className="ui-metrics__item">
          <dt className="ui-metrics__label">{m.label}</dt>
          <dd className="ui-metrics__value">
            {m.value === undefined
              ? <><span aria-hidden="true">—</span><span className="sr-only">indisponible</span></>
              : m.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
