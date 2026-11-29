// ============================================================
// BIDIWS — GardienHistoPage
// Fichier : src/pages/gardien/GardienHistoPage/GardienHistoPage.tsx
// Passages passés de la résidence, du plus récent au plus ancien. La date
// vient de la tournée (ou d'un horodatage) ; les passages à venir ne
// sont pas de l'historique.
// ============================================================

import { useAuth } from "../../../hooks/useAuth";
import { useResidencesGardien } from "../../../hooks/useResidences";
import { useArretsByResidence } from "../../../hooks/useArrets";
import { useTourneesParId } from "../../../hooks/usePassages";
import { historiquePassages, jourDeLArret, tourneesADater } from "../../../utils/passages";
import { dateDuJourISO } from "../../../utils/dates";
import { reessayer } from "../../../utils/reessayer";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { HistoriquePassages } from "../../../components/HistoriquePassages/HistoriquePassages";

/** Tournées interrogées au plus pour dater des arrêts sans horodatage. */
export const TOURNEES_HISTORIQUE = 20;

export default function GardienHistoPage() {
  const { utilisateur } = useAuth();

  const requeteResidences = useResidencesGardien(utilisateur?.id);
  const lien = requeteResidences.data?.find((r) => r.principal) ?? requeteResidences.data?.[0];
  const requeteArrets = useArretsByResidence(lien?.residenceId);
  const arrets = requeteArrets.data ?? [];
  const { parId: tournees, requetes: requetesTournees } = useTourneesParId(
    tourneesADater(arrets.filter((a) => jourDeLArret(a) === undefined), TOURNEES_HISTORIQUE)
  );

  if (requeteResidences.isLoading || requeteArrets.isLoading || requetesTournees.some((r) => r.isLoading)) {
    return <LoadingState layout="page" label="Chargement de l'historique…" />;
  }

  if (requeteResidences.isLoadingError || requeteArrets.isLoadingError) {
    return (
      <>
        <PageHeader title="Historique" />
        <ErrorState
          message="Impossible de charger l'historique."
          onRetry={() => reessayer(requeteResidences, requeteArrets)}
        />
      </>
    );
  }

  const { dates, sansDate } = historiquePassages(arrets, tournees, dateDuJourISO());

  return (
    <div className="historique">
      <PageHeader title="Historique" subtitle={lien?.residenceNom ?? "Aucune résidence ne vous est assignée."} />
      {requetesTournees.some((r) => r.isLoadingError) && (
        <ErrorState
          message="Certaines dates n'ont pas pu être vérifiées."
          onRetry={() => reessayer(...requetesTournees)}
        />
      )}
      {dates.length === 0 && sansDate.length === 0 ? (
        <EmptyState title="Aucun passage enregistré pour le moment." />
      ) : (
        <HistoriquePassages dates={dates} sansDate={sansDate} />
      )}
    </div>
  );
}
