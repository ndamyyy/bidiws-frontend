// ============================================================
// BIDIWS — Contexte Confirmation (définition)
// Fichier : src/context/ConfirmContextValue.ts
// ============================================================

import { createContext } from "react";

export interface ConfirmOptions {
  titre          : string;
  /** Ce que l'action va réellement provoquer. */
  message        : string;
  libelleAction  : string;
  /** "danger" (défaut) pour une action destructive. */
  variante      ?: "danger" | "primary";
  /** À changer quand "Annuler" serait ambigu (annulation d'une tournée). */
  libelleRetour ?: string;
}

/** Résout true si l'utilisateur confirme, false dans tous les autres cas. */
export type ConfirmContextType = (options: ConfirmOptions) => Promise<boolean>;

export const ConfirmContext = createContext<ConfirmContextType | null>(null);
