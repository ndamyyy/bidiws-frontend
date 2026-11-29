// ============================================================
// BIDIWS — HabitantHomePage
// Fichier : src/pages/habitant/HabitantHomePage/HabitantHomePage.tsx
// ============================================================
//
// « Quand sortir mes bacs ? » La réponse vient du calendrier récurrent
// (une prévision). Un état d'AUJOURD'HUI n'apparaît que si un horodatage
// le prouve : le backend ne permet pas à l'habitant de lire la date des
// tournées.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { useResidencesHabitant } from "../../../hooks/useResidences";
import { useCalendrierCollecte, useTypesCollecte } from "../../../hooks/useCalendrierCollecte";
import { useArretsSuivis } from "../../../hooks/usePassages";
import { passagesDuJour, type Passage } from "../../../utils/passages";
import { decrirePassage } from "../../../utils/etatPassage";
import { libelleJour, prochainesCollectes, type CollectePrevue } from "../../../utils/prochainesCollectes";
import { dateDuJourISO, formatHeure } from "../../../utils/dates";
import { reessayer } from "../../../utils/reessayer";
import { ActionBar } from "../../../components/ui/ActionBar/ActionBar";
import { Button } from "../../../components/ui/Button/Button";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { LastChecked } from "../../../components/ui/LastChecked/LastChecked";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StatusPanel } from "../../../components/ui/StatusPanel/StatusPanel";
import { TypeCollecteIcon } from "../../../components/ui/TypeCollecteIcon/TypeCollecteIcon";
import SignalementForm from "../../../components/SignalementForm/SignalementForm";
import type { TypeCollecte } from "../../../types";
import "./HabitantHomePage.css";

export default function HabitantHomePage() {
  const { utilisateur } = useAuth();
  const navigate = useNavigate();
  const [signalementOuvert, setSignalementOuvert] = useState(false);

  const requeteResidences = useResidencesHabitant(utilisateur?.id);
  const lien = requeteResidences.data?.[0];
  const requeteArrets = useArretsSuivis(lien?.residenceId);
  const requeteCalendrier = useCalendrierCollecte(lien?.residenceId);
  const requeteTypes = useTypesCollecte();

  if (requeteResidences.isLoading || requeteArrets.isLoading || requeteCalendrier.isLoading || requeteTypes.isLoading) {
    return <LoadingState layout="page" label="Chargement de vos collectes…" />;
  }

  if (requeteResidences.isLoadingError || requeteCalendrier.isLoadingError) {
    return (
      <div className="accueil">
        <PageHeader title="Mes collectes" />
        <ErrorState
          message="Impossible de charger vos informations de collecte."
          onRetry={() => reessayer(requeteResidences, requeteCalendrier, requeteArrets)}
        />
      </div>
    );
  }

  if (!lien) {
    return (
      <div className="accueil">
        <PageHeader title="Mes collectes" />
        <EmptyState
          title="Votre compte n'est pas encore rattaché à une résidence."
          description="Contactez votre syndic ou l'administrateur."
        />
      </div>
    );
  }

  // Sans lecture des tournées, seuls les horodatages datent un passage.
  const passage: Passage | undefined = passagesDuJour(requeteArrets.data ?? [], new Map(), dateDuJourISO())[0];
  const prevues = prochainesCollectes(requeteCalendrier.data ?? []);
  const prochaines = prevues.filter((c) => c.dansJours === prevues[0].dansJours);

  return (
    <div className="accueil">
      <PageHeader title="Mes collectes" subtitle={lien.residenceNom} />

      {requeteArrets.isLoadingError && (
        <ErrorState
          message="Impossible de vérifier le passage d'aujourd'hui."
          onRetry={() => reessayer(requeteArrets)}
        />
      )}
      {passage && <PassageDuJour passage={passage} />}
      {!requeteArrets.isLoadingError && (
        <LastChecked at={requeteArrets.dataUpdatedAt} failed={requeteArrets.isRefetchError} />
      )}

      <section className="accueil__prochaine" aria-labelledby="prochaine-collecte">
        <h2 className="accueil__repere" id="prochaine-collecte">Prochaine collecte prévue</h2>
        {prochaines.length === 0 ? (
          <EmptyState title="Aucune collecte programmée pour votre résidence." />
        ) : (
          <ProchaineCollecte
            collectes={prochaines}
            types={requeteTypes.data}
            passageConfirmeAujourdhui={passage?.arret.statut === "COLLECTE_CONFIRMEE"}
          />
        )}
        <Button variant="ghost" onClick={() => navigate("/habitant/calendrier")}>
          Voir le calendrier
        </Button>
      </section>

      <ActionBar>
        <Button size="lg" fullWidth onClick={() => setSignalementOuvert(true)}>
          Signaler un problème
        </Button>
      </ActionBar>

      {signalementOuvert && (
        <SignalementForm residenceId={lien.residenceId} onClose={() => setSignalementOuvert(false)} />
      )}
    </div>
  );
}

function PassageDuJour({ passage: { arret } }: { passage: Passage }) {
  const etat = decrirePassage(arret.statut, "habitant");
  return (
    <StatusPanel kicker="Aujourd'hui" title={etat.titre} tone={etat.tone} live>
      <p className="accueil__consigne">{etat.consigne}</p>
      {arret.statut === "COLLECTE_CONFIRMEE" && arret.heureCollecte && (
        <p>Confirmée à {formatHeure(arret.heureCollecte)}.</p>
      )}
      {arret.statut === "EN_APPROCHE" && arret.heureApproche && (
        <p>Approche signalée à {formatHeure(arret.heureApproche)}.</p>
      )}
    </StatusPanel>
  );
}

const consigneDeSortie = (collecte: CollectePrevue, passageConfirmeAujourdhui: boolean): string => {
  // Pas de « sortez vos bacs » quand un passage est déjà confirmé ce jour.
  if (collecte.dansJours === 0 && passageConfirmeAujourdhui) return "Un passage a déjà été confirmé aujourd'hui.";
  if (collecte.heureDepassee) return "L'heure prévue est dépassée et aucun passage n'est confirmé.";
  return collecte.heure
    ? `Sortez vos bacs avant le passage, prévu vers ${collecte.heure}.`
    : "Sortez vos bacs avant le passage.";
};

function ProchaineCollecte({
  collectes, types, passageConfirmeAujourdhui,
}: {
  collectes: CollectePrevue[];
  types?: TypeCollecte[];
  passageConfirmeAujourdhui: boolean;
}) {
  return (
    <>
      <p className="accueil__jour">{libelleJour(collectes[0])}</p>
      <ul className="accueil__types">
        {collectes.map((c) => (
          <li key={c.entree.id} className="accueil__type">
            <TypeCollecteIcon code={types?.find((t) => t.id === c.entree.typeCollecteId)?.code} size={28} />
            <span>
              <strong>{c.entree.typeCollecteLibelle}</strong>
              <span className="accueil__heure">{c.heure ? `Vers ${c.heure}` : "Heure non communiquée"}</span>
            </span>
          </li>
        ))}
      </ul>
      {/* La plus tôt du jour fixe l'heure limite de sortie. */}
      <p className="accueil__consigne">{consigneDeSortie(collectes.find((c) => c.heure) ?? collectes[0], passageConfirmeAujourdhui)}</p>
      <p className="accueil__source">D'après le calendrier habituel de votre résidence.</p>
    </>
  );
}
