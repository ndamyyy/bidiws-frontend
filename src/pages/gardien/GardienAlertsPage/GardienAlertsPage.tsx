// ============================================================
// BIDIWS — GardienAlertsPage
// Fichier : src/pages/gardien/GardienAlertsPage/GardienAlertsPage.tsx
// Toutes les notifications du gardien (l'accueil n'en montre qu'un
// aperçu).
// ============================================================

import { useState } from "react";
import { useNotifications } from "../../../hooks/useNotifications";
import { useToast } from "../../../hooks/useToast";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { formatDateHeure } from "../../../utils/dates";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterGroup } from "../../../components/ui/FilterGroup/FilterGroup";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import "./GardienAlertsPage.css";

type Filtre = "TOUTES" | "NON_LUES" | "LUES";

const VIDE: Record<Filtre, string> = {
  TOUTES: "Aucune alerte pour le moment.",
  NON_LUES: "Aucune alerte non lue.",
  LUES: "Aucune alerte lue.",
};

export default function GardienAlertsPage() {
  const { notifications, nonLuesCount, marquerLue, marquerToutesLues,
    chargement, erreurChargement, recharger } = useNotifications();
  const toast = useToast();
  const [filtre, setFiltre] = useState<Filtre>("TOUTES");
  const [toutEnCours, setToutEnCours] = useState(false);
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());

  const lire = async (id: number): Promise<void> => {
    setEnCours((avant) => new Set(avant).add(id));
    try {
      await marquerLue(id);
    } catch (e) {
      console.error("BIDIWS — Erreur marquerLue", e);
      toast.error(extractErrorMessage(e, "Impossible de marquer l'alerte comme lue."));
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(id);
        return apres;
      });
    }
  };

  const toutLire = async (): Promise<void> => {
    setToutEnCours(true);
    try {
      await marquerToutesLues();
      toast.success("Toutes les alertes sont marquées comme lues.");
    } catch (e) {
      console.error("BIDIWS — Erreur marquerToutesLues", e);
      toast.error(extractErrorMessage(e, "Impossible de marquer les alertes comme lues."));
    } finally {
      setToutEnCours(false);
    }
  };

  const visibles = notifications.filter((n) =>
    filtre === "TOUTES" ? true : filtre === "NON_LUES" ? !n.lu : n.lu);
  const connu = !chargement && !erreurChargement;

  return (
    <div className="gardien-alertes">
      <PageHeader
        title="Mes alertes"
        subtitle={
          !connu ? "Alertes indisponibles pour le moment"
          : nonLuesCount > 0 ? `${nonLuesCount} non lue${nonLuesCount > 1 ? "s" : ""}`
          : "Tout est lu"
        }
        actions={nonLuesCount > 0 && (
          <Button loading={toutEnCours} onClick={() => void toutLire()}>
            Tout marquer comme lu
          </Button>
        )}
      />

      <FilterGroup
        className="gardien-alertes__filtres"
        options={[
          { value: "TOUTES" as const, label: "Toutes" },
          { value: "NON_LUES" as const, label: "Non lues" },
          { value: "LUES" as const, label: "Lues" },
        ]}
        value={filtre}
        onChange={setFiltre}
      />

      {erreurChargement && <ErrorState message="Impossible de charger vos alertes." onRetry={recharger} />}
      {chargement && <LoadingState label="Chargement des alertes…" />}
      {connu && visibles.length === 0 && <EmptyState title={VIDE[filtre]} />}

      {!chargement && visibles.length > 0 && (
        <List label="Alertes">
          {visibles.map((n) => (
            <ListRow
              key={n.id}
              title={n.titre}
              trailing={!n.lu && (
                <>
                  <Badge variant="info" dot>Non lue</Badge>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={enCours.has(n.id)}
                    aria-label={`Marquer comme lue : ${n.titre} (${n.message})`}
                    onClick={() => void lire(n.id)}
                  >
                    Marquer comme lue
                  </Button>
                </>
              )}
            >
              <div>{n.message}</div>
              <div>{formatDateHeure(n.heureEnvoi, undefined, "Date non communiquée")}</div>
            </ListRow>
          ))}
        </List>
      )}
    </div>
  );
}
