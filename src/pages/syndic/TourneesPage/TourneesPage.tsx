// ============================================================
// BIDIWS — TourneesPage (Syndic)
// Fichier : src/pages/syndic/TourneesPage/TourneesPage.tsx
// ============================================================

import { useState }                          from "react";
import { useQueryClient, useQueries }        from "@tanstack/react-query";
import { useTournees }                       from "../../../hooks/useTournees";
import { useTypesCollecte }                  from "../../../hooks/useCalendrierCollecte";
import { getArretsByTournee }                from "../../../api/arrets.api";
import { LoadingSpinner }                    from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { TypeCollecteIcon }                  from "../../../components/ui/TypeCollecteIcon/TypeCollecteIcon";
import { AnimatedCard }                      from "../../../components/ui/AnimatedCard/AnimatedCard";
import { Button }                            from "../../../components/ui/Button/Button";
import { useToast }                          from "../../../hooks/useToast";
import { extractErrorMessage }               from "../../../utils/extractErrorMessage";
import { validerArretOffline, OfflineQueuedError } from "../../../utils/offlineQueue";
import type { Arret }                        from "../../../types";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./TourneesPage.css";
import { dateDuJourISO, formatHeure } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconCheck = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const IconClock = ({ color }: { color: string }) => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
  </svg>
);

const IconTruck = ({ color }: { color: string }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13"/>
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
    <circle cx="5.5" cy="18.5" r="2.5"/>
    <circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
);

const IconBolt = ({ color }: { color: string }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>
  </svg>
);

// ─────────────────────────────────────────
// SCORE CONFIANCE
// ─────────────────────────────────────────

const ScoreBadge = ({ score }: { score: number }) => {
  const cls = score >= 80 ? "high" : score >= 50 ? "medium" : "low";
  return (
    <span className={`score-badge score-badge--${cls}`}>
      <IconBolt color="currentColor" />
      {score}%
    </span>
  );
};

// ─────────────────────────────────────────
// ARRET ITEM
// ─────────────────────────────────────────

