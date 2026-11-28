// ============================================================
// BIDIWS — ChauffeurTourneePage
// Fichier : src/pages/chauffeur/ChauffeurTourneePage/ChauffeurTourneePage.tsx
// ============================================================

import { useEffect, useState } from "react";
import { useQueryClient }              from "@tanstack/react-query";
import axios                           from "axios";
import { Geolocation, type CallbackID } from "@capacitor/geolocation";
import { useAuth }                     from "../../../hooks/useAuth";
import { useMaTourneeAujourdhui }      from "../../../hooks/useTournees";
import { choisirTournee } from "../../../utils/choisirTournee";
import { useArretsByTournee }          from "../../../hooks/useArrets";
import { useTypesCollecte }            from "../../../hooks/useCalendrierCollecte";
import { demarrerTournee, terminerTournee } from "../../../api/tournee.api";
import { envoyerSignalGps }            from "../../../api/arrets.api";
import { LoadingSpinner }              from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { TypeCollecteIcon }            from "../../../components/ui/TypeCollecteIcon/TypeCollecteIcon";
import { Button }                      from "../../../components/ui/Button/Button";
import { Input }                       from "../../../components/ui/Input/Input";
import { useToast }                    from "../../../hooks/useToast";
import { extractErrorMessage }         from "../../../utils/extractErrorMessage";
import { validerArretOffline, signalerIncidentOffline, OfflineQueuedError } from "../../../utils/offlineQueue";
import type { Arret, ApiError }        from "../../../types";
import { useConfirm } from "../../../hooks/useConfirm";
import "./ChauffeurTourneePage.css";

// ─────────────────────────────────────────
// PERMISSION DE LOCALISATION
// checkPermissions() est supporté web + natif ; requestPermissions()
// est "Not implemented on web" (lève systématiquement côté web) — sur
// web, ne pas appeler requestPermissions() du tout et laisser
// watchPosition() déclencher lui-même la demande native du navigateur.
// Retourne false uniquement quand on est sûr d'un refus explicite,
// jamais sur une plateforme qui ne sait juste pas répondre.
// ─────────────────────────────────────────

const demanderPermissionLocalisation = async (): Promise<boolean> => {
  try {
    const statut = await Geolocation.checkPermissions();
    if (statut.location === "granted") return true;
    if (statut.location === "denied") return false;
  } catch {
    // Permissions API indisponible (certains navigateurs/WebViews) —
    // on tente quand même, watchPosition() fera sa propre demande.
    return true;
  }

  try {
    const demande = await Geolocation.requestPermissions();
    return demande.location === "granted";
  } catch {
    // "Not implemented on web" — pas un refus, juste indisponible ici.
    return true;
  }
};

// Throttle entre deux envois de signal GPS — évite de spammer le
// backend à chaque callback watchPosition (peut arriver plusieurs
// fois par seconde en haute précision).
const INTERVALLE_ENVOI_MS = 12_000;

