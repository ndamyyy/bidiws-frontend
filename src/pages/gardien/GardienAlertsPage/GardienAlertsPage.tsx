// ============================================================
// BIDIWS — GardienAlertsPage
// Fichier : src/pages/gardien/GardienAlertsPage/GardienAlertsPage.tsx
// Vue complète des notifications (contrairement à GardienHomePage, qui
// n'en montre qu'un aperçu). NotifItem dupliqué depuis NotificationsPage
// (syndic) plutôt que partagé — pas exporté là-bas, et même politique
// que le reste des pages cette session.
// ============================================================

import { useState, type JSX } from "react";
import { useNotifications } from "../../../hooks/useNotifications";
import { StaggerContainer, StaggerItem } from "../../../components/ui/StaggerContainer/StaggerContainer";
import { FilterGroup } from "../../../components/ui/FilterGroup/FilterGroup";
import { useToast } from "../../../hooks/useToast";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import type { Notification } from "../../../types";
import "./GardienAlertsPage.css";
import { formatDateHeure } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import type { KeyboardEvent } from "react";

// ─────────────────────────────────────────
// ICÔNES
// ─────────────────────────────────────────

const IconCheck = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const IconAlert = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const IconInfo = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <line x1="12" y1="8" x2="12" y2="12"/>
    <line x1="12" y1="16" x2="12.01" y2="16"/>
  </svg>
);

// ─────────────────────────────────────────
// CONFIG PAR TYPE
// ─────────────────────────────────────────

const typeConfig: Record<string, { bg: string; border: string; color: string; icon: JSX.Element }> = {
  COLLECTE_CONFIRMEE: { bg: "rgba(76,175,80,0.12)",  border: "rgba(76,175,80,0.25)",  color: "#4caf50", icon: <IconCheck color="#4caf50" /> },
  COLLECTE_PROBABLE:  { bg: "rgba(33,150,243,0.12)", border: "rgba(33,150,243,0.25)", color: "#2196f3", icon: <IconInfo color="#2196f3" /> },
  APPROCHE:            { bg: "rgba(245,158,11,0.12)", border: "rgba(245,158,11,0.25)", color: "#f59e0b", icon: <IconAlert color="#f59e0b" /> },
  NON_PASSAGE:         { bg: "rgba(239,68,68,0.12)",  border: "rgba(239,68,68,0.25)",  color: "#ef4444", icon: <IconAlert color="#ef4444" /> },
  RAPPEL_BAC:          { bg: "rgba(156,39,176,0.12)", border: "rgba(156,39,176,0.25)", color: "#9c27b0", icon: <IconAlert color="#9c27b0" /> },
  INCIDENT:            { bg: "rgba(239,68,68,0.12)",  border: "rgba(239,68,68,0.25)",  color: "#ef4444", icon: <IconAlert color="#ef4444" /> },
};

// ─────────────────────────────────────────
// ITEM NOTIFICATION
// ─────────────────────────────────────────

const NotifItem = ({ notif, onRead }: { notif: Notification; onRead: (id: number) => void }) => {
  const cfg = typeConfig[notif.type] ?? typeConfig.APPROCHE;

  return (
    <div
      className={`g-notif-item ${!notif.lu ? "g-notif-item--unread" : ""}`}
      // Seule une notification non lue est une action : la marquer lue.
      {...(!notif.lu && {
        role: "button",
        tabIndex: 0,
        onClick: () => onRead(notif.id),
        onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          onRead(notif.id);
        },
      })}
    >
      {!notif.lu && <span className="sr-only">Non lue, activer pour marquer comme lue.</span>}
      <div className="g-notif-item__icon" style={{ background: cfg.bg, border: `1px solid ${cfg.border}` }}>
        {cfg.icon}
      </div>

      <div className="g-notif-item__body">
        <div className={`g-notif-item__titre ${!notif.lu ? "g-notif-item__titre--unread" : ""}`}>
          {notif.titre}
        </div>
        <div className="g-notif-item__message">{notif.message}</div>
        <div className="g-notif-item__footer">
          <span>{formatDateHeure(notif.heureEnvoi, undefined, "Date inconnue")}</span>
          <span>{notif.canal}</span>
        </div>
      </div>

      {!notif.lu && <div className="g-notif-item__dot" />}
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

type Filtre = "TOUTES" | "NON_LUES" | "LUES";

export default function GardienAlertsPage() {
  const { notifications, nonLuesCount, marquerLue, marquerToutesLues,
    chargement, erreurChargement, recharger } = useNotifications();
  const toast = useToast();
  const [filtre, setFiltre] = useState<Filtre>("TOUTES");
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);

  const handleRead = (id: number): void => {
    marquerLue(id).catch(e => {
      console.error("BIDIWS — Erreur marquerLue", e);
      toast.error(extractErrorMessage(e, "Impossible de marquer l'alerte comme lue."));
    });
  };

  const handleToutLire = async (): Promise<void> => {
    setIsMarkingAll(true);
    try {
      await marquerToutesLues();
    } catch (e) {
      console.error("BIDIWS — Erreur marquerToutesLues", e);
      toast.error(extractErrorMessage(e, "Impossible de marquer les alertes comme lues."));
    } finally {
      setIsMarkingAll(false);
    }
  };

  const notificationsFiltrees = notifications.filter(n => {
    if (filtre === "NON_LUES") return !n.lu;
    if (filtre === "LUES") return n.lu;
    return true;
  });

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="gardien-alerts__header">
        <div>
          <h1 className="gardien-alerts__title">Mes alertes</h1>
          <p className="gardien-alerts__subtitle">
            {chargement || erreurChargement
              ? "Alertes indisponibles pour le moment"
              : nonLuesCount > 0 ? `${nonLuesCount} non lue${nonLuesCount > 1 ? "s" : ""}` : "Tout est lu"}
          </p>
        </div>
        {nonLuesCount > 0 && (
          <button className="gardien-alerts__tout-lire" onClick={handleToutLire} disabled={isMarkingAll}>
            {isMarkingAll ? "Mise à jour..." : "Tout marquer comme lu"}
          </button>
        )}
      </div>

      {/* ── Filtre ── */}
      <FilterGroup
        className="gardien-alerts__filters"
        options={[
          { value: "TOUTES" as const, label: "Toutes" },
          { value: "NON_LUES" as const, label: "Non lues" },
          { value: "LUES" as const, label: "Lues" },
        ]}
        value={filtre}
        onChange={setFiltre}
      />

      {erreurChargement && (
        <EtatErreur message="Impossible de charger vos alertes." onReessayer={recharger} />
      )}

      {/* ── Liste ── */}
      {chargement ? (
        <LoadingSpinner />
      ) : erreurChargement && notifications.length === 0 ? null : notificationsFiltrees.length === 0 ? (
        <div className="gardien-alerts__empty">
          {filtre === "NON_LUES"
            ? "Aucune alerte non lue."
            : filtre === "LUES"
            ? "Aucune alerte lue."
            : "Aucune alerte pour le moment."
          }
        </div>
      ) : (
        <StaggerContainer className="gardien-alerts__list">
          {notificationsFiltrees.map(n => (
            <StaggerItem key={n.id}>
              <NotifItem notif={n} onRead={handleRead} />
            </StaggerItem>
          ))}
        </StaggerContainer>
      )}
    </div>
  );
}