const ArretItem = ({
  arret,
  index,
  isValidating,
  onValider,
}: {
  arret       : Arret;
  index       : number;
  isValidating: boolean;
  onValider   : (id: number) => void;
}) => {
  const isDone    = arret.statut === 'COLLECTE_CONFIRMEE';
  const isEnCours = arret.statut === 'EN_APPROCHE' || arret.statut === 'COLLECTE_PROBABLE';

  const stepClass = isDone
    ? "arret-item__step--done"
    : isEnCours
    ? "arret-item__step--en-cours"
    : "arret-item__step--pending";

  return (
    <div className={`arret-item ${isEnCours ? "arret-item--en-cours" : ""}`}>
      {/* Étape */}
      <div className={`arret-item__step ${stepClass}`}>
        {isDone
          ? <IconCheck color="#4caf50" />
          : <span style={{ color: isEnCours ? "#f59e0b" : "#6b84a3" }}>{index + 1}</span>
        }
      </div>

      {/* Info résidence */}
      <div className="arret-item__info">
        <div className="arret-item__name">{arret.residenceNom}</div>
        <div className="arret-item__addr">{arret.residenceAdresse}</div>
        {arret.typesConteneurs && (
          <div className="arret-item__tags">
            {arret.typesConteneurs.split(",").map((c, i) => (
              <span key={i} className="arret-item__tag">{c.trim()}</span>
            ))}
          </div>
        )}
        {arret.heureCollecte && (
          <div className="arret-item__time">
            <IconClock color="#6b84a3" />
            Collecté à {formatHeure(arret.heureCollecte)}
            {arret.modeDetection && ` · via ${arret.modeDetection.replace("_", " ")}`}
          </div>
        )}
        {arret.heureEstimee && !arret.heureCollecte && (
          <div className="arret-item__time">
            <IconClock color="#6b84a3" />
            Estimé à {formatHeure(arret.heureEstimee)}
          </div>
        )}
      </div>

      {/* Droite */}
      <div className="arret-item__right">
        <StatutBadge statut={arret.statut} />
        {arret.scoreConfiance > 0 && <ScoreBadge score={arret.scoreConfiance} />}
        {arret.statut === 'EN_ATTENTE' && (
          <Button
            variant="primary"
            size="sm"
            loading={isValidating}
            icon={<IconCheck color="currentColor" />}
            onClick={() => onValider(arret.id)}
          >
            {isValidating ? "Validation..." : "Valider"}
          </Button>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function TourneesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [pendingArretIds, setPendingArretIds] = useState<Set<number>>(new Set());

  const date = dateDuJourISO();

  const requeteTournees = useTournees({ date });
  const { data: tournees, isLoading: isLoadingTournees, isLoadingError: isErrorTournees } = requeteTournees;
  const { data: typesCollecte } = useTypesCollecte();

  // ── Arrêts de chaque tournée, une query par tournée (useQueries, pas
  //    de hook dans une boucle .map()) ──
  const arretsQueries = useQueries({
    queries: (tournees ?? []).map(t => ({
      queryKey: ["arrets", "tournee", t.id],
      queryFn: () => getArretsByTournee(t.id),
      enabled: !!tournees,
    })),
  });

  // ── Valider un arrêt : appel serveur réel, puis invalide toutes les
  //    queries d'arrêts (plus simple/sûr que de retrouver la tournée
  //    précise contenant cet arrêt) ──
  const handleValider = async (arretId: number): Promise<void> => {
    setPendingArretIds(prev => new Set(prev).add(arretId));
    try {
      await validerArretOffline(arretId, 'COLLECTE_CONFIRMEE');
      toast.success("Arrêt validé.");
      await queryClient.invalidateQueries({ queryKey: ["arrets", "tournee"] });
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

  if (isLoadingTournees) {
    return <LoadingSpinner />;
  }

  // Sans ce garde, une requête en erreur (data: undefined) retombait
  // silencieusement sur "Aucune tournée programmée" — indiscernable
  // d'une vraie journée sans tournée, sans log console (pas un throw,
  // ErrorBoundary ne le voit jamais) et sans message explicite.
  if (isErrorTournees) {
    return (
      <div>
        <div className="tournees__header">
          <h1 className="tournees__title">Tournées du jour</h1>
        </div>
        <EtatErreur message="Impossible de charger les tournées." onReessayer={() => reessayer(requeteTournees)} />
      </div>
    );
  }

  const tourneesListe = tournees ?? [];

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="tournees__header">
        <div>
          <h1 className="tournees__title">Tournées du jour</h1>
          <p className="tournees__subtitle">
            {tourneesListe.length} tournée{tourneesListe.length > 1 ? "s" : ""} planifiée{tourneesListe.length > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {tourneesListe.length === 0 && (
        <div style={{ padding: "24px 0", color: "var(--text-secondary)", fontSize: 13 }}>
          Aucune tournée programmée aujourd'hui.
        </div>
      )}

      {/* ── Tournées ── */}
      {tourneesListe.map((t, i) => {
        const arretsQuery    = arretsQueries[i];
        const arretsListe    = arretsQuery?.data ?? [];
        const isLoadingArret = arretsQuery?.isLoading ?? false;
        const done  = arretsListe.filter(a => a.statut === 'COLLECTE_CONFIRMEE').length;
        const total = arretsListe.length;
        const typeCode = typesCollecte?.find(tc => tc.id === t.typeCollecteId)?.code;
        return (
          <AnimatedCard key={t.id} className="tournee-card" delay={i * 0.06} glow={false}>
            {/* Header */}
            <div className="tournee-card__head">
              <div className="tournee-card__head-left">
                <div className="tournee-card__type" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <TypeCollecteIcon code={typeCode} size={16} />
                  {t.typeCollecteLibelle}
                </div>
                <div className="tournee-card__meta">
                  <IconTruck color="#6b84a3" />
                  {t.chauffeurPrenom} {t.chauffeurNom}
                  &nbsp;·&nbsp; {t.camionImmatriculation}
                  {t.zoneNom && <>&nbsp;·&nbsp; {t.zoneNom}</>}
                </div>
              </div>
              <div className="tournee-card__head-right">
                <span style={{ fontSize: 13, color: "var(--signal)", fontWeight: 700 }}>
                  {arretsQuery?.data ? `${done}/${total} arrêts` : "Arrêts —"}
                </span>
                <StatutBadge statut={t.statut} />
              </div>
            </div>

            {/* Arrêts */}
            {arretsQuery?.isLoadingError ? (
              <div style={{ padding: "0 22px" }}>
                <EtatErreur
                  message="Impossible de charger les arrêts de cette tournée."
                  onReessayer={() => reessayer(arretsQuery)}
                />
              </div>
            ) : arretsQuery?.data && total === 0 ? (
              <div style={{ padding: "16px 22px", color: "var(--text-secondary)", fontSize: 13 }}>
                Aucun arrêt sur cette tournée.
              </div>
            ) : isLoadingArret && arretsListe.length === 0 ? (
              <div style={{ padding: "16px 22px", color: "var(--text-secondary)", fontSize: 13 }}>
                Chargement des arrêts…
              </div>
            ) : (
              arretsListe.map((arret, idx) => (
                <ArretItem
                  key={arret.id}
                  arret={arret}
                  index={idx}
                  isValidating={pendingArretIds.has(arret.id)}
                  onValider={handleValider}
                />
              ))
            )}
          </AnimatedCard>
        );
      })}
    </div>
  );
}