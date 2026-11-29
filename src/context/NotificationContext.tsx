// ============================================================
// BIDIWS — Contexte Notifications
// Fichier : src/context/NotificationContext.tsx
// ============================================================

import {
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { useAuth } from "../hooks/useAuth";
import { useWebSocket } from "../hooks/useWebSocket";
import { useToast } from "../hooks/useToast";
import {
  getNotificationsByDestinataire,
  marquerCommeLue,
} from "../api/notifications.api";
import type { Notification } from "../types";
import { NotificationContext, type NotificationContextType } from "./NotificationContextValue";

// ─────────────────────────────────────────
// PROVIDER
// ─────────────────────────────────────────

interface NotificationProviderProps {
  children: ReactNode;
}

export function NotificationProvider({ children }: NotificationProviderProps) {
  const { isAuthenticated, utilisateur } = useAuth();
  const { connected: wsConnected, subscribe } = useWebSocket();
  const toast = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [tentative, setTentative] = useState<number>(0);
  // Issue de la dernière tentative terminée, identifiée par sa clé : le
  // chargement et l'erreur en découlent sans état à synchroniser.
  const [resultat, setResultat] = useState<{ cle: string; echec: boolean } | null>(null);
  const cle = isAuthenticated && utilisateur ? `${utilisateur.id}:${tentative}` : null;
  const chargement = cle !== null && resultat?.cle !== cle;
  const erreurChargement = cle !== null && resultat?.cle === cle && resultat.echec;
  const recharger = useCallback((): void => setTentative((t) => t + 1), []);

  // ── Compter les non lues ──
  const nonLuesCount = notifications.filter((n) => !n.lu).length;

  // ── Ajouter une notification (reçue via WebSocket) ──
  const ajouterNotification = useCallback((notif: Notification): void => {
    setNotifications((prev) => [notif, ...prev]);
  }, []);

  // ── Marquer une notification comme lue (persisté côté serveur) ──
  const marquerLue = useCallback(
    async (id: number): Promise<void> => {
      if (!utilisateur) return;
      await marquerCommeLue(id, utilisateur.id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, lu: true } : n))
      );
    },
    [utilisateur]
  );

  // ── Marquer toutes comme lues (pas d'endpoint batch → une requête par notif) ──
  const marquerToutesLues = useCallback(async (): Promise<void> => {
    if (!utilisateur) return;
    const nonLues = notifications.filter((n) => !n.lu);
    if (nonLues.length === 0) return;

    await Promise.all(
      nonLues.map((n) => marquerCommeLue(n.id, utilisateur.id))
    );
    setNotifications((prev) => prev.map((n) => ({ ...n, lu: true })));
  }, [utilisateur, notifications]);

  // ── Charger l'historique au montage (ou repartir de zéro à la déconnexion) ──
  useEffect(() => {
    let cancelled = false;

    const charger = async (): Promise<void> => {
      if (!isAuthenticated || !utilisateur) {
        setNotifications([]);
        return;
      }
      try {
        const historique = await getNotificationsByDestinataire(utilisateur.id);
        if (cancelled) return;
        setNotifications(historique);
        setResultat({ cle: `${utilisateur.id}:${tentative}`, echec: false });
      } catch (e) {
        console.error("BIDIWS — Erreur chargement historique notifications", e);
        if (cancelled) return;
        setResultat({ cle: `${utilisateur.id}:${tentative}`, echec: true });
        toast.error("Impossible de charger vos notifications.");
      }
    };

    void charger();

    return () => {
      cancelled = true;
    };
    // toast volontairement exclu : sa référence change à chaque toast
    // affiché n'importe où dans l'app (ToastProvider re-render), ce qui
    // relancerait ce chargement d'historique sans rapport.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, utilisateur, tentative]);

  // ── Abonnement aux notifications personnelles ──
  // Chemin relatif "/user/queue/notifications" : rien n'y est inséré
  // (ni id ni email), c'est le mécanisme user-destination de Spring qui
  // route automatiquement vers la session authentifiée courante.
  useEffect(() => {
    if (!isAuthenticated || !utilisateur) return;

    const unsubscribe = subscribe("/user/queue/notifications", (payload) => {
      ajouterNotification(payload as Notification);
    });

    return unsubscribe;
  }, [isAuthenticated, utilisateur, subscribe, ajouterNotification]);

  const value: NotificationContextType = {
    notifications,
    nonLuesCount,
    wsConnected,
    chargement,
    erreurChargement,
    recharger,
    marquerLue,
    marquerToutesLues,
    ajouterNotification,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}
