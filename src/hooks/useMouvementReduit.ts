// ============================================================
// BIDIWS — Préférence « réduire les animations »
// Fichier : src/hooks/useMouvementReduit.ts
// ============================================================
//
// La règle CSS globale (styles/index.css) n'atteint pas Framer Motion,
// qui anime en JavaScript. Tout composant `motion` doit donc lire cette
// préférence et ne rien animer, fondus compris : MotionConfig
// reducedMotion="user" laisserait les fondus actifs. Un test le vérifie.
//
// useReducedMotion de Framer Motion fige la valeur au montage ; celui-ci
// suit un changement de réglage en cours de session.

import { useSyncExternalStore } from "react";

const REQUETE = "(prefers-reduced-motion: reduce)";

const abonner = (rappel: () => void): (() => void) => {
  const media = window.matchMedia?.(REQUETE);
  media?.addEventListener("change", rappel);
  return () => media?.removeEventListener("change", rappel);
};

const lire = (): boolean => window.matchMedia?.(REQUETE).matches ?? false;

export const useMouvementReduit = (): boolean => useSyncExternalStore(abonner, lire);
