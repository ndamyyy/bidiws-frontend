// ============================================================
// BIDIWS — Clavier du menu mobile
// Fichier : src/hooks/useTiroirModal.ts
// ============================================================
//
// Quand le menu recouvre la page, il se comporte comme une fenêtre : le
// focus y entre, n'en sort pas avec Tab, Échap le ferme, et le focus
// revient au bouton qui l'ouvre. Rendre le reste de la page inerte
// revient à l'appelant.

import { useEffect, useRef, type RefObject } from "react";
import { elementsFocalisables, retenirFocus } from "../utils/focus";

interface Options {
  /** Le menu est ouvert ET recouvre la page. */
  modal: boolean;
  ouvert: boolean;
  panneauRef: RefObject<HTMLElement | null>;
  retourRef: RefObject<HTMLElement | null>;
  /** Doit être stable, sinon le focus revient au début à chaque rendu. */
  onClose: () => void;
}

export function useTiroirModal({ modal, ouvert, panneauRef, retourRef, onClose }: Options): void {
  useEffect(() => {
    const panneau = panneauRef.current;
    if (!modal || !panneau) return;
    elementsFocalisables(panneau)[0]?.focus();

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === "Escape") onClose();
      else if (e.key === "Tab") retenirFocus(e, panneau);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modal, onClose, panneauRef]);

  // Quelle que soit la façon de fermer (Échap, fond, bouton, choix d'une
  // page). Un passage en largeur bureau laisse le menu ouvert : le focus
  // n'est alors pas déplacé. Exécuté après le retrait de `inert`.
  const etaitModal = useRef(false);
  useEffect(() => {
    if (etaitModal.current && !ouvert) retourRef.current?.focus();
    etaitModal.current = modal;
  }, [modal, ouvert, retourRef]);
}
