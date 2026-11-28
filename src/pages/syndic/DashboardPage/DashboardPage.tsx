// ============================================================
// BIDIWS — DashboardPage (Syndic)
// Fichier : src/pages/syndic/DashboardPage/DashboardPage.tsx
// ============================================================

import { useState, useEffect, JSX }                from "react";
import { useQueries }                              from "@tanstack/react-query";
import { useAuth }                                 from "../../../hooks/useAuth";
import { useNotifications }                        from "../../../hooks/useNotifications";
import { useTournees }                             from "../../../hooks/useTournees";
import { useTypesCollecte }                        from "../../../hooks/useCalendrierCollecte";
import { getArretsByTournee }                      from "../../../api/arrets.api";
import { LoadingSpinner }                          from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { TypeCollecteIcon } from "../../../components/ui/TypeCollecteIcon/TypeCollecteIcon";
import type { Arret, Role }                        from "../../../types";
import "./DashboardPage.css";

// GET /tournees n'est ouvert qu'à ces rôles côté backend
// (TourneeController.getAll) : SYNDIC et BAILLEUR recevraient un 403.
const ROLES_AVEC_TOURNEES: Role[] = ["ADMIN", "MAIRIE"];

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconCheck = ({ color }: { color: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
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

const IconBell = ({ color }: { color: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
    <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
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
// BADGE STATUT
// ─────────────────────────────────────────

const Badge = ({ statut }: { statut: string }) => {
  // PLANIFIEE / EN_ATTENTE : statuts neutres, secondaires — seuls
  // badges de ce composant à reprendre l'accent de rôle
  // (--accent-role) plutôt qu'une couleur fixe ; les statuts
  // "actifs" (confirmé, en cours, terminée) restent sur leurs
  // couleurs sémantiques dédiées, inchangées.
  // Le TEXTE reste sur --text-secondary (neutre, garanti lisible dans
  // les deux thèmes) — seuls le fond et la bordure sont teintés par
  // --accent-role. Certaines couleurs de rôle (navy syndic, violet
  // mairie) ont un contraste texte < 2:1 sur fond de carte sombre —
  // testé au getComputedStyle, illisible en tant que texte plein.
  // borderColor séparé de color : sur var(--accent-role) on ne peut
  // pas concaténer un suffixe alpha hexa ("44") comme sur une couleur
  // fixe — color-mix() fait l'équivalent pour une custom property.
  const map: Record<string, { bg: string; color: string; borderColor: string; label: string }> = {
    COLLECTE_CONFIRMEE: { bg: "rgba(76,175,80,0.15)",  color: "#4caf50", borderColor: "#4caf5044", label: "Confirmé"   },
    EN_COURS:           { bg: "rgba(245,158,11,0.15)", color: "#f59e0b", borderColor: "#f59e0b44", label: "En cours"   },
    PLANIFIEE:          { bg: "color-mix(in srgb, var(--accent-role) 12%, transparent)", color: "var(--text-secondary)", borderColor: "color-mix(in srgb, var(--accent-role) 27%, transparent)", label: "Planifiée"  },
    TERMINEE:           { bg: "rgba(76,175,80,0.15)",  color: "#4caf50", borderColor: "#4caf5044", label: "Terminée"   },
    EN_ATTENTE:         { bg: "color-mix(in srgb, var(--accent-role) 12%, transparent)", color: "var(--text-secondary)", borderColor: "color-mix(in srgb, var(--accent-role) 27%, transparent)", label: "En attente" },
    ANNULEE:            { bg: "rgba(239,68,68,0.15)",  color: "#ef4444", borderColor: "#ef444444", label: "Annulée"    },
  };
  const s = map[statut] ?? map.EN_ATTENTE;
  return (
    <span className="dashboard__badge" style={{
      background: s.bg, color: s.color,
      border: `1px solid ${s.borderColor}`,
      borderRadius: 20, padding: "3px 10px",
      fontSize: 11, fontWeight: 600,
      display: "inline-flex", alignItems: "center", gap: 5,
    }}>
      <span style={{ width: 5, height: 5, borderRadius: "50%", background: s.color,
        display: "inline-block",
        ...(statut === "EN_COURS" ? { animation: "livePulse 1.4s infinite" } : {})
      }} />
      {s.label}
    </span>
  );
};

// ─────────────────────────────────────────
// COMPOSANT BARRE PROGRESSION CAMION
// ─────────────────────────────────────────

const TruckRoute = ({ progress, arrets }: { progress: number; arrets: number }) => {
  const stops = Array.from({ length: arrets }, (_, i) =>
    arrets === 1 ? 100 : Math.round((i / (arrets - 1)) * 100)
  );

  return (
    <div className="truck-route">
      {/* Track */}
      <div className="truck-route__track">
        <div className="truck-route__fill" style={{ width: `${progress}%` }} />
      </div>

      {/* Stops */}
      {stops.map((pos, i) => (
        <div
          key={i}
          className={`truck-route__stop ${progress >= pos ? "truck-route__stop--done" : "truck-route__stop--pending"}`}
          style={{ left: `calc(2% + ${pos * 0.96}%)` }}
        />
      ))}

      {/* Camion */}
      <div className="truck-route__truck" style={{ left: `calc(2% + ${progress * 0.96}%)` }}>
        <IconTruck color="#4caf50" size={22} />
      </div>

      {/* Labels */}
      <div className="truck-route__labels">
        <span className="truck-route__label-left">Départ</span>
        <span className="truck-route__label-right">{progress}% complété</span>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────
// COMPOSANT STAT CARD avec compteur animé
// ─────────────────────────────────────────

const StatCard = ({
  label, value, color, bg, icon, delay, periode,
}: {
  label : string;
  /** undefined : donnée indisponible (chargement ou erreur), jamais 0. */
  value : number | undefined;
  color : string;
  bg    : string;
  icon  : JSX.Element;
  delay : number;
  periode?: string;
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
    <div className="stat-card" style={{ animationDelay: `${delay}s` }}>
      <div className="stat-card__top">
        <div className="stat-card__icon" style={{ background: bg, border: `1px solid ${color}33` }}>
          {icon}
        </div>
        {periode && <span className="stat-card__period">{periode}</span>}
      </div>
      <div className="stat-card__value" style={{ color }}>
        {value === undefined ? "—" : value === 0 ? 0 : displayed}
      </div>
      <div className="stat-card__label">{label}</div>
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function DashboardPage() {
  const { utilisateur } = useAuth();
  const { notifications, nonLuesCount } = useNotifications();
  const peutVoirTournees = !!utilisateur && ROLES_AVEC_TOURNEES.includes(utilisateur.role);

  const now  = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const { data: tournees, isLoading: isLoadingTournees, isError: isErrorTournees } =
    useTournees({ date }, { enabled: peutVoirTournees });
  const { data: typesCollecte } = useTypesCollecte();
  const tourneesListe = tournees ?? [];

  const arretsQueries = useQueries({
    queries: tourneesListe.map(t => ({
      queryKey: ["arrets", "tournee", t.id],
      queryFn: () => getArretsByTournee(t.id),
    })),
  });

  if (isLoadingTournees) {
    return <LoadingSpinner />;
  }

  // Les totaux ne sont affichés que si toutes leurs sources ont répondu.
  const arretsComplets = !!tournees && arretsQueries.every(q => q.isSuccess);
  const tousLesArrets: Arret[] = arretsQueries.flatMap(q => q.data ?? []);
  const compterArrets = (statut: Arret["statut"]): number | undefined =>
    arretsComplets ? tousLesArrets.filter(a => a.statut === statut).length : undefined;

  // Déjà triées de la plus récente à la plus ancienne par le backend.
  const notificationsRecentes = notifications.slice(0, 5);

  const today = now.toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });

  return (
    <div>

      {/* ── En-tête ── */}
      <div className="dashboard__header">
        <div>
          <h1 className="dashboard__title">Tableau de bord</h1>
          <div className="dashboard__subtitle">
            <span style={{ textTransform: "capitalize" }}>{today}</span>
          </div>
        </div>
      </div>

      {/* ── Stats ── */}
      <div className="dashboard__stats">
        {peutVoirTournees && (
          <>
            <StatCard
              label="Collectes confirmées" value={compterArrets("COLLECTE_CONFIRMEE")}
              color="#39FF8C" bg="rgba(57,255,140,0.12)" periode="Aujourd'hui"
              icon={<IconCheck color="#39FF8C" />} delay={0.05}
            />
            <StatCard
              label="Tournées en cours" value={tournees?.filter(t => t.statut === "EN_COURS").length}
              color="#5B6CFF" bg="rgba(91,108,255,0.12)" periode="Aujourd'hui"
              icon={<IconTruck color="#5B6CFF" />} delay={0.10}
            />
            <StatCard
              label="Arrêts en attente" value={compterArrets("EN_ATTENTE")}
              color="#39FF8C" bg="rgba(57,255,140,0.12)" periode="Aujourd'hui"
              icon={<IconClock color="#39FF8C" />} delay={0.15}
            />
          </>
        )}
        <StatCard
          label="Alertes non lues" value={nonLuesCount}
          color="#5B6CFF" bg="rgba(91,108,255,0.12)"
          icon={<IconBell color="#5B6CFF" />} delay={0.20}
        />
      </div>

      {/* ── Progression tournées ── */}
      <div className="dashboard__tournees">
        <div className="dashboard__section-header">
          <h2 className="dashboard__section-title">Progression des tournées</h2>
        </div>

        {!peutVoirTournees ? (
          <div className="dashboard__empty">
            Le suivi des tournées n'est pas encore disponible pour votre rôle.
          </div>
        ) : isErrorTournees ? (
          <div className="dashboard__empty">Impossible de charger les tournées du jour.</div>
        ) : tourneesListe.length === 0 ? (
          <div className="dashboard__empty">Aucune tournée programmée aujourd'hui.</div>
        ) : null}

        {tourneesListe.map((t, i) => {
          const requete  = arretsQueries[i];
          const arrets   = requete?.data;
          const done     = arrets?.filter(a => a.statut === "COLLECTE_CONFIRMEE").length ?? 0;
          const progress = arrets?.length ? Math.round((done / arrets.length) * 100) : 0;
          const typeCode = typesCollecte?.find(tc => tc.id === t.typeCollecteId)?.code;
          return (
            <div key={t.id} className="tournee-item">
              <div className="tournee-item__header">
                <div>
                  <div className="tournee-item__name" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <TypeCollecteIcon code={typeCode} size={16} />
                    {t.typeCollecteLibelle}
                  </div>
                  <div className="tournee-item__meta">
                    {t.chauffeurPrenom} {t.chauffeurNom} · {t.camionImmatriculation}
                    {t.zoneNom && ` · ${t.zoneNom}`}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span className="tournee-item__count" style={{ color: "#4caf50" }}>
                    {arrets ? `${done}/${arrets.length}` : requete?.isError ? "—" : "…"}
                  </span>
                  <Badge statut={t.statut} />
                </div>
              </div>
              {arrets && arrets.length > 0 && <TruckRoute progress={progress} arrets={arrets.length} />}
            </div>
          );
        })}
      </div>

      {/* ── Activité récente ── */}
      <div className="dashboard__activity">
        <div className="dashboard__activity-header">
          <h2 className="dashboard__section-title">Activité récente</h2>
        </div>
        {notificationsRecentes.length === 0 && (
          <div className="dashboard__empty dashboard__empty--activity">Aucune notification.</div>
        )}
        {notificationsRecentes.map((n) => (
          <div key={n.id} className="activity-item">
            <div
              className="activity-item__icon"
              style={{
                background: n.type === 'COLLECTE_CONFIRMEE'
                  ? "rgba(76,175,80,0.15)"
                  : "rgba(245,158,11,0.15)",
                border: `1px solid ${n.type === 'COLLECTE_CONFIRMEE' ? "#4caf5044" : "#f59e0b44"}`,
              }}
            >
              {n.type === 'COLLECTE_CONFIRMEE'
                ? <IconCheck color="#4caf50" />
                : <IconAlert color="#f59e0b" />
              }
            </div>
            <div className="activity-item__content">
              <div className={`activity-item__msg ${n.lu ? "activity-item__msg--read" : ""}`}>
                {n.message}
              </div>
              {n.heureEnvoi && (
                <div className="activity-item__time">
                  {new Date(n.heureEnvoi).toLocaleString("fr-FR", {
                    day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
                  })}
                </div>
              )}
            </div>
            {!n.lu && <div className="activity-item__dot" />}
          </div>
        ))}
      </div>

    </div>
  );
}
