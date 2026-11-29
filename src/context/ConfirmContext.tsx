// ============================================================
// BIDIWS — Contexte Confirmation
// Fichier : src/context/ConfirmContext.tsx
// Une seule fenêtre de confirmation pour toute l'application.
// ============================================================

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { ConfirmDialog } from "../components/ui/ConfirmDialog/ConfirmDialog";
import { ConfirmContext, type ConfirmOptions } from "./ConfirmContextValue";

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const reponseRef = useRef<((accord: boolean) => void) | null>(null);
  const { pathname } = useLocation();

  const repondre = useCallback((accord: boolean): void => {
    reponseRef.current?.(accord);
    reponseRef.current = null;
    setOptions(null);
  }, []);

  const confirmer = useCallback((demande: ConfirmOptions): Promise<boolean> => {
    reponseRef.current?.(false);
    return new Promise<boolean>((resolve) => {
      reponseRef.current = resolve;
      setOptions(demande);
    });
  }, []);

  // Changement de page (bouton retour, session expirée…) : la demande
  // est abandonnée, on ne confirme jamais depuis un autre écran.
  useEffect(() => () => repondre(false), [pathname, repondre]);

  return (
    <ConfirmContext.Provider value={confirmer}>
      {children}
      {options && <ConfirmDialog options={options} onReponse={repondre} />}
    </ConfirmContext.Provider>
  );
}
