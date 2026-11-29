// ============================================================
// BIDIWS — ChauffeurGpsPage (« Trajet »)
// Fichier : src/pages/chauffeur/ChauffeurGpsPage/ChauffeurGpsPage.tsx
// Consultation du trajet de la tournée, dans l'ordre. Aucune carte (pas
// de librairie cartographique) et aucune géolocalisation : les actions et
// le partage de position vivent sur « Ma tournée ». La route garde son
// adresse /chauffeur/gps pour ne pas casser les liens existants.
// ============================================================

import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { useMaTourneeAujourdhui } from "../../../hooks/useTournees";
import { useArretsByTournee } from "../../../hooks/useArrets";
import { useArretsEnFile } from "../../../hooks/useArretsEnFile";
import { choisirTournee } from "../../../utils/choisirTournee";
import { arretsAFaire, estTraite, trierArrets } from "../../../utils/tourneeChauffeur";
import { formatHeure } from "../../../utils/dates";
import { reessayer } from "../../../utils/reessayer";
import { ActionBar } from "../../../components/ui/ActionBar/ActionBar";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./ChauffeurGpsPage.css";

export default function ChauffeurGpsPage() {
  const { utilisateur } = useAuth();
  const navigate = useNavigate();

  const requeteTournees = useMaTourneeAujourdhui(utilisateur?.id);
  const tournee = choisirTournee(requeteTournees.data);
  const requeteArrets = useArretsByTournee(tournee?.id);
  const enFile = useArretsEnFile();

  const ouvrirMaTournee = (
    <ActionBar>
      <Button size="lg" fullWidth onClick={() => navigate("/chauffeur/tournee")}>
        Ouvrir Ma tournée
      </Button>
    </ActionBar>
  );

  if (requeteTournees.isLoading || requeteArrets.isLoading) {
    return <LoadingState layout="page" label="Chargement du trajet…" />;
  }

  if (requeteTournees.isLoadingError || requeteArrets.isLoadingError) {
    return (
      <div className="trajet">
        <PageHeader title="Trajet" />
        <ErrorState
          message="Impossible de charger la tournée."
          onRetry={() => reessayer(requeteTournees, requeteArrets)}
        />
      </div>
    );
  }

  if (!tournee) {
    return (
      <div className="trajet">
        <PageHeader title="Trajet" />
        <EmptyState title="Aucune tournée programmée aujourd'hui." />
        {ouvrirMaTournee}
      </div>
    );
  }

  const arrets = trierArrets(requeteArrets.data ?? []);
  const prochain = tournee.statut === "EN_COURS" || tournee.statut === "PLANIFIEE"
    ? arretsAFaire(arrets, enFile)[0]
    : undefined;

  return (
    <div className="trajet">
      <PageHeader
        title="Trajet"
        subtitle={[tournee.typeCollecteLibelle, tournee.camionImmatriculation, tournee.zoneNom].filter(Boolean).join(" · ")}
        actions={<StatutBadge statut={tournee.statut} />}
      />

      {arrets.length === 0 ? (
        <EmptyState title="Aucun arrêt sur cette tournée." />
      ) : (
        <List label="Trajet de la tournée">
          {arrets.map((a, i) => (
            <ListRow
              key={a.id}
              leading={i + 1}
              title={a.residenceNom}
              current={a.id === prochain?.id}
              trailing={
                enFile.has(a.id) && !estTraite(a.statut)
                  ? <Badge variant="warning" dot>En attente d'envoi</Badge>
                  : <StatutBadge statut={a.statut} />
              }
            >
              {a.id === prochain?.id && <div className="trajet__prochain">Prochain arrêt</div>}
              {a.residenceAdresse && <div>{a.residenceAdresse}</div>}
              {a.heureCollecte && <div>Collecté à {formatHeure(a.heureCollecte)}</div>}
              {!a.heureCollecte && a.heureEstimee && <div>Estimé à {formatHeure(a.heureEstimee)}</div>}
            </ListRow>
          ))}
        </List>
      )}

      <p className="trajet__note">
        Le partage de position se fait depuis « Ma tournée », pendant une tournée
        en cours et tant que cet écran-là reste ouvert.
      </p>
      {ouvrirMaTournee}
    </div>
  );
}
