// ============================================================
// BIDIWS — GardienHomePage
// Fichier : src/pages/gardien/GardienHomePage/GardienHomePage.tsx
// ============================================================
//
// Une question : où en est la collecte d'AUJOURD'HUI, et que faire ? Le
// passage n'est « du jour » que si la date de sa tournée (ou un
// horodatage) le prouve — voir utils/passages.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { useNotifications } from "../../../hooks/useNotifications";
import { useResidencesGardien } from "../../../hooks/useResidences";
import { useCalendrierCollecte } from "../../../hooks/useCalendrierCollecte";
import { useArretsSuivis, useTourneesParId } from "../../../hooks/usePassages";
import { passagesDuJour, tourneesADater, type Passage } from "../../../utils/passages";
import { decrirePassage } from "../../../utils/etatPassage";
import { libelleJour, prochainesCollectes } from "../../../utils/prochainesCollectes";
import { dateDuJourISO, formatDateHeure, formatHeure } from "../../../utils/dates";
import { reessayer } from "../../../utils/reessayer";
import { ActionBar } from "../../../components/ui/ActionBar/ActionBar";
import { Button } from "../../../components/ui/Button/Button";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { LastChecked } from "../../../components/ui/LastChecked/LastChecked";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StatusPanel } from "../../../components/ui/StatusPanel/StatusPanel";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import SignalementForm from "../../../components/SignalementForm/SignalementForm";
import type { CalendrierCollecte } from "../../../types";
import "./GardienHomePage.css";

/** Tournées interrogées au plus pour retrouver le passage du jour. */
export const TOURNEES_INTERROGEES = 8;

const ALERTES_APERCU = 3;

export default function GardienHomePage() {
  const { utilisateur } = useAuth();
  const navigate = useNavigate();
  const { notifications, chargement: chargementAlertes, erreurChargement: erreurAlertes,
    recharger: rechargerAlertes } = useNotifications();
  const [signalementOuvert, setSignalementOuvert] = useState(false);

  const requeteResidences = useResidencesGardien(utilisateur?.id);
  const lien = requeteResidences.data?.find((r) => r.principal) ?? requeteResidences.data?.[0];
  const residenceId = lien?.residenceId;

  const requeteArrets = useArretsSuivis(residenceId);
  const requeteCalendrier = useCalendrierCollecte(residenceId);
  const { parId: tournees, requetes: requetesTournees } = useTourneesParId(
    tourneesADater(requeteArrets.data ?? [], TOURNEES_INTERROGEES),
    { suivi: true }
  );

  if (requeteResidences.isLoading || requeteArrets.isLoading || requetesTournees.some((r) => r.isLoading)) {
    return <LoadingState layout="page" label="Vérification du passage du jour…" />;
  }

  if (requeteResidences.isLoadingError || requeteArrets.isLoadingError) {
    return (
      <div className="gardien">
        <PageHeader title="Ma résidence" />
        <ErrorState
          message="Impossible de charger les informations de votre résidence."
          onRetry={() => reessayer(requeteResidences, requeteArrets)}
        />
      </div>
    );
  }

  const aujourdhui = dateDuJourISO();
  const duJour = passagesDuJour(requeteArrets.data ?? [], tournees, aujourdhui);
  const [principal, ...autres] = duJour;
  // Une tournée illisible peut cacher le passage du jour.
  const verificationIncomplete = requetesTournees.some((r) => r.isLoadingError);
  const alertes = notifications.filter((n) => n.residenceId === residenceId).slice(0, ALERTES_APERCU);
  const actualisationEnEchec = requeteArrets.isRefetchError || requetesTournees.some((r) => r.isRefetchError);

  return (
    <div className="gardien">
      <PageHeader
        title="Ma résidence"
        subtitle={lien?.residenceNom ?? "Aucune résidence ne vous est assignée."}
      />

      {lien && verificationIncomplete && (
        <ErrorState
          message="Impossible de vérifier tous les passages d'aujourd'hui."
          onRetry={() => reessayer(...requetesTournees)}
        />
      )}

      {lien && principal && <PassagePrincipal passage={principal} calendrier={requeteCalendrier.data} />}

      {lien && !principal && !verificationIncomplete && (
        <AucunPassage calendrier={requeteCalendrier.data} calendrierIndisponible={requeteCalendrier.isLoadingError} />
      )}

      {lien && <LastChecked at={requeteArrets.dataUpdatedAt} failed={actualisationEnEchec} />}

      {autres.length > 0 && (
        <section className="gardien__section">
          <h2 className="gardien__titre-section">Autres passages aujourd'hui</h2>
          <List label="Autres passages aujourd'hui">
            {autres.map(({ arret, tournee }) => (
              <ListRow
                key={arret.id}
                title={tournee?.typeCollecteLibelle ?? "Collecte"}
                trailing={<StatutBadge statut={arret.statut} />}
              >
                {tournee?.camionImmatriculation}
              </ListRow>
            ))}
          </List>
        </section>
      )}

      <section className="gardien__section">
        <h2 className="gardien__titre-section">Dernières alertes</h2>
        {erreurAlertes && <ErrorState message="Impossible de charger vos alertes." onRetry={rechargerAlertes} />}
        {chargementAlertes && <LoadingState label="Chargement des alertes…" />}
        {!chargementAlertes && !erreurAlertes && alertes.length === 0 && (
          <p className="gardien__vide">Aucune alerte pour cette résidence.</p>
        )}
        {alertes.length > 0 && (
          <List label="Dernières alertes">
            {alertes.map((n) => (
              <ListRow key={n.id} title={n.message}>
                {formatDateHeure(n.heureEnvoi, undefined, "Date non communiquée")}
              </ListRow>
            ))}
          </List>
        )}
        <Button variant="ghost" onClick={() => navigate("/gardien/alertes")}>Voir toutes les alertes</Button>
      </section>

      <ActionBar>
        <Button size="lg" fullWidth onClick={() => setSignalementOuvert(true)}>
          Signaler un problème
        </Button>
      </ActionBar>

      {signalementOuvert && (
        <SignalementForm residenceId={residenceId} onClose={() => setSignalementOuvert(false)} />
      )}
    </div>
  );
}

