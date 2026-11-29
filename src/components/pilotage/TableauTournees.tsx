// ============================================================
// BIDIWS — Tableau des tournées (progression et exceptions)
// Fichier : src/components/pilotage/TableauTournees.tsx
// ============================================================

import type { ReactNode } from "react";
import { Badge } from "../ui/Badge/Badge";
import { DataTable } from "../ui/DataTable/DataTable";
import { ProgressBar } from "../ui/ProgressBar/ProgressBar";
import { StatutBadge } from "../ui/StatutBadge/StatutBadge";
import { anomaliesTournee, avancement, type SuiviTournee } from "../../utils/surveillance";
import "./pilotage.css";

export function BadgesAnomalies({ suivi }: { suivi: SuiviTournee }) {
  const anomalies = anomaliesTournee(suivi);
  if (anomalies.length === 0) {
    return <span className="pilotage__calme">{suivi.arrets ? "Aucune" : "Inconnues"}</span>;
  }
  return (
    <span className="pilotage__badges">
      {anomalies.map((a) => (
        <Badge key={a.libelle} variant={a.gravite === "critique" ? "danger" : "warning"} dot>
          {a.libelle}
        </Badge>
      ))}
    </span>
  );
}

export function TableauTournees({
  suivis, actions,
}: {
  suivis: SuiviTournee[];
  actions?: (suivi: SuiviTournee) => ReactNode;
}) {
  return (
    <DataTable
      label="Tournées"
      rows={suivis}
      rowKey={(s) => s.tournee.id}
      actions={actions}
      columns={[
        {
          key: "tournee",
          header: "Tournée",
          cell: ({ tournee: t }) => (
            <>
              {t.typeCollecteLibelle}
              {t.zoneNom && <span className="pilotage__second">{t.zoneNom}</span>}
            </>
          ),
        },
        {
          key: "equipe",
          header: "Équipe",
          cell: ({ tournee: t }) => (
            <>
              {t.chauffeurPrenom} {t.chauffeurNom}
              <span className="pilotage__second">{t.camionImmatriculation}</span>
            </>
          ),
        },
        { key: "statut", header: "Statut", cell: (s) => <StatutBadge statut={s.tournee.statut} /> },
        {
          key: "progression",
          header: "Progression",
          cell: ({ arrets }) => {
            if (!arrets) return <span className="pilotage__calme">Indisponible</span>;
            const a = avancement(arrets);
            return (
              <div className="pilotage__progression">
                <ProgressBar value={a.confirmes} max={a.total} label={`${a.confirmes} sur ${a.total} confirmés`} />
              </div>
            );
          },
        },
        { key: "anomalies", header: "Anomalies", cell: (s) => <BadgesAnomalies suivi={s} /> },
      ]}
    />
  );
}
