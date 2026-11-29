// ============================================================
// BIDIWS — ChauffeurTourneePage
// Fichier : src/pages/chauffeur/ChauffeurTourneePage/ChauffeurTourneePage.tsx
// ============================================================
//
// Écran de terrain : à chaque état de la tournée, UNE action principale,
// collée en bas (démarrer → valider l'arrêt → terminer).

import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSuiviGps } from "../../../hooks/useSuiviGps";
import { useAuth } from "../../../hooks/useAuth";
import { useMaTourneeAujourdhui } from "../../../hooks/useTournees";
import { useArretsByTournee } from "../../../hooks/useArrets";
import { useArretsEnFile } from "../../../hooks/useArretsEnFile";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { choisirTournee } from "../../../utils/choisirTournee";
import { arretCourant, arretsAFaire, estTraite, trierArrets } from "../../../utils/tourneeChauffeur";
import { demarrerTournee, terminerTournee } from "../../../api/tournee.api";
import { validerArretOffline, signalerIncidentOffline, OfflineQueuedError } from "../../../utils/offlineQueue";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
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
import { ProgressBar } from "../../../components/ui/ProgressBar/ProgressBar";
import { StatusPanel } from "../../../components/ui/StatusPanel/StatusPanel";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { Arret } from "../../../types";
import { ArretCourant } from "./ArretCourant";
import { PartagePosition } from "./PartagePosition";
import "./ChauffeurTourneePage.css";

// Après une validation, l'arrêt suivant prend la même place à l'écran :
// sans ce délai, un double appui le validerait aussi.
export const DELAI_VERROU_MS = 1200;

const VALIDATION_IGNOREE =
  "Le serveur n'a pas enregistré la validation : la tournée ou l'arrêt a changé entre-temps. Liste actualisée.";
const INCIDENT_IGNORE =
  "Le serveur n'a pas enregistré l'incident : la tournée n'est plus active.";
