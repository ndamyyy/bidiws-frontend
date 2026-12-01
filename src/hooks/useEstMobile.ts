// ============================================================
// BIDIWS — Affichage mobile
// Fichier : src/hooks/useEstMobile.ts
// ============================================================

import { useSyncExternalStore } from "react";

/** Même seuil que les media queries du menu (Layout.css, SideBar.css) :
 * jusqu'à cette largeur, le menu est un tiroir par-dessus la page. */
export const LARGEUR_MOBILE_MAX = 768;

export const estLargeurMobile = (): boolean => window.innerWidth <= LARGEUR_MOBILE_MAX;

const abonner = (rappel: () => void): (() => void) => {
  window.addEventListener("resize", rappel);
  return () => window.removeEventListener("resize", rappel);
};

export const useEstMobile = (): boolean => useSyncExternalStore(abonner, estLargeurMobile);
