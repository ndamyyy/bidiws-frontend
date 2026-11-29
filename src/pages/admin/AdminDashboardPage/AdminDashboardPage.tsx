// ============================================================
// BIDIWS — AdminDashboardPage
// Fichier : src/pages/admin/AdminDashboardPage/AdminDashboardPage.tsx
// ============================================================

import { useState, useEffect, JSX } from "react";
import { useNavigate } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import { useVilles } from "../../../hooks/useVilles";
import { useCamions } from "../../../hooks/useCamions";
import { useResidences } from "../../../hooks/useResidences";
import { useTournees } from "../../../hooks/useTournees";
import { getArretsByTournee } from "../../../api/arrets.api";
import { getSignalementsByStatut } from "../../../api/signalements.api";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import type { StatutSignalement } from "../../../types";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./AdminDashboardPage.css";
import { dateDuJourISO, formatDate, FORMAT_DATE_LONGUE } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// Pas de route "tous statuts confondus" côté backend (statut est un
// paramètre obligatoire, voir signalements.api.ts) — on interroge les
// 4 statuts séparément et on fusionne côté client.
const TOUS_STATUTS_SIGNALEMENT: StatutSignalement[] = ["OUVERT", "EN_TRAITEMENT", "RESOLU", "CLOS"];

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconCity = ({ color }: { color: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h1M9 13h1M9 17h1M14 9h1M14 13h1M14 17h1"/>
  </svg>
);

const IconTruck = ({ color, size = 18 }: { color: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="1" y="3" width="15" height="13"/>
    <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/>
    <circle cx="5.5" cy="18.5" r="2.5"/>
    <circle cx="18.5" cy="18.5" r="2.5"/>
  </svg>
);

const IconClock = ({ color }: { color: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <polyline points="12 6 12 12 16 14"/>
  </svg>
);

const IconHome = ({ color }: { color: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
    <polyline points="9 22 9 12 15 12 15 22"/>
  </svg>
);

const IconAlert = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

// ─────────────────────────────────────────
// LIBELLÉS TYPE DE SIGNALEMENT
// ─────────────────────────────────────────

const TYPE_SIGNALEMENT_LABEL: Record<string, string> = {
  BAC_PLEIN:      "Bac plein",
  DEPOT_SAUVAGE:  "Dépôt sauvage",
  BAC_ENDOMMAGE:  "Bac endommagé",
  BAC_NON_RENTRE: "Bac non rentré",
  AUTRE:          "Autre",
};

// ─────────────────────────────────────────
// COMPOSANT BARRE PROGRESSION CAMION
// ─────────────────────────────────────────

const TruckRoute = ({ progress, arrets }: { progress: number; arrets: number }) => {
  const stops = arrets > 1
    ? Array.from({ length: arrets }, (_, i) => Math.round((i / (arrets - 1)) * 100))
    : [];

  return (
    <div className="admin-truck-route">
      <div className="admin-truck-route__track">
        <div className="admin-truck-route__fill" style={{ width: `${progress}%` }} />
      </div>

      {stops.map((pos, i) => (
        <div
          key={i}
          className={`admin-truck-route__stop ${progress >= pos ? "admin-truck-route__stop--done" : "admin-truck-route__stop--pending"}`}
          style={{ left: `calc(2% + ${pos * 0.96}%)` }}
        />
      ))}

      <div className="admin-truck-route__truck" style={{ left: `calc(2% + ${progress * 0.96}%)` }}>
        <IconTruck color="#4caf50" size={22} />
      </div>

      <div className="admin-truck-route__labels">
        <span className="admin-truck-route__label-left">Départ</span>
        <span className="admin-truck-route__label-right">{progress}% complété</span>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────
// COMPOSANT STAT CARD avec compteur animé
// ─────────────────────────────────────────

const StatCard = ({
  label, value, color, bg, icon, delay,
}: {
  label : string;
  /** undefined : donnée indisponible (chargement ou erreur), jamais 0. */
  value : number | undefined;
  color : string;
  bg    : string;
  icon  : JSX.Element;
  delay : number;
}) => {
  const [displayed, setDisplayed] = useState(0);

  useEffect(() => {
    if (!value) return;
    let current = 0;
    const step = Math.max(Math.floor(800 / value), 16);
    const timer = setInterval(() => {
      current++;
      setDisplayed(current);
      if (current >= value) clearInterval(timer);
    }, step);
    return () => clearInterval(timer);
  }, [value]);

  return (
    <div className="admin-stat-card" style={{ animationDelay: `${delay}s` }}>
      <div className="admin-stat-card__top">
        <div className="admin-stat-card__icon" style={{ background: bg, border: `1px solid ${color}33` }}>
          {icon}
        </div>
        <span className="admin-stat-card__period">Aujourd'hui</span>
      </div>
      <div className="admin-stat-card__value" style={{ color }}>
        {value === undefined ? "—" : value === 0 ? 0 : displayed}
      </div>
      <div className="admin-stat-card__label">{label}</div>
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const date = dateDuJourISO();

  const requeteVilles     = useVilles();
  const requeteCamions    = useCamions();
  const requeteResidences = useResidences();
  const requeteTournees   = useTournees({ date });
  const { data: villes,     isLoading: isLoadingVilles }     = requeteVilles;
  const { data: camions,    isLoading: isLoadingCamions }    = requeteCamions;
  const { data: residences, isLoading: isLoadingResidences } = requeteResidences;
  const { data: tournees,   isLoading: isLoadingTournees }   = requeteTournees;
  const requetesEssentielles = [requeteVilles, requeteCamions, requeteResidences, requeteTournees];

  const tourneesListe = tournees ?? [];

  // ── Arrêts de chaque tournée du jour (une query par tournée) ──
  const arretsQueries = useQueries({
    queries: tourneesListe.map(t => ({
      queryKey: ["arrets", "tournee", t.id],
      queryFn: () => getArretsByTournee(t.id),
      enabled: !!tournees,
    })),
  });

  // ── Signalements récents : pas de route "tous statuts confondus"
  // côté backend (statut obligatoire) — une query par statut, fusion
  // côté client, tri par id décroissant (plus récent en premier). ──
  const signalementsQueries = useQueries({
    queries: TOUS_STATUTS_SIGNALEMENT.map(statut => ({
      queryKey: ["signalements", statut],
      queryFn: () => getSignalementsByStatut(statut),
    })),
  });

  const isLoadingSignalements = signalementsQueries.some(q => q.isLoading);
  const isErrorSignalements   = signalementsQueries.some(q => q.isLoadingError);

  const isChargementEssentiel =
    isLoadingVilles || isLoadingCamions || isLoadingResidences || isLoadingTournees;

  if (isChargementEssentiel) {
    return <LoadingSpinner />;
  }

  const tourneesEnCours = tournees?.filter(t => t.statut === 'EN_COURS').length;

  const today = formatDate(date, FORMAT_DATE_LONGUE);

  const signalementsRecents = signalementsQueries
    .flatMap(q => q.data ?? [])
    .sort((a, b) => b.id - a.id)
    .slice(0, 5);

  return (
    <div>

      {/* ── En-tête ── */}
      <div className="admin-dashboard__header">
        <div>
          <h1 className="admin-dashboard__title">Administration</h1>
          <div className="admin-dashboard__subtitle">
            <span style={{ textTransform: "capitalize" }}>{today}</span>
          </div>
        </div>
      </div>

      {requetesEssentielles.some(q => q.isLoadingError) && (
        <EtatErreur
          message="Certaines données n'ont pas pu être chargées : les compteurs concernés affichent « — »."
          onReessayer={() => reessayer(...requetesEssentielles)}
        />
      )}

      {/* ── Stats ── */}
      <div className="admin-dashboard__stats">
        <StatCard
          label="Villes" value={villes?.length}
          color="#5B6CFF" bg="rgba(91,108,255,0.12)"
          icon={<IconCity color="#5B6CFF" />} delay={0.05}
        />
        <StatCard
          label="Camions" value={camions?.length}
          color="#39FF8C" bg="rgba(57,255,140,0.12)"
          icon={<IconTruck color="#39FF8C" />} delay={0.10}
        />
        <StatCard
          label="Tournées en cours" value={tourneesEnCours}
          color="#5B6CFF" bg="rgba(91,108,255,0.12)"
          icon={<IconClock color="#5B6CFF" />} delay={0.15}
        />
        <StatCard
          label="Résidences" value={residences?.length}
          color="#39FF8C" bg="rgba(57,255,140,0.12)"
          icon={<IconHome color="#39FF8C" />} delay={0.20}
        />
      </div>

      {/* ── Tournées du jour ── */}
      <div className="admin-dashboard__tournees">
        <div className="admin-dashboard__section-header">
          <h2 className="admin-dashboard__section-title">Tournées du jour</h2>
        </div>

        {requeteTournees.isLoadingError ? (
          <EtatErreur
            message="Impossible de charger les tournées du jour."
            onReessayer={() => reessayer(requeteTournees)}
          />
        ) : tourneesListe.length === 0 ? (
          <div className="admin-dashboard__empty">Aucune tournée programmée aujourd'hui.</div>
        ) : null}

        {tourneesListe.map((t, i) => {
          const arretsListe = arretsQueries[i]?.data ?? [];
          const isLoadingArret = arretsQueries[i]?.isLoading ?? false;
          const done     = arretsListe.filter(a => a.statut === 'COLLECTE_CONFIRMEE').length;
          const total    = arretsListe.length;
          const progress = total > 0 ? Math.round((done / total) * 100) : 0;

          return (
            <div
              key={t.id}
              className={`admin-tournee-item ${t.statut === 'EN_COURS' ? 'admin-tournee-item--active' : ''}`}
            >
              <div className="admin-tournee-item__header">
                <div>
                  <div className="admin-tournee-item__name">{t.typeCollecteLibelle}</div>
                  <div className="admin-tournee-item__meta">
                    {t.chauffeurPrenom} {t.chauffeurNom} · {t.camionImmatriculation}
                    {t.zoneNom && ` · ${t.zoneNom}`}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="admin-tournee-item__count">
                    {arretsQueries[i]?.data ? `${done}/${total}` : isLoadingArret ? "…" : "Arrêts indisponibles"}
                  </span>
                  <StatutBadge statut={t.statut} />
                </div>
              </div>
              {arretsQueries[i]?.data && <TruckRoute progress={progress} arrets={total} />}
            </div>
          );
        })}
      </div>

      {/* ── Signalements récents ── */}
      <div className="admin-dashboard__signalements">
        <div className="admin-dashboard__signalements-header">
          <h2 className="admin-dashboard__section-title">Signalements récents</h2>
          <button
            className="admin-dashboard__see-all"
            onClick={() => navigate("/admin/signalements")}
          >
            Voir tout →
          </button>
        </div>

        {isLoadingSignalements && (
          <div className="admin-dashboard__empty" style={{ padding: "14px 22px" }}>
            Chargement des signalements…
          </div>
        )}

        {isErrorSignalements && (
          <div className="admin-dashboard__empty" style={{ padding: "0 22px" }}>
            <EtatErreur
              message="Impossible de charger tous les signalements : la liste peut être incomplète."
              onReessayer={() => reessayer(...signalementsQueries)}
            />
          </div>
        )}

        {!isLoadingSignalements && !isErrorSignalements && signalementsRecents.length === 0 && (
          <div className="admin-dashboard__empty" style={{ padding: "14px 22px" }}>
            Aucun signalement pour le moment.
          </div>
        )}

        {signalementsRecents.map((s) => (
          <div
            key={s.id}
            className="admin-signalement-item"
            role="button"
            tabIndex={0}
            onClick={() => navigate("/admin/signalements")}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              navigate("/admin/signalements");
            }}
            style={{ cursor: "pointer" }}
          >
            <div
              className="admin-signalement-item__icon"
              style={{
                background: s.statut === 'RESOLU' ? "rgba(76,175,80,0.15)" : "rgba(245,158,11,0.15)",
                border: `1px solid ${s.statut === 'RESOLU' ? "#4caf5044" : "#f59e0b44"}`,
              }}
            >
              <IconAlert color={s.statut === 'RESOLU' ? "#4caf50" : "#f59e0b"} />
            </div>
            <div className="admin-signalement-item__content">
              <div className="admin-signalement-item__msg">
                {TYPE_SIGNALEMENT_LABEL[s.type] ?? s.type}
                {s.residenceNom && ` — ${s.residenceNom}`}
              </div>
              <div className="admin-signalement-item__meta">
                {s.auteurPrenom} {s.auteurNom}
              </div>
            </div>
            <StatutBadge statut={s.statut} />
          </div>
        ))}
      </div>

    </div>
  );
}
