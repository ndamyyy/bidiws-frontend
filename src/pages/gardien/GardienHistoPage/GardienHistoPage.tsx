// ============================================================
// BIDIWS — GardienHistoPage
// Fichier : src/pages/gardien/GardienHistoPage/GardienHistoPage.tsx
// Historique complet des arrêts de la résidence du gardien (contrairement
// à GardienHomePage, qui n'affiche que le plus récent).
// ============================================================

import { useAuth } from "../../../hooks/useAuth";
import { useResidencesGardien } from "../../../hooks/useResidences";
import { useArretsByResidence } from "../../../hooks/useArrets";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { StaggerContainer, StaggerItem } from "../../../components/ui/StaggerContainer/StaggerContainer";
import type { Arret } from "../../../types";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./GardienHistoPage.css";
import { formatDateHeure } from "../../../utils/dates";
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
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <polyline points="12 6 12 12 16 14"/>
  </svg>
);

// ─────────────────────────────────────────
// LIBELLÉS MODE DE DÉTECTION
// ─────────────────────────────────────────

const MODE_DETECTION_LABEL: Record<string, string> = {
  GPS_AUTO:              "GPS automatique",
  VALIDATION_CHAUFFEUR:  "Validation chauffeur",
  CAPTEUR_BENNE:         "Capteur benne",
  RFID:                  "RFID",
  COMMUNAUTAIRE:         "Signalement communautaire",
};

// ─────────────────────────────────────────
// LIGNE HISTORIQUE
// ─────────────────────────────────────────

const HistoItem = ({ arret }: { arret: Arret }) => {
  const isDone = arret.statut === 'COLLECTE_CONFIRMEE';
  const dateAffichee = arret.heureCollecte ?? arret.heureEstimee;

  return (
    <div className="gardien-histo-item">
      <div
        className="gardien-histo-item__icon"
        style={{
          background: isDone ? "rgba(76,175,80,0.15)" : "rgba(107,132,163,0.12)",
          border: `1px solid ${isDone ? "#4caf5044" : "#6b84a344"}`,
        }}
      >
        {isDone ? <IconCheck color="#4caf50" /> : <IconClock color="#6b84a3" />}
      </div>

      <div className="gardien-histo-item__body">
        <div className="gardien-histo-item__date">
          {formatDateHeure(dateAffichee, { weekday: "short", day: "numeric", month: "short" }, "Date inconnue")}
        </div>
        {arret.modeDetection && (
          <div className="gardien-histo-item__mode">
            {MODE_DETECTION_LABEL[arret.modeDetection] ?? arret.modeDetection}
          </div>
        )}
      </div>

      <StatutBadge statut={arret.statut} />
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function GardienHistoPage() {
  const { utilisateur } = useAuth();

  const gardienId = utilisateur?.id;
  const requeteResidences = useResidencesGardien(gardienId);
  const { data: residencesGardien, isLoading: isLoadingResidences } = requeteResidences;

  const residenceLien = residencesGardien?.find(r => r.principal) ?? residencesGardien?.[0];
  const residenceId   = residenceLien?.residenceId;

  const requeteArrets = useArretsByResidence(residenceId);
  const { data: arrets, isLoading: isLoadingArrets } = requeteArrets;

  const isChargement = isLoadingResidences || isLoadingArrets;

  if (isChargement) {
    return <LoadingSpinner />;
  }

  if (requeteResidences.isLoadingError || requeteArrets.isLoadingError) {
    return (
      <div>
        <div className="gardien-histo__header">
          <h1 className="gardien-histo__title">Historique</h1>
        </div>
        <EtatErreur
          message="Impossible de charger l'historique."
          onReessayer={() => reessayer(requeteResidences, requeteArrets)}
        />
      </div>
    );
  }

  // Le plus récent en premier — pas de champ date exploitable sur
  // Arret, id décroissant comme proxy (même logique pragmatique que
  // GardienHomePage/ResidencesPage).
  const arretsListe = [...(arrets ?? [])].sort((a, b) => b.id - a.id);

  return (
    <div>
      <div className="gardien-histo__header">
        <h1 className="gardien-histo__title">Historique</h1>
        <p className="gardien-histo__subtitle">
          {residenceLien?.residenceNom ?? "Résidence non assignée"}
        </p>
      </div>

      {arretsListe.length === 0 ? (
        <div className="gardien-histo__empty">Aucun passage enregistré pour le moment.</div>
      ) : (
        <StaggerContainer className="gardien-histo__list">
          {arretsListe.map(arret => (
            <StaggerItem key={arret.id}>
              <HistoItem arret={arret} />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </div>
  );
}
