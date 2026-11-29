// ============================================================
// BIDIWS — DashboardPage (Syndic)
// Fichier : src/pages/syndic/DashboardPage/DashboardPage.tsx
// ============================================================
// Pilotage : ce qui demande une intervention aujourd'hui, puis les
// tournées. Aussi ouvert à la mairie, au bailleur et à l'admin.

import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { useNotifications } from "../../../hooks/useNotifications";
import { useSuiviDuJour } from "../../../hooks/useSuiviDuJour";
import { dateDuJourISO, formatDate, FORMAT_DATE_LONGUE } from "../../../utils/dates";
import { Button } from "../../../components/ui/Button/Button";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { TableauDeBordDuJour } from "../../../components/pilotage/TableauDeBordDuJour";

export default function DashboardPage() {
  const { utilisateur } = useAuth();
  const navigate = useNavigate();
  const suivi = useSuiviDuJour(utilisateur?.role);
  const { nonLuesCount, chargement, erreurChargement, recharger } = useNotifications();

  return (
    <div className="pilotage">
      <PageHeader
        title="Tableau de bord"
        subtitle={formatDate(dateDuJourISO(), FORMAT_DATE_LONGUE)}
        actions={suivi.perimetre !== "indisponible" && (
          <Button onClick={() => navigate("/syndic/tournees")}>Ouvrir le suivi des tournées</Button>
        )}
      />

      <TableauDeBordDuJour
        role={utilisateur?.role}
        suivi={suivi}
        routes={{
          tournees: "/syndic/tournees",
          // La page de traitement des signalements est réservée à l'admin.
          signalements: utilisateur?.role === "ADMIN" ? "/admin/signalements" : undefined,
        }}
      />

      <section className="pilotage__section">
        {erreurChargement ? (
          <ErrorState message="Impossible de charger vos notifications." onRetry={recharger} />
        ) : (
          <Button variant="ghost" onClick={() => navigate("/syndic/notifications")}>
            {chargement
              ? "Voir les notifications"
              : nonLuesCount > 0
              ? `Voir les notifications (${nonLuesCount} non lue${nonLuesCount > 1 ? "s" : ""})`
              : "Voir les notifications"}
          </Button>
        )}
      </section>
    </div>
  );
}
