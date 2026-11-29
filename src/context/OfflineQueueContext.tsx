// ============================================================
// BIDIWS — Contexte File hors-ligne
// Fichier : src/context/OfflineQueueContext.tsx
// Reflète en état React la file persistée dans offlineQueue.ts (les
// wrappers *Offline y écrivent directement, hors de tout composant) et
// déclenche le rejeu automatique au retour en ligne ou à la connexion
// d'un compte. Tout ce qui est exposé concerne le seul compte connecté.
// Même structure (contexte + provider + hook dédié) que
// NotificationContext.
// ============================================================

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { useToast } from "../hooks/useToast";
import { compteActif } from "../utils/compteActif";
import {
  fileDuCompteActif, isolerActionsSansAuteur, rejeuEnCours, replayQueue, subscribeQueueChange,
} from "../utils/offlineQueue";
import { OfflineQueueContext, type OfflineQueueContextType } from "./OfflineQueueContextValue";

interface OfflineQueueProviderProps {
  children: ReactNode;
}

const nombreEnAttente = (): number => fileDuCompteActif().length;
const idDuCompteActif = (): number | null => compteActif()?.utilisateurId ?? null;

export function OfflineQueueProvider({ children }: OfflineQueueProviderProps) {
  const isOnline = useOnlineStatus();
  const toast = useToast();
  // La file est écrite en dehors de React, et le compte publié par
  // AuthContext : les deux préviennent les mêmes abonnés.
  const pendingCount = useSyncExternalStore(subscribeQueueChange, nombreEnAttente);
  const isReplaying = useSyncExternalStore(subscribeQueueChange, rejeuEnCours);
  const compteId = useSyncExternalStore(subscribeQueueChange, idDuCompteActif);

  useEffect(() => {
    const ecartees = isolerActionsSansAuteur();
    if (ecartees > 0) {
      toast.error(
        ecartees > 1
          ? `${ecartees} anciennes actions en attente n'ont pas été envoyées : leur auteur est inconnu. Vérifiez qu'elles ont bien été faites.`
          : "1 ancienne action en attente n'a pas été envoyée : son auteur est inconnu. Vérifiez qu'elle a bien été faite."
      );
    }
    // Au montage seulement : `toast` change à chaque rendu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!isOnline || compteId === null) return;
    void replayQueue().then((result) => {
      // Le bilan ne concerne que le compte dont la file a été rejouée.
      if (result.utilisateurId !== idDuCompteActif()) return;
      if (result.succeeded > 0) {
        toast.success(
          result.succeeded > 1
            ? `${result.succeeded} actions en attente ont été renvoyées.`
            : "1 action en attente a été renvoyée."
        );
      }
      if (result.failed > 0) {
        toast.error(
          result.failed > 1
            ? `${result.failed} actions en attente ont échoué et ont été abandonnées.`
            : "1 action en attente a échoué et a été abandonnée."
        );
      }
    });
    // Déclenché par le réseau et le compte, pas par l'identité de `toast`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnline, compteId]);

  const value: OfflineQueueContextType = { isOnline, pendingCount, isReplaying };

  return (
    <OfflineQueueContext.Provider value={value}>
      {children}
    </OfflineQueueContext.Provider>
  );
}