const EN_FILE = "Pas de réseau — sera renvoyé automatiquement.";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`): string => `${n} ${n > 1 ? motPluriel : mot}`;

// Le nouvel arrêt mis en avant est en haut de page : il doit être vu.
const remonter = (): void => {
  document.documentElement.scrollTop = 0;
};

export default function ChauffeurTourneePage() {
  const { utilisateur } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();

  const [gpsOn, setGpsOn] = useState(true);
  const [validationEnCours, setValidationEnCours] = useState<number | null>(null);
  const [verrou, setVerrou] = useState(false);
  const [choisiId, setChoisiId] = useState<number | null>(null);
  const [incidentPour, setIncidentPour] = useState<number | null>(null);
  const [transition, setTransition] = useState<"demarrage" | "cloture" | null>(null);
  const [erreurTransition, setErreurTransition] = useState("");
  const [annonce, setAnnonce] = useState("");
  const titreCourantRef = useRef<HTMLHeadingElement>(null);

  // ── Données ──
  const requeteTournees = useMaTourneeAujourdhui(utilisateur?.id);
  const tournee = choisirTournee(requeteTournees.data);
  const requeteArrets = useArretsByTournee(tournee?.id);
  const enFile = useArretsEnFile();

  // ── Partage de position ──
  // gpsOn n'est qu'une préférence : la position du chauffeur n'est lue et
  // envoyée que pendant une tournée en cours, jamais avant ni après.
  const desactiverGps = useCallback(() => setGpsOn(false), []);
  const { dernierPartage, erreur: erreurGps } = useSuiviGps({
    tourneeId: tournee?.id,
    actif: gpsOn && tournee?.statut === "EN_COURS",
    onBlocage: desactiverGps,
  });

  useEffect(() => {
    if (!verrou) return;
    const minuteur = setTimeout(() => setVerrou(false), DELAI_VERROU_MS);
    return () => clearTimeout(minuteur);
  }, [verrou]);

  // Une action partie de la file : le statut affiché n'est plus à jour.
  const filePrecedente = useRef(enFile);
  const tourneeId = tournee?.id;
  useEffect(() => {
    const parties = [...filePrecedente.current].some((id) => !enFile.has(id));
    filePrecedente.current = enFile;
    if (parties) void queryClient.invalidateQueries({ queryKey: ["arrets", "tournee", tourneeId] });
  }, [enFile, tourneeId, queryClient]);

  const rafraichirArrets = () =>
    queryClient.invalidateQueries({ queryKey: ["arrets", "tournee", tournee?.id] });
  const rafraichirTournees = () => queryClient.invalidateQueries({ queryKey: ["tournees"] });

  // ── Actions ──
  const changerDEtat = async (
    sorte: "demarrage" | "cloture",
    appel: (id: number) => Promise<unknown>,
    succes: string,
    echec: string
  ): Promise<void> => {
    if (!tournee) return;
    setErreurTransition("");
    setTransition(sorte);
    try {
      await appel(tournee.id);
      toast.success(succes);
      await rafraichirTournees();
    } catch (e) {
      setErreurTransition(extractErrorMessage(e, echec));
    } finally {
      setTransition(null);
    }
  };

  const demarrer = () =>
    changerDEtat("demarrage", demarrerTournee, "Tournée démarrée.", "Erreur lors du démarrage de la tournée.");

  const terminer = async (): Promise<void> => {
    const accord = await confirmer({
      titre: "Terminer la tournée ?",
      message: "La clôture est définitive : les arrêts ne pourront plus être modifiés.",
      libelleAction: "Terminer la tournée",
      variante: "primary",
    });
    if (accord) {
      await changerDEtat("cloture", terminerTournee, "Tournée terminée.", "Erreur lors de la clôture de la tournée.");
    }
  };

  // L'arrêt a quitté la liste « à faire » : on passe au suivant.
  const passerAuSuivant = (message: string): void => {
    setChoisiId(null);
    setIncidentPour(null);
    setVerrou(true);
    setAnnonce(message);
    remonter();
  };

  const valider = async (arret: Arret): Promise<void> => {
    if (validationEnCours !== null || verrou) return;
    setValidationEnCours(arret.id);
    try {
      const resultat = await validerArretOffline(arret.id, "COLLECTE_CONFIRMEE");
      await rafraichirArrets();
      // Le backend répond 200 même quand il ignore la demande : seul le
      // statut renvoyé prouve que la validation est enregistrée.
      if (resultat.statut !== "COLLECTE_CONFIRMEE") {
        toast.error(VALIDATION_IGNOREE);
        await rafraichirTournees();
        return;
      }
      toast.success("Arrêt validé.");
      passerAuSuivant(`${arret.residenceNom} : collecte validée.`);
    } catch (e) {
      if (e instanceof OfflineQueuedError) {
        toast.info(EN_FILE);
        passerAuSuivant(`${arret.residenceNom} : en attente d'envoi.`);
      } else {
        console.error("BIDIWS — Erreur validation arrêt", e);
        toast.error(extractErrorMessage(e, "La validation de l'arrêt a échoué, réessayez."));
      }
    } finally {
      setValidationEnCours(null);
    }
  };

  const envoyerIncident = async (arret: Arret, description: string): Promise<string | null> => {
    try {
      const resultat = await signalerIncidentOffline(arret.id, { descriptionIncident: description });
      await rafraichirArrets();
      if (resultat.statut !== "INCIDENT") {
        toast.error(INCIDENT_IGNORE);
        await rafraichirTournees();
        return INCIDENT_IGNORE;
      }
      toast.success("Incident signalé.");
      passerAuSuivant(`${arret.residenceNom} : incident signalé.`);
      return null;
    } catch (e) {
      if (e instanceof OfflineQueuedError) {
        toast.info(EN_FILE);
        passerAuSuivant(`${arret.residenceNom} : incident en attente d'envoi.`);
        return null;
      }
      return extractErrorMessage(e, "Erreur lors du signalement de l'incident.");
    }
  };

  const choisir = (id: number): void => {
    setChoisiId(id);
    setIncidentPour(null);
    requestAnimationFrame(() => {
      titreCourantRef.current?.focus({ preventScroll: true });
      remonter();
    });
  };

  // ── États de chargement ──
  if (requeteTournees.isLoading || requeteArrets.isLoading) {
    return <LoadingState layout="page" label="Chargement de votre tournée…" />;
  }

  // Une actualisation en échec garde les données déjà affichées.
  if (requeteTournees.isLoadingError || requeteArrets.isLoadingError) {
    return (
      <div className="tournee">
        <PageHeader title="Ma tournée" />
        <ErrorState
          message="Impossible de charger la tournée."
          onRetry={() => reessayer(requeteTournees, requeteArrets)}
        />
      </div>
    );
  }

  if (!tournee) {
    return (
      <div className="tournee">
        <PageHeader title="Ma tournée" />
        <EmptyState
          title="Aucune tournée programmée aujourd'hui."
          description="La liste est actualisée automatiquement chaque minute."
          action={
            <Button size="lg" loading={requeteTournees.isRefetching} onClick={() => void requeteTournees.refetch()}>
              Actualiser
            </Button>
          }
        />
      </div>
    );
  }

  // ── Ce qu'il reste à faire ──
  const arrets = trierArrets(requeteArrets.data ?? []);
  const aFaire = arretsAFaire(arrets, enFile);
  const enCours = tournee.statut === "EN_COURS";
  const courant = enCours ? arretCourant(aFaire, choisiId) : undefined;
  const incidentOuvert = courant !== undefined && incidentPour === courant.id;

  const total = arrets.length;
  const confirmes = arrets.filter((a) => a.statut === "COLLECTE_CONFIRMEE").length;
  const incidents = arrets.filter((a) => a.statut === "INCIDENT").length;
  const traites = confirmes + incidents;
  const enAttenteEnvoi = arrets.filter((a) => enFile.has(a.id) && !estTraite(a.statut)).length;
  const toutTraite = total > 0 && traites === total;

  const bilan = [
    pluriel(confirmes, "collecte confirmée", "collectes confirmées"),
    incidents > 0 ? pluriel(incidents, "incident") : "",
    total - traites > 0 ? pluriel(total - traites, "arrêt non validé", "arrêts non validés") : "",
  ].filter(Boolean).join(" · ");

  return (
    <div className="tournee">
      <PageHeader
        title="Ma tournée"
        subtitle={[tournee.typeCollecteLibelle, tournee.camionImmatriculation, tournee.zoneNom].filter(Boolean).join(" · ")}
        actions={<StatutBadge statut={tournee.statut} />}
      />
      <p className="sr-only" aria-live="polite">{annonce}</p>

      {tournee.statut === "PLANIFIEE" && (
        <StatusPanel title="Prête à démarrer" tone="neutral">
          <p>
            {total === 0
              ? "Aucun arrêt n'est encore prévu."
              : `${pluriel(total, "arrêt prévu", "arrêts prévus")}. Premier arrêt : ${arrets[0].residenceNom}.`}
          </p>
        </StatusPanel>
      )}

      {courant && (
        <ArretCourant
          key={courant.id}
          arret={courant}
          repere={`${courant.id === aFaire[0]?.id ? "Prochain arrêt" : "Arrêt choisi"} · ${arrets.indexOf(courant) + 1} sur ${total}`}
          titreRef={titreCourantRef}
          incidentOuvert={incidentOuvert}
          occupe={validationEnCours !== null}
          onOuvrirIncident={() => setIncidentPour(courant.id)}
          onFermerIncident={() => setIncidentPour(null)}
          onEnvoyerIncident={(description) => envoyerIncident(courant, description)}
        />
      )}

      {enCours && !courant && enAttenteEnvoi > 0 && (
        <StatusPanel title="Actions en attente d'envoi" tone="warning" live>
          <p>
            {pluriel(enAttenteEnvoi, "arrêt enregistré", "arrêts enregistrés")} sur cet appareil, pas encore
            reçu{enAttenteEnvoi > 1 ? "s" : ""} par le serveur. La tournée pourra être terminée après l'envoi.
          </p>
        </StatusPanel>
      )}
      {enCours && toutTraite && (
        <StatusPanel title="Tous les arrêts sont traités" tone="success" live>
          <p>{bilan}</p>
        </StatusPanel>
      )}
      {enCours && total === 0 && (
        <StatusPanel title="Aucun arrêt sur cette tournée" tone="warning">
          <p>Contactez votre exploitation pour l'ajout des arrêts.</p>
        </StatusPanel>
      )}

      {(tournee.statut === "TERMINEE" || tournee.statut === "ANNULEE") && (
        <StatusPanel
          title={tournee.statut === "TERMINEE" ? "Tournée terminée" : "Tournée annulée"}
          tone={tournee.statut === "TERMINEE" ? "success" : "danger"}
        >
          {total > 0 && <p>{bilan}</p>}
          <div>
            <Button
              variant="secondary"
              loading={requeteTournees.isRefetching}
              onClick={() => void requeteTournees.refetch()}
            >
              Actualiser
            </Button>
          </div>
        </StatusPanel>
      )}

      {total > 0 && (
        <div className="tournee__progression">
          <ProgressBar
            value={traites}
            max={total}
            label={`${pluriel(traites, "arrêt traité", "arrêts traités")} sur ${total}${enAttenteEnvoi > 0 ? ` · ${enAttenteEnvoi} en attente d'envoi` : ""}`}
          />
        </div>
      )}

      <PartagePosition
        statut={tournee.statut}
        active={gpsOn}
        dernierPartage={dernierPartage}
        erreur={erreurGps}
        onChange={setGpsOn}
      />

      {total > 0 && (
        <section className="tournee__liste">
          <h2 className="tournee__titre-section">Tous les arrêts</h2>
          <List label="Arrêts de la tournée">
            {arrets.map((a, i) => {
              const enAttente = enFile.has(a.id) && !estTraite(a.statut);
              const selectionnable = enCours && a.id !== courant?.id && aFaire.some((x) => x.id === a.id);
              return (
                <ListRow
                  key={a.id}
                  leading={i + 1}
                  title={a.residenceNom}
                  current={a.id === courant?.id}
                  trailing={
                    <>
                      {enAttente ? <Badge variant="warning" dot>En attente d'envoi</Badge> : <StatutBadge statut={a.statut} />}
                      {selectionnable && (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Choisir l'arrêt ${a.residenceNom}`}
                          disabled={validationEnCours !== null}
                          onClick={() => choisir(a.id)}
                        >
                          Choisir
                        </Button>
                      )}
                    </>
                  }
                >
                  {a.residenceAdresse && <div>{a.residenceAdresse}</div>}
                  {a.heureCollecte && <div>Validé à {formatHeure(a.heureCollecte)}</div>}
                  {a.statut === "INCIDENT" && a.descriptionIncident && <div>{a.descriptionIncident}</div>}
                </ListRow>
              );
            })}
          </List>
        </section>
      )}

      {tournee.statut === "PLANIFIEE" && (
        <ActionBar error={erreurTransition}>
          <Button size="lg" fullWidth loading={transition === "demarrage"} onClick={demarrer}>
            Démarrer la tournée
          </Button>
        </ActionBar>
      )}
      {courant && !incidentOuvert && (
        <ActionBar>
          <Button
            size="lg"
            fullWidth
            loading={validationEnCours !== null}
            disabled={verrou}
            aria-label={`Valider cet arrêt : ${courant.residenceNom}`}
            onClick={() => void valider(courant)}
          >
            Valider cet arrêt
          </Button>
        </ActionBar>
      )}
      {enCours && toutTraite && (
        <ActionBar error={erreurTransition}>
          <Button size="lg" fullWidth loading={transition === "cloture"} disabled={verrou} onClick={() => void terminer()}>
            Terminer la tournée
          </Button>
        </ActionBar>
      )}
    </div>
  );
}
