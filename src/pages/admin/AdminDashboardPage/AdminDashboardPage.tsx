// ============================================================
// BIDIWS — AdminDashboardPage
// Fichier : src/pages/admin/AdminDashboardPage/AdminDashboardPage.tsx
// Ce qui demande une intervention aujourd'hui, puis les tournées ; le
// parc n'est qu'un rappel en bas de page.
// ============================================================

import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { useSuiviDuJour } from "../../../hooks/useSuiviDuJour";
import { useVilles } from "../../../hooks/useVilles";
import { useCamions } from "../../../hooks/useCamions";
import { useResidences } from "../../../hooks/useResidences";
import { dateDuJourISO, formatDate, FORMAT_DATE_LONGUE } from "../../../utils/dates";
import { reessayer } from "../../../utils/reessayer";
import { Button } from "../../../components/ui/Button/Button";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { MetricStrip } from "../../../components/ui/MetricStrip/MetricStrip";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { TableauDeBordDuJour } from "../../../components/pilotage/TableauDeBordDuJour";

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const { utilisateur } = useAuth();
  const suivi = useSuiviDuJour(utilisateur?.role);

  const requeteVilles = useVilles();
  const requeteCamions = useCamions();
  const requeteResidences = useResidences();
  const parc = [requeteVilles, requeteCamions, requeteResidences];

  return (
    <div className="pilotage">
      <PageHeader
        title="Administration"
        subtitle={formatDate(dateDuJourISO(), FORMAT_DATE_LONGUE)}
        actions={<Button onClick={() => navigate("/admin/tournees")}>Planifier une tournée</Button>}
      />

      <TableauDeBordDuJour
        role={utilisateur?.role}
        suivi={suivi}
        routes={{ tournees: "/syndic/tournees", signalements: "/admin/signalements" }}
      />

      <section className="pilotage__section" aria-labelledby="parc">
        <h2 className="pilotage__titre" id="parc">Données de référence</h2>
        {parc.some((q) => q.isLoadingError) && (
          <ErrorState
            message="Certains totaux n'ont pas pu être chargés : ils affichent « — »."
            onRetry={() => reessayer(...parc)}
          />
        )}
        <MetricStrip
          label="Données de référence"
          metrics={[
            { label: "Villes", value: requeteVilles.data?.length },
            { label: "Camions", value: requeteCamions.data?.length },
            { label: "Résidences", value: requeteResidences.data?.length },
          ]}
        />
      </section>
    </div>
  );
}
