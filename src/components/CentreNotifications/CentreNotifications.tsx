// ============================================================
// BIDIWS — CentreNotifications (gardien et pilotage)
// Fichier : src/components/CentreNotifications/CentreNotifications.tsx
// ============================================================
// Liste des notifications de l'utilisateur. Seul le vocabulaire change
// selon l'écran : « alertes » côté gardien.

import { useState } from "react";
import { useNotifications } from "../../hooks/useNotifications";
import { useToast } from "../../hooks/useToast";
import { extractErrorMessage } from "../../utils/extractErrorMessage";
import { formatDateHeure } from "../../utils/dates";
import { Badge } from "../ui/Badge/Badge";
import { Button } from "../ui/Button/Button";
import { EmptyState } from "../ui/EmptyState/EmptyState";
import { ErrorState } from "../ui/ErrorState/ErrorState";
import { FilterGroup } from "../ui/FilterGroup/FilterGroup";
import { List, ListRow } from "../ui/List/List";
import { LoadingState } from "../ui/LoadingState/LoadingState";
import { PageHeader } from "../ui/PageHeader/PageHeader";
import "./CentreNotifications.css";

type Filtre = "TOUTES" | "NON_LUES" | "LUES";

const VOCABULAIRE = {
  alerte: {
    titre: "Mes alertes", liste: "Alertes",
    vide: { TOUTES: "Aucune alerte pour le moment.", NON_LUES: "Aucune alerte non lue.", LUES: "Aucune alerte lue." },
    indisponible: "Alertes indisponibles pour le moment", chargement: "Chargement des alertes…",
    echec: "Impossible de charger vos alertes.", echecUne: "Impossible de marquer l'alerte comme lue.",
    echecToutes: "Impossible de marquer les alertes comme lues.", succesToutes: "Toutes les alertes sont marquées comme lues.",
  },
  notification: {
    titre: "Notifications", liste: "Notifications",
    vide: { TOUTES: "Aucune notification.", NON_LUES: "Aucune notification non lue.", LUES: "Aucune notification lue." },
    indisponible: "Notifications indisponibles pour le moment", chargement: "Chargement des notifications…",
    echec: "Impossible de charger vos notifications.", echecUne: "Impossible de marquer la notification comme lue.",
    echecToutes: "Impossible de marquer les notifications comme lues.", succesToutes: "Toutes les notifications sont marquées comme lues.",
  },
} as const;

export function CentreNotifications({ sorte }: { sorte: keyof typeof VOCABULAIRE }) {
  const mots = VOCABULAIRE[sorte];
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
      toast.error(extractErrorMessage(e, mots.echecUne));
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
      toast.success(mots.succesToutes);
    } catch (e) {
      console.error("BIDIWS — Erreur marquerToutesLues", e);
      toast.error(extractErrorMessage(e, mots.echecToutes));
    } finally {
      setToutEnCours(false);
    }
  };

  const visibles = notifications.filter((n) =>
    filtre === "TOUTES" ? true : filtre === "NON_LUES" ? !n.lu : n.lu);
  const connu = !chargement && !erreurChargement;

  return (
    <div className="centre-notifications">
      <PageHeader
        title={mots.titre}
        subtitle={
          !connu ? mots.indisponible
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
        className="centre-notifications__filtres"
        options={[
          { value: "TOUTES" as const, label: "Toutes" },
          { value: "NON_LUES" as const, label: "Non lues" },
          { value: "LUES" as const, label: "Lues" },
        ]}
        value={filtre}
        onChange={setFiltre}
      />

      {erreurChargement && <ErrorState message={mots.echec} onRetry={recharger} />}
      {chargement && <LoadingState label={mots.chargement} />}
      {connu && visibles.length === 0 && <EmptyState title={mots.vide[filtre]} />}

      {!chargement && visibles.length > 0 && (
        <List label={mots.liste}>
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
