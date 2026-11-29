// ============================================================
// BIDIWS — ChauffeurGpsPage
// Fichier : src/pages/chauffeur/ChauffeurGpsPage/ChauffeurGpsPage.tsx
// Pas de librairie de carte dans le projet (Leaflet/Mapbox/Google Maps
// absents) — vraie carte interactive hors scope, timeline verticale à
// la place. Aucune géolocalisation ici : le partage de position se pilote
// uniquement depuis ChauffeurTourneePage.
// ============================================================

import { useNavigate } from "react-router-dom";
import { useAuth } from "../../../hooks/useAuth";
import { useMaTourneeAujourdhui } from "../../../hooks/useTournees";
import { choisirTournee } from "../../../utils/choisirTournee";
import { useArretsByTournee } from "../../../hooks/useArrets";
import { useTypesCollecte } from "../../../hooks/useCalendrierCollecte";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { TypeCollecteIcon } from "../../../components/ui/TypeCollecteIcon/TypeCollecteIcon";
import { StaggerContainer, StaggerItem } from "../../../components/ui/StaggerContainer/StaggerContainer";
import { Button } from "../../../components/ui/Button/Button";
import type { Arret } from "../../../types";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./ChauffeurGpsPage.css";
import { formatHeure } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconCheck = ({ color, size = 14 }: { color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

// ─────────────────────────────────────────
// LIGNE TIMELINE
// ─────────────────────────────────────────

const TimelineItem = ({
  arret,
  index,
  isCurrent,
  isLast,
}: {
  arret     : Arret;
  index     : number;
  isCurrent : boolean;
  isLast    : boolean;
}) => {
  const isDone = arret.statut === 'COLLECTE_CONFIRMEE';
  const markerClass = isDone
    ? "chauffeur-gps__marker--done"
    : isCurrent
    ? "chauffeur-gps__marker--current"
    : "chauffeur-gps__marker--pending";

  return (
    <div className="chauffeur-gps__item">
      <div className="chauffeur-gps__marker-col">
        <div className={`chauffeur-gps__marker ${markerClass}`}>
          {isDone ? <IconCheck color="#4caf50" /> : index + 1}
        </div>
        {!isLast && (
          <div className={`chauffeur-gps__line ${isDone ? "chauffeur-gps__line--done" : ""}`} />
        )}
      </div>

      <div className="chauffeur-gps__item-content" style={{ paddingBottom: isLast ? 0 : undefined }}>
        <div className="chauffeur-gps__item-name">{arret.residenceNom}</div>
        {arret.residenceAdresse && (
          <div className="chauffeur-gps__item-addr">{arret.residenceAdresse}</div>
        )}
        {arret.heureCollecte ? (
          <div className="chauffeur-gps__item-heure">
            ✓ Collecté à {formatHeure(arret.heureCollecte)}
          </div>
        ) : arret.heureEstimee ? (
          <div className="chauffeur-gps__item-heure">
            Estimé à {formatHeure(arret.heureEstimee)}
          </div>
        ) : null}
        <div className="chauffeur-gps__item-badge">
          <StatutBadge statut={arret.statut} />
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function ChauffeurGpsPage() {
  const { utilisateur } = useAuth();
  const navigate = useNavigate();

  const chauffeurId = utilisateur?.id;
  const requeteTournees = useMaTourneeAujourdhui(chauffeurId);
  const { data: tournees, isLoading: isLoadingTournees } = requeteTournees;
  const tournee = choisirTournee(tournees);
  const { data: typesCollecte } = useTypesCollecte();
  const typeCode = typesCollecte?.find(tc => tc.id === tournee?.typeCollecteId)?.code;

  const requeteArrets = useArretsByTournee(tournee?.id);
  const { data: arrets, isLoading: isLoadingArrets } = requeteArrets;

  const isChargement = isLoadingTournees || isLoadingArrets;

  if (isChargement) {
    return <LoadingSpinner />;
  }

  if (requeteTournees.isLoadingError || requeteArrets.isLoadingError) {
    return (
      <div>
        <div className="chauffeur-gps__header">
          <h1 className="chauffeur-gps__title">Suivi GPS</h1>
        </div>
        <EtatErreur
          message="Impossible de charger la tournée."
          onReessayer={() => reessayer(requeteTournees, requeteArrets)}
        />
      </div>
    );
  }

  if (!tournee) {
    return (
      <div>
        <div className="chauffeur-gps__header">
          <h1 className="chauffeur-gps__title">Suivi GPS</h1>
          <p className="chauffeur-gps__subtitle">Aucune tournée programmée aujourd'hui.</p>
        </div>
      </div>
    );
  }

  // ── Ordre de la tournée + arrêt "en cours" = premier non collecté ──
  const arretsListe = [...(arrets ?? [])].sort((a, b) => a.ordre - b.ordre);
  const currentIndex = arretsListe.findIndex(a => a.statut !== 'COLLECTE_CONFIRMEE');

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="chauffeur-gps__header">
        <h1 className="chauffeur-gps__title">Suivi GPS</h1>
        <p className="chauffeur-gps__subtitle" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <TypeCollecteIcon code={typeCode} size={16} />
          {tournee.typeCollecteLibelle} · {tournee.camionImmatriculation}
          {tournee.zoneNom && ` · ${tournee.zoneNom}`}
        </p>
      </div>

      {/* ── Partage de position : renvoi vers la page qui le fait vraiment ── */}
      <div className="chauffeur-gps__partage">
        <p>
          Le partage de position s'active depuis «&nbsp;Ma tournée&nbsp;», uniquement
          pendant une tournée en cours et tant que cette page reste ouverte.
        </p>
        <Button variant="secondary" size="sm" onClick={() => navigate("/chauffeur/tournee")}>
          Ouvrir Ma tournée
        </Button>
      </div>

      {/* ── Timeline ── */}
      <h2 className="chauffeur-gps__section-title">Trajet de la tournée</h2>
      {arretsListe.length === 0 ? (
        <div className="chauffeur-gps__empty">Aucun arrêt sur cette tournée.</div>
      ) : (
        <StaggerContainer className="chauffeur-gps__timeline">
          {arretsListe.map((arret, idx) => (
            <StaggerItem key={arret.id}>
              <TimelineItem
                arret={arret}
                index={idx}
                isCurrent={idx === currentIndex}
                isLast={idx === arretsListe.length - 1}
              />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </div>
  );
}
