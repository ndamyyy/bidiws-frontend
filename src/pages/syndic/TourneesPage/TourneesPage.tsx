// ============================================================
// BIDIWS — TourneesPage (suivi des tournées)
// Fichier : src/pages/syndic/TourneesPage/TourneesPage.tsx
// ============================================================
// Un tableau : progression et anomalies, les problèmes en tête. Le détail
// des arrêts s'ouvre dans un panneau.

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../hooks/useAuth";
import { useSuiviDuJour } from "../../../hooks/useSuiviDuJour";
import { useArretsEnFile } from "../../../hooks/useArretsEnFile";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { validerArretOffline, OfflineQueuedError } from "../../../utils/offlineQueue";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { peutValiderArret } from "../../../utils/droits";
import { estTraite, trierArrets } from "../../../utils/tourneeChauffeur";
import { anomaliesTournee, trierSuivis, type SuiviTournee } from "../../../utils/surveillance";
import { MODE_DETECTION_LABEL } from "../../../utils/passages";
import { dateDuJourISO, formatDate, formatHeure, FORMAT_DATE_LONGUE } from "../../../utils/dates";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterBar } from "../../../components/ui/FilterBar/FilterBar";
import { FilterGroup } from "../../../components/ui/FilterGroup/FilterGroup";
import { LastChecked } from "../../../components/ui/LastChecked/LastChecked";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import { UnavailableState } from "../../../components/ui/UnavailableState/UnavailableState";
import { TableauTournees } from "../../../components/pilotage/TableauTournees";
import type { Arret } from "../../../types";

type Vue = "TOUTES" | "ANOMALIES" | "EN_COURS" | "TERMINEES";

const FILTRES = { vue: "TOUTES" };

const correspond = (vue: string, s: SuiviTournee): boolean =>
  vue === "ANOMALIES" ? anomaliesTournee(s).length > 0
  : vue === "EN_COURS" ? s.tournee.statut === "EN_COURS"
  : vue === "TERMINEES" ? s.tournee.statut === "TERMINEE"
  : true;

const MESSAGE_IGNORE =
  "Le serveur n'a pas enregistré la validation : la tournée ou l'arrêt a changé entre-temps. Liste actualisée.";

export default function TourneesPage() {
  const { utilisateur } = useAuth();
  const suivi = useSuiviDuJour(utilisateur?.role);
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("suivi-tournees", FILTRES);
  const [detailId, setDetailId] = useState<number | null>(null);

  const entete = (
    <PageHeader
      title="Suivi des tournées"
      subtitle={
        formatDate(dateDuJourISO(), FORMAT_DATE_LONGUE) +
        (suivi.perimetre === "residences" ? " · arrêts de vos résidences" : "")
      }
    />
  );

  if (suivi.perimetre === "indisponible") {
    return (
      <div className="pilotage">
        {entete}
        <UnavailableState
          title="Suivi des tournées indisponible pour votre rôle"
          reason="Le serveur n'autorise pas votre rôle à consulter les tournées."
        />
      </div>
    );
  }

  const tries = trierSuivis(suivi.suivis);
  const visibles = tries.filter((s) => correspond(filtres.vue, s));
  const detail = tries.find((s) => s.tournee.id === detailId);

  return (
    <div className="pilotage">
      {entete}

      {suivi.chargement ? (
        <LoadingState layout="page" label="Chargement des tournées…" />
      ) : suivi.echec ? (
        <ErrorState message="Impossible de charger les tournées du jour." onRetry={suivi.reessayer} />
      ) : (
        <>
          {suivi.incomplet && (
            <ErrorState
              message="Certaines données n'ont pas pu être chargées : le suivi est incomplet."
              onRetry={suivi.reessayer}
            />
          )}

          <FilterBar shown={visibles.length} total={tries.length} active={actifs} onReset={reinitialiser}>
            <FilterGroup<Vue>
              options={[
                { value: "TOUTES", label: "Toutes" },
                { value: "ANOMALIES", label: "Avec anomalie" },
                { value: "EN_COURS", label: "En cours" },
                { value: "TERMINEES", label: "Terminées" },
              ]}
              value={filtres.vue as Vue}
              onChange={(vue) => filtrer({ vue })}
            />
          </FilterBar>

          {tries.length === 0 ? (
            !suivi.incomplet && <EmptyState title="Aucune tournée aujourd'hui." />
          ) : visibles.length === 0 ? (
            <EmptyState title="Aucune tournée ne correspond à ce filtre." />
          ) : (
            <TableauTournees
              suivis={visibles}
              actions={(s) => (
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`Détails de la tournée ${s.tournee.typeCollecteLibelle}, ${s.tournee.camionImmatriculation}`}
                  onClick={() => setDetailId(s.tournee.id)}
                >
                  Détails
                </Button>
              )}
            />
          )}
          <LastChecked at={suivi.verifieA} failed={suivi.actualisationEnEchec} />
        </>
      )}

      {detail && <PanneauArrets suivi={detail} onClose={() => setDetailId(null)} />}
    </div>
  );
}

