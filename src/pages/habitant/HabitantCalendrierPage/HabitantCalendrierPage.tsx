// ============================================================
// BIDIWS — HabitantCalendrierPage
// Fichier : src/pages/habitant/HabitantCalendrierPage/HabitantCalendrierPage.tsx
// Les sept prochains jours d'après le calendrier récurrent, à partir
// d'aujourd'hui. Écran de consultation : aucune action principale.
// ============================================================

import { useAuth } from "../../../hooks/useAuth";
import { useResidencesHabitant } from "../../../hooks/useResidences";
import { useCalendrierCollecte, useTypesCollecte } from "../../../hooks/useCalendrierCollecte";
import { libelleJour, prochainesCollectes, type CollectePrevue } from "../../../utils/prochainesCollectes";
import { reessayer } from "../../../utils/reessayer";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { TypeCollecteIcon } from "../../../components/ui/TypeCollecteIcon/TypeCollecteIcon";
import "./HabitantCalendrierPage.css";

const grouperParJour = (collectes: CollectePrevue[]): CollectePrevue[][] => {
  const jours = new Map<string, CollectePrevue[]>();
  collectes.forEach((c) => jours.set(c.date, [...(jours.get(c.date) ?? []), c]));
  return [...jours.values()];
};

export default function HabitantCalendrierPage() {
  const { utilisateur } = useAuth();

  const requeteResidences = useResidencesHabitant(utilisateur?.id);
  const lien = requeteResidences.data?.[0];
  const requeteCalendrier = useCalendrierCollecte(lien?.residenceId);
  const requeteTypes = useTypesCollecte();

  if (requeteResidences.isLoading || requeteCalendrier.isLoading || requeteTypes.isLoading) {
    return <LoadingState layout="page" label="Chargement du calendrier…" />;
  }

  if (requeteResidences.isLoadingError || requeteCalendrier.isLoadingError) {
    return (
      <div className="calendrier">
        <PageHeader title="Calendrier" />
        <ErrorState
          message="Impossible de charger votre calendrier de collecte."
          onRetry={() => reessayer(requeteResidences, requeteCalendrier)}
        />
      </div>
    );
  }

  if (!lien) {
    return (
      <div className="calendrier">
        <PageHeader title="Calendrier" />
        <EmptyState
          title="Votre compte n'est pas encore rattaché à une résidence."
          description="Contactez votre syndic ou l'administrateur."
        />
      </div>
    );
  }

  const jours = grouperParJour(prochainesCollectes(requeteCalendrier.data ?? []));

  return (
    <div className="calendrier">
      <PageHeader title="Calendrier" subtitle={lien.residenceNom} />
      {jours.length === 0 ? (
        <EmptyState title="Aucun calendrier de collecte renseigné pour votre résidence." />
      ) : (
        <List label="Collectes des sept prochains jours">
          {jours.map((collectes) => (
            <ListRow key={collectes[0].date} title={libelleJour(collectes[0])}>
              {collectes.map((c) => (
                <div key={c.entree.id} className="calendrier__collecte">
                  <TypeCollecteIcon code={requeteTypes.data?.find((t) => t.id === c.entree.typeCollecteId)?.code} size={20} />
                  <span>
                    {c.entree.typeCollecteLibelle} — {c.heure ? `vers ${c.heure}` : "heure non communiquée"}
                  </span>
                </div>
              ))}
            </ListRow>
          ))}
        </List>
      )}
      <p className="calendrier__note">
        Calendrier habituel, répété chaque semaine. Les jours fériés et les changements
        exceptionnels n'y figurent pas.
      </p>
    </div>
  );
}