// ─────────────────────────────────────────
// ÉTAT DOMINANT
// ─────────────────────────────────────────

function PassagePrincipal({ passage, calendrier }: { passage: Passage; calendrier?: CalendrierCollecte[] }) {
  const { arret, tournee } = passage;
  const etat = decrirePassage(arret.statut, "gardien", tournee?.statut);
  const prevue = tournee && arret.statut === "EN_ATTENTE" && tournee.statut !== "ANNULEE" && tournee.statut !== "TERMINEE"
    ? prochainesCollectes(calendrier ?? []).find(
        (c) => c.dansJours === 0 && c.entree.typeCollecteId === tournee.typeCollecteId && c.heure !== "")
    : undefined;

  return (
    <StatusPanel kicker="Aujourd'hui" title={etat.titre} tone={etat.tone} live>
      <p className="gardien__consigne">{etat.consigne}</p>
      {arret.statut === "COLLECTE_CONFIRMEE" && arret.heureCollecte && (
        <p>Confirmée à {formatHeure(arret.heureCollecte)}.</p>
      )}
      {arret.statut === "EN_APPROCHE" && arret.heureApproche && (
        <p>Approche signalée à {formatHeure(arret.heureApproche)}.</p>
      )}
      {arret.statut === "INCIDENT" && (
        <p>{arret.descriptionIncident || "Aucune précision n'a été transmise."}</p>
      )}
      {prevue && (
        <p>
          Au calendrier : passage vers {prevue.heure}
          {prevue.heureDepassee ? ", heure dépassée sans confirmation." : "."}
        </p>
      )}
      {tournee && (
        <p className="gardien__tournee">
          {tournee.typeCollecteLibelle} · Camion {tournee.camionImmatriculation} ·{" "}
          {tournee.chauffeurPrenom} {tournee.chauffeurNom}
        </p>
      )}
    </StatusPanel>
  );
}

function AucunPassage({
  calendrier, calendrierIndisponible,
}: {
  calendrier?: CalendrierCollecte[];
  calendrierIndisponible: boolean;
}) {
  const prochaine = prochainesCollectes(calendrier ?? [])[0];
  return (
    <StatusPanel kicker="Aujourd'hui" title="Aucun passage enregistré" tone="neutral" live>
      {calendrierIndisponible ? (
        <p>Le calendrier de collecte n'a pas pu être chargé.</p>
      ) : !prochaine ? (
        <EmptyState title="Aucun calendrier de collecte renseigné." />
      ) : (
        <p>
          {prochaine.dansJours === 0 ? "Prévue au calendrier aujourd'hui" : `Prochaine collecte au calendrier : ${libelleJour(prochaine).toLowerCase()}`}
          {" — "}{prochaine.entree.typeCollecteLibelle}
          {prochaine.heure && `, vers ${prochaine.heure}`}.
        </p>
      )}
    </StatusPanel>
  );
}