// ─────────────────────────────────────────
// PANNEAU — Arrêts d'une tournée
// ─────────────────────────────────────────

function PanneauArrets({ suivi: { tournee, arrets }, onClose }: { suivi: SuiviTournee; onClose: () => void }) {
  const { utilisateur } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const enFile = useArretsEnFile();
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());
  // Le backend ignore toute modification d'une tournée close.
  const active = tournee.statut === "EN_COURS" || tournee.statut === "PLANIFIEE";

  const valider = async (arret: Arret): Promise<void> => {
    setEnCours((avant) => new Set(avant).add(arret.id));
    try {
      const resultat = await validerArretOffline(arret.id, "COLLECTE_CONFIRMEE");
      await queryClient.invalidateQueries({ queryKey: ["arrets"] });
      // 200 même quand la demande est ignorée : seul le statut fait foi.
      if (resultat.statut === "COLLECTE_CONFIRMEE") toast.success("Arrêt validé.");
      else toast.error(MESSAGE_IGNORE);
    } catch (e) {
      if (e instanceof OfflineQueuedError) {
        toast.info("Pas de réseau — sera renvoyé automatiquement.");
      } else {
        console.error("BIDIWS — Erreur validation arrêt", e);
        toast.error(extractErrorMessage(e, "La validation de l'arrêt a échoué, réessayez."));
      }
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(arret.id);
        return apres;
      });
    }
  };

  return (
    <Modal onClose={onClose} title={`Arrêts — ${tournee.typeCollecteLibelle}, ${tournee.camionImmatriculation}`} maxWidth={640}>
      {!arrets ? (
        <UnavailableState title="Arrêts indisponibles" reason="Les arrêts de cette tournée n'ont pas pu être chargés." />
      ) : arrets.length === 0 ? (
        <EmptyState title="Aucun arrêt sur cette tournée." />
      ) : (
        <List label="Arrêts de la tournée">
          {trierArrets(arrets).map((a) => {
            const attente = enFile.has(a.id) && !estTraite(a.statut);
            return (
              <ListRow
                key={a.id}
                leading={a.ordre}
                title={a.residenceNom}
                trailing={
                  <>
                    {attente ? <Badge variant="warning" dot>En attente d'envoi</Badge> : <StatutBadge statut={a.statut} />}
                    {a.scoreConfiance > 0 && <Badge variant="neutral">Confiance {a.scoreConfiance} %</Badge>}
                    {peutValiderArret(utilisateur?.role) && active && !estTraite(a.statut) && !attente && (
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={enCours.has(a.id)}
                        aria-label={`Valider l'arrêt ${a.residenceNom}`}
                        onClick={() => void valider(a)}
                      >
                        Valider
                      </Button>
                    )}
                  </>
                }
              >
                {a.typesConteneurs && <div>{a.typesConteneurs}</div>}
                {a.heureCollecte && (
                  <div>
                    Collecté à {formatHeure(a.heureCollecte)}
                    {a.modeDetection && ` · ${MODE_DETECTION_LABEL[a.modeDetection] ?? a.modeDetection}`}
                  </div>
                )}
                {a.statut === "INCIDENT" && a.descriptionIncident && <div>{a.descriptionIncident}</div>}
              </ListRow>
            );
          })}
        </List>
      )}
      {!peutValiderArret(utilisateur?.role) && (
        <p className="pilotage-form__note">
          La validation d'un arrêt est réservée au chauffeur affecté, à la mairie et à l'administration.
        </p>
      )}
    </Modal>
  );
}