// Arrêts dans un état terminal (collecte confirmée ou incident) — le
// seul dont dispose cette page pour décider "tournée terminable", le
// backend (TourneeService.terminer) ne vérifiant lui-même que le
// statut de la tournée, pas celui des arrêts.
const STATUTS_ARRET_TERMINAUX = ['COLLECTE_CONFIRMEE', 'INCIDENT'];

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconCheck = ({ color, size = 18 }: { color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const IconGps = ({ color }: { color: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"/>
    <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"/>
  </svg>
);

const IconTruck = ({ color }: { color: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13"/>
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
    <circle cx="5.5" cy="18.5" r="2.5"/>
    <circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
);

const IconAlert = ({ color, size = 14 }: { color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

// ─────────────────────────────────────────
// BARRE DE PROGRESSION
// ─────────────────────────────────────────

const ProgressBar = ({ progress }: { progress: number }) => (
  <div style={{ position: "relative", height: 52 }}>
    {/* Track */}
    <div style={{
      position: "absolute", top: 20, left: "2%", right: "2%",
      height: 4, background: "var(--overlay-6)", borderRadius: 4,
    }}>
      <div style={{
        height: "100%", width: `${progress}%`, borderRadius: 4,
        // Départ teinté de l'accent de rôle (--accent-role, orange
        // chauffeur) plutôt que le navy générique — arrivée toujours
        // sur le vert "confirmé/terminé" (--success), pas --signal
        // (couleur différente, réservée à l'accent de marque).
        background: "linear-gradient(90deg, var(--accent-role), var(--success))",
        transition: "width 0.8s cubic-bezier(0.22,1,0.36,1)",
        boxShadow: "0 0 12px color-mix(in srgb, var(--success) 30%, transparent)",
      }} />
    </div>
    {/* Camion */}
    <div style={{
      position: "absolute", top: 2,
      left: `calc(2% + ${progress * 0.96}%)`,
      transform: "translateX(-50%)",
      transition: "left 0.8s cubic-bezier(0.22,1,0.36,1)",
    }}>
      <IconTruck color="var(--success)" />
    </div>
    {/* Labels */}
    <div style={{
      position: "absolute", bottom: 0, left: 0, right: 0,
      display: "flex", justifyContent: "space-between",
    }}>
      <span style={{ fontSize: 11, color: "#6b84a3" }}>Départ</span>
      <span style={{ fontSize: 11, color: "var(--success)", fontWeight: 600 }}>
        {progress}% complété
      </span>
    </div>
  </div>
);

// ─────────────────────────────────────────
// ARRET ITEM
// ─────────────────────────────────────────

const ArretItem = ({
  arret,
  index,
  isValidating,
  onValider,
  onSignalerIncident,
  readOnly,
}: {
  arret             : Arret;
  index             : number;
  isValidating      : boolean;
  onValider         : (id: number) => void;
  onSignalerIncident: (id: number, description: string) => Promise<void>;
  readOnly          : boolean;
}) => {
  const toast = useToast();
  const isDone     = arret.statut === 'COLLECTE_CONFIRMEE';
  const isIncident = arret.statut === 'INCIDENT';
  const isCurrent  = arret.statut === 'EN_APPROCHE';
  const isTerminal = isDone || isIncident;

  const stepClass = isTerminal
    ? "c-arret-item__step--done"
    : isCurrent
    ? "c-arret-item__step--current"
    : "c-arret-item__step--pending";

  // ── Formulaire incident : local à l'arrêt, pas un signalement
  // général (pas de photo, pas de résidence à choisir) — un incident
  // ponctuel sur CET arrêt, description brève uniquement.
  const [incidentOpen,       setIncidentOpen]       = useState<boolean>(false);
  const [description,        setDescription]        = useState<string>("");
  const [isSubmitting,       setIsSubmitting]       = useState<boolean>(false);
  const [incidentError,      setIncidentError]      = useState<string>("");

  const handleSubmitIncident = async (): Promise<void> => {
    if (!description.trim()) return;
    setIsSubmitting(true);
    setIncidentError("");
    try {
      await onSignalerIncident(arret.id, description.trim());
      setIncidentOpen(false);
      setDescription("");
    } catch (err) {
      if (err instanceof OfflineQueuedError) {
        // Mis en file : traité comme un envoi réussi côté formulaire,
        // avec un toast à la place du message d'erreur inline.
        setIncidentOpen(false);
        setDescription("");
        toast.info("Pas de réseau — sera renvoyé automatiquement.");
      } else {
        setIncidentError("Erreur lors du signalement de l'incident.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`c-arret-item ${isCurrent ? "c-arret-item--current" : ""}`}>
      <div className="c-arret-item__row">
        {/* Étape */}
        <div className={`c-arret-item__step ${stepClass}`}>
          {isTerminal
            ? <IconCheck color={isIncident ? "var(--danger)" : "var(--success)"} size={16} />
            : <span style={{ color: isCurrent ? "#f59e0b" : "#6b84a3" }}>{index + 1}</span>
          }
        </div>

        {/* Infos */}
        <div className="c-arret-item__info">
          <div className="c-arret-item__name">{arret.residenceNom}</div>
          <div className="c-arret-item__addr">{arret.residenceAdresse}</div>
          {arret.heureCollecte && (
            <div className="c-arret-item__heure">
              ✓ Validé à {new Date(arret.heureCollecte).toLocaleTimeString("fr-FR", {
                hour: "2-digit", minute: "2-digit",
              })}
            </div>
          )}
          {arret.heureEstimee && !arret.heureCollecte && (
            <div style={{ fontSize: 11, color: "#6b84a3", marginTop: 4 }}>
              Estimé à {new Date(arret.heureEstimee).toLocaleTimeString("fr-FR", {
                hour: "2-digit", minute: "2-digit",
              })}
            </div>
          )}
          {isIncident && arret.descriptionIncident && (
            <div style={{ fontSize: 11, color: "var(--danger)", marginTop: 4 }}>
              {arret.descriptionIncident}
            </div>
          )}
        </div>

        {/* Action */}
        {isTerminal ? (
          <span style={{
            background: isIncident ? "color-mix(in srgb, var(--danger) 12%, transparent)" : "color-mix(in srgb, var(--success) 12%, transparent)",
            border: `1px solid ${isIncident ? "color-mix(in srgb, var(--danger) 25%, transparent)" : "color-mix(in srgb, var(--success) 25%, transparent)"}`,
            color: isIncident ? "var(--danger)" : "var(--success)", borderRadius: 20,
            padding: "3px 10px", fontSize: 11, fontWeight: 600,
          }}>
            {isIncident ? "Incident" : "Collecté"}
          </span>
        ) : readOnly ? null : (
          <div className="c-arret-item__actions">
            <Button
              variant="primary"
              size="sm"
              loading={isValidating}
              icon={<IconCheck color="currentColor" size={14} />}
              onClick={() => onValider(arret.id)}
            >
              {isValidating ? "Validation..." : "Valider"}
            </Button>
            <Button
              variant="danger"
              size="sm"
              icon={<IconAlert color="currentColor" />}
              onClick={() => setIncidentOpen(v => !v)}
              disabled={isValidating}
              title="Signaler un incident sur cet arrêt"
              aria-label="Signaler un incident sur cet arrêt"
            />
          </div>
        )}
      </div>

      {/* Formulaire incident, sous la ligne principale */}
      {incidentOpen && !isTerminal && !readOnly && (
        <div className="c-arret-item__incident-form">
          <Input
            className="c-arret-item__incident-input"
            type="text"
            placeholder="Décrivez brièvement l'incident…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSubmitIncident()}
            autoFocus
          />
          {/* Annuler avant Envoyer (convention de l'app, voir Button.tsx) —
              et Envoyer reste primary : danger est réservé au point
              d'entrée "Signaler un incident", pas à la confirmation. */}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => { setIncidentOpen(false); setDescription(""); setIncidentError(""); }}
          >
            Annuler
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={isSubmitting}
            disabled={!description.trim()}
            onClick={handleSubmitIncident}
          >
            Envoyer
          </Button>
          {incidentError && (
            <div className="c-arret-item__incident-error">{incidentError}</div>
          )}
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function ChauffeurTourneePage() {
  const { utilisateur } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [gpsOn, setGpsOn] = useState<boolean>(true);
  const [gpsError, setGpsError] = useState<string>("");
  // true seulement après un envoi réellement accepté par le backend.
  const [positionPartagee, setPositionPartagee] = useState<boolean>(false);
  const [pendingArretIds, setPendingArretIds] = useState<Set<number>>(new Set());
  const [isTerminating, setIsTerminating] = useState<boolean>(false);
  const [terminerError, setTerminerError] = useState<string>("");
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [demarrerError, setDemarrerError] = useState<string>("");

  // ── Tournée du jour du chauffeur connecté ──
  const chauffeurId = utilisateur?.id;
  const { data: tournees, isLoading: isLoadingTournees, isError: isErrorTournees } = useMaTourneeAujourdhui(chauffeurId);
  const confirmer = useConfirm();
  const tournee = choisirTournee(tournees);
  const { data: typesCollecte } = useTypesCollecte();
  const typeCode = typesCollecte?.find(tc => tc.id === tournee?.typeCollecteId)?.code;

  // ── Arrêts de cette tournée ──
  const { data: arrets, isLoading: isLoadingArrets, isError: isErrorArrets } = useArretsByTournee(tournee?.id);
  const arretsListe = arrets ?? [];

  // ── Suivi GPS réel (Capacitor Geolocation) ──
  // Démarre/arrête watchPosition selon le toggle, pas seulement à
  // l'activation — un démontage de page (navigation ailleurs) doit
  // aussi couper le suivi, sinon il continue en arrière-plan sans que
  // rien à l'écran ne l'indique.
  const tourneeId = tournee?.id;
  // gpsOn n'est qu'une préférence : la position du chauffeur n'est lue et
  // envoyée que pendant une tournée en cours, jamais avant ni après.
  const tourneeEnCours = tournee?.statut === 'EN_COURS';
  const suiviActif = gpsOn && tourneeEnCours;
  useEffect(() => {
    if (!suiviActif || tourneeId === undefined) return;

    let watchId: CallbackID | null = null;
    let cancelled = false;
    let dernierEnvoiAt = 0;

    const demarrerSuivi = async (): Promise<void> => {
      const autorise = await demanderPermissionLocalisation();
      if (cancelled) return;

      if (!autorise) {
        setGpsError("Permission de localisation refusée — activez-la dans les paramètres de l'appareil pour le suivi automatique.");
        setGpsOn(false);
        return;
      }

      setGpsError("");

      try {
        const id = await Geolocation.watchPosition(
          { enableHighAccuracy: true, timeout: 15000 },
          (position, err) => {
            if (cancelled) return;

            if (err || !position) {
              console.error("BIDIWS GPS — erreur watchPosition", err);
              setPositionPartagee(false);
              setGpsError("Impossible d'obtenir votre position — vérifiez que la localisation est activée.");
              return;
            }

            const maintenant = Date.now();
            if (maintenant - dernierEnvoiAt < INTERVALLE_ENVOI_MS) return;
            dernierEnvoiAt = maintenant;

            const { latitude, longitude, speed, accuracy } = position.coords;
            envoyerSignalGps({
              tourneeId,
              latitude,
              longitude,
              vitesseKmh: speed != null ? speed * 3.6 : undefined,
              precisionM: accuracy != null ? accuracy : undefined,
              horodatage: new Date(position.timestamp).toISOString(),
              source: "APP",
            }).then(() => {
              if (cancelled) return;
              setPositionPartagee(true);
              setGpsError("");
            }).catch((e) => {
              console.error("BIDIWS GPS — erreur envoi signal", e);
              if (cancelled) return;
              setPositionPartagee(false);
              setGpsError("Envoi de la position impossible — nouvelle tentative au prochain relevé.");
            });
          }
        );
        if (cancelled) {
          void Geolocation.clearWatch({ id });
          return;
        }
        watchId = id;
      } catch (e) {
        console.error("BIDIWS GPS — erreur démarrage watchPosition", e);
        setGpsError("Impossible de démarrer le suivi GPS sur cet appareil.");
        setGpsOn(false);
      }
    };

    void demarrerSuivi();

    return () => {
      cancelled = true;
      setPositionPartagee(false);
      if (watchId) {
        void Geolocation.clearWatch({ id: watchId });
      }
    };
  }, [suiviActif, tourneeId]);

  const isChargement = isLoadingTournees || isLoadingArrets;
  // Une actualisation en échec garde les données déjà affichées.
  const isErreur = (isErrorTournees && !tournees) || (isErrorArrets && !arrets);

  const done     = arretsListe.filter(a => a.statut === 'COLLECTE_CONFIRMEE').length;
  const total    = arretsListe.length;
  const progress = total > 0 ? Math.round((done / total) * 100) : 0;

  const tourneePlanifiee = tournee?.statut === 'PLANIFIEE';
  const tourneeTerminee = tournee?.statut === 'TERMINEE';
  const tourneeCloturee = tourneeTerminee || tournee?.statut === 'ANNULEE';
  const tousArretsTermines = total > 0 && arretsListe.every(a => STATUTS_ARRET_TERMINAUX.includes(a.statut));

  const interrupteurAllume = gpsOn && !tourneeCloturee;
  const partageEnCours = suiviActif && positionPartagee;
  const descriptionSuivi =
    tourneeCloturee    ? "Arrêté — la tournée n'est plus en cours"
    : !gpsOn           ? "Désactivé — validation manuelle uniquement"
    : tourneePlanifiee ? "Démarrera avec la tournée"
    : positionPartagee ? "Actif — position partagée"
    :                    "En attente d'une position partagée…";

  // ── Démarrer la tournée : appel serveur réel, puis refetch — passage
  // PLANIFIEE → EN_COURS, condition pour pouvoir valider des arrêts. ──
  const handleDemarrer = async (): Promise<void> => {
    if (!tournee) return;
    setDemarrerError("");
    setIsStarting(true);
    try {
      await demarrerTournee(tournee.id);
      await queryClient.invalidateQueries({ queryKey: ["tournees"] });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setDemarrerError(backendMessage ?? "Erreur lors du démarrage de la tournée.");
    } finally {
      setIsStarting(false);
    }
  };

  // ── Valider un arrêt : appel serveur réel, puis refetch ──
  const handleValider = async (arretId: number): Promise<void> => {
    setPendingArretIds(prev => new Set(prev).add(arretId));
    try {
      await validerArretOffline(arretId, 'COLLECTE_CONFIRMEE');
      await queryClient.invalidateQueries({ queryKey: ["arrets", "tournee", tournee?.id] });
    } catch (e) {
      if (e instanceof OfflineQueuedError) {
        toast.info("Pas de réseau — sera renvoyé automatiquement.");
      } else {
        console.error("BIDIWS — Erreur validation arrêt", e);
        toast.error(extractErrorMessage(e, "La validation de l'arrêt a échoué, réessayez."));
      }
    } finally {
      setPendingArretIds(prev => {
        const next = new Set(prev);
        next.delete(arretId);
        return next;
      });
    }
  };

  // ── Signaler un incident sur un arrêt : appel serveur réel, puis
  // refetch — erreur remontée à l'appelant (ArretItem gère l'affichage
  // localement, propre à cet arrêt plutôt qu'un état page-level). ──
  const handleSignalerIncident = async (arretId: number, description: string): Promise<void> => {
    await signalerIncidentOffline(arretId, { descriptionIncident: description });
    await queryClient.invalidateQueries({ queryKey: ["arrets", "tournee", tournee?.id] });
  };

  // ── Terminer la tournée : appel serveur réel, puis refetch ──
  const handleTerminer = async (): Promise<void> => {
    if (!tournee) return;
    const accord = await confirmer({
      titre: "Terminer la tournée ?",
      message: "La clôture est définitive : les arrêts ne pourront plus être modifiés.",
      libelleAction: "Terminer la tournée",
      variante: "primary",
    });
    if (!accord) return;
    setTerminerError("");
    setIsTerminating(true);
    try {
      await terminerTournee(tournee.id);
      await queryClient.invalidateQueries({ queryKey: ["tournees"] });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setTerminerError(backendMessage ?? "Erreur lors de la clôture de la tournée.");
    } finally {
      setIsTerminating(false);
    }
  };

  if (isChargement) {
    return <LoadingSpinner />;
  }

  // Sans ce garde, une requête en erreur (data: undefined) retombait
  // silencieusement sur "Aucune tournée programmée aujourd'hui" —
  // indiscernable d'une vraie journée sans tournée, sans message
  // explicite.
  if (isErreur) {
    return (
      <div>
        <div className="chauffeur__header">
          <h1 className="chauffeur__title">Ma tournée</h1>
          <p className="chauffeur__subtitle" style={{ color: "var(--critical)" }}>
            Erreur lors du chargement de la tournée.
          </p>
        </div>
      </div>
    );
  }

  if (!tournee) {
    return (
      <div>
        <div className="chauffeur__header">
          <h1 className="chauffeur__title">Ma tournée</h1>
          <p className="chauffeur__subtitle">Aucune tournée programmée aujourd'hui.</p>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="chauffeur__header">
        <h1 className="chauffeur__title">Ma tournée</h1>
        <p className="chauffeur__subtitle" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <TypeCollecteIcon code={typeCode} size={16} />
          {tournee.typeCollecteLibelle} · {tournee.camionImmatriculation}
          {tournee.zoneNom && ` · ${tournee.zoneNom}`}
        </p>
        {tourneeTerminee && (
          <span style={{
            display: "inline-flex", alignItems: "center", gap: 5,
            marginTop: 8, background: "color-mix(in srgb, var(--success) 12%, transparent)",
            border: "1px solid color-mix(in srgb, var(--success) 25%, transparent)", color: "var(--success)",
            borderRadius: 20, padding: "4px 12px", fontSize: 12, fontWeight: 600,
          }}>
            <IconCheck color="var(--success)" size={13} /> Tournée terminée
          </span>
        )}
      </div>

      {/* ── Démarrer la tournée ── */}
      {/* Visible uniquement avant toute validation d'arrêt (statut
          PLANIFIEE) — une fois EN_COURS, ce bloc disparaît et laisse
          place au fonctionnement existant (valider les arrêts, puis
          terminer la tournée une fois tous validés). */}
      {tourneePlanifiee && (
        <div className="chauffeur__demarrer">
          {demarrerError && (
            <div style={{ color: "var(--danger)", fontSize: 12, marginBottom: 8 }}>
              {demarrerError}
            </div>
          )}
          <Button
            variant="primary"
            fullWidth
            loading={isStarting}
            icon={<IconTruck color="currentColor" />}
            onClick={handleDemarrer}
          >
            {isStarting ? "Démarrage en cours..." : "Démarrer la tournée"}
          </Button>
        </div>
      )}

      {/* ── GPS Toggle ── */}
      <div className={`chauffeur__gps ${partageEnCours ? "chauffeur__gps--on" : "chauffeur__gps--off"}`}>
        <div className="chauffeur__gps-left">
          <div
            className="chauffeur__gps-icon"
            style={{
              background: partageEnCours ? "color-mix(in srgb, var(--success) 20%, transparent)"  : "var(--overlay-5)",
              border    : `1.5px solid ${partageEnCours ? "color-mix(in srgb, var(--success) 40%, transparent)" : "var(--overlay-8)"}`,
              boxShadow : partageEnCours ? "0 0 20px color-mix(in srgb, var(--success) 20%, transparent)" : "none",
            }}
          >
            <IconGps color={partageEnCours ? "var(--success)" : "#6b84a3"} />
          </div>
          <div>
            <div className="chauffeur__gps-title">Suivi GPS automatique</div>
            <div
              className="chauffeur__gps-desc"
              style={{ color: partageEnCours ? "var(--success)" : "#6b84a3" }}
            >
              {descriptionSuivi}
            </div>
          </div>
        </div>

        {/* Toggle switch */}
        <button
          className="toggle-switch"
          style={{ background: interrupteurAllume ? "var(--success)" : "var(--overlay-10)" }}
          onClick={() => setGpsOn(prev => !prev)}
          role="switch"
          aria-checked={interrupteurAllume}
          disabled={tourneeCloturee}
          aria-label="Suivi GPS automatique"
        >
          <div
            className="toggle-switch__thumb"
            style={{ left: interrupteurAllume ? 28 : 4 }}
          />
        </button>
      </div>

      {tourneeEnCours && gpsError && (
        <div style={{ color: "var(--danger)", fontSize: 12, margin: "-8px 0 16px" }}>
          {gpsError}
        </div>
      )}

      {/* ── Progression ── */}
      <div className="chauffeur__progress">
        <div className="chauffeur__progress-header">
          <span className="chauffeur__progress-title">Progression</span>
          <span className="chauffeur__progress-count">{done}/{total} arrêts validés</span>
        </div>
        <ProgressBar progress={progress} />
      </div>

      {/* ── Liste des arrêts ── */}
      <div className="chauffeur__arrets">
        <div className="chauffeur__arrets-header">Arrêts</div>
        {arretsListe.length === 0 && (
          <div style={{ padding: "16px 22px", color: "var(--text-secondary)", fontSize: 13 }}>
            Aucun arrêt sur cette tournée.
          </div>
        )}
        {arretsListe.map((arret, idx) => (
          <ArretItem
            key={arret.id}
            arret={arret}
            index={idx}
            isValidating={pendingArretIds.has(arret.id)}
            onValider={handleValider}
            onSignalerIncident={handleSignalerIncident}
            readOnly={tourneeCloturee || tourneePlanifiee}
          />
        ))}
      </div>

      {/* ── Terminer la tournée ── */}
      {!tourneeCloturee && tousArretsTermines && (
        <div className="chauffeur__terminer">
          {terminerError && (
            <div style={{ color: "var(--danger)", fontSize: 12, marginBottom: 8 }}>
              {terminerError}
            </div>
          )}
          <Button
            variant="primary"
            loading={isTerminating}
            onClick={handleTerminer}
          >
            {isTerminating ? "Clôture en cours..." : "Terminer la tournée"}
          </Button>
        </div>
      )}
    </div>
  );
}