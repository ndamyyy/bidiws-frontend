// ============================================================
// BIDIWS — HabitantHistoriquePage
// Fichier : src/pages/habitant/HabitantHistoriquePage/HabitantHistoriquePage.tsx
// Passages datés de la résidence. L'habitant ne peut pas lire les
// tournées : seuls les horodatages d'approche et de collecte datent un
// arrêt ; les autres sont rangés à part.
// ============================================================

import { useAuth } from "../../../hooks/useAuth";
import { useResidencesHabitant } from "../../../hooks/useResidences";
import { useArretsByResidence } from "../../../hooks/useArrets";
import { historiquePassages } from "../../../utils/passages";
import { dateDuJourISO } from "../../../utils/dates";
import { reessayer } from "../../../utils/reessayer";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { HistoriquePassages } from "../../../components/HistoriquePassages/HistoriquePassages";

export default function HabitantHistoriquePage() {
  const { utilisateur } = useAuth();

  const requeteResidences = useResidencesHabitant(utilisateur?.id);
  const lien = requeteResidences.data?.[0];
  const requeteArrets = useArretsByResidence(lien?.residenceId);

  if (requeteResidences.isLoading || requeteArrets.isLoading) {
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

  if (!lien) {
    return (
      <>
        <PageHeader title="Historique" />
        <EmptyState
          title="Votre compte n'est pas encore rattaché à une résidence."
          description="Contactez votre syndic ou l'administrateur."
        />
      </>
    );
  }

  const { dates, sansDate } = historiquePassages(requeteArrets.data ?? [], new Map(), dateDuJourISO());

  return (
    <div className="historique">
      <PageHeader title="Historique" subtitle={lien.residenceNom} />
      {dates.length === 0 && sansDate.length === 0 ? (
        <EmptyState title="Aucun passage enregistré pour le moment." />
      ) : (
        <HistoriquePassages dates={dates} sansDate={sansDate} />
      )}
    </div>
  );
}
