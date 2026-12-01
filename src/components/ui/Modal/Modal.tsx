// ============================================================
// BIDIWS — Modal
// Fichier : src/components/ui/Modal/Modal.tsx
// ============================================================
//
// Repris de SignalementForm (.signalement-modal__backdrop/__card),
// le modal construit à la main le plus complet du projet : overlay
// plein écran + carte centrée, fermeture au clic sur le fond (avec
// stopPropagation sur la carte pour ne pas fermer au clic dedans).
// Pas de prop isOpen : comme SignalementForm/ResidencesPage, le
// parent monte/démonte Modal lui-même ({open && <Modal>…</Modal>}) —
// c'est déjà le pattern de tout le projet, pas la peine d'en imposer
// un autre.
//
// Clavier : Échap ferme, le focus entre dans la fenêtre à l'ouverture,
// n'en sort pas avec Tab, et revient au déclencheur à la fermeture.

import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { IconButton } from "../IconButton/IconButton";
import "./Modal.css";
import { elementsFocalisables, retenirFocus } from "../../../utils/focus";

export interface ModalProps {
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Zone d'actions en bas (boutons Annuler/Confirmer…). */
  footer?: ReactNode;
  /** Largeur max de la carte — défaut aligné sur .signalement-modal__card. */
  maxWidth?: number;
  /** Élément à focaliser à l'ouverture. Par défaut : le premier élément
   * focalisable du contenu, sinon la fenêtre elle-même. */
  focusInitial?: RefObject<HTMLElement | null>;
}

// Fenêtres ouvertes, la dernière au-dessus. Une confirmation s'ouvre
// par-dessus un panneau : seule celle du dessus répond au clavier.
const pile: string[] = [];

export function Modal({ onClose, title, children, footer, maxWidth = 480, focusInitial }: ModalProps) {
  const carteRef = useRef<HTMLDivElement>(null);
  const corpsRef = useRef<HTMLDivElement>(null);
  const titreId = useId();
  // Lu au premier rendu, avant qu'un autoFocus du contenu ne le déplace.
  const [declencheur] = useState(() => document.activeElement as HTMLElement | null);

  useEffect(() => {
    const cible =
      focusInitial?.current ??
      (corpsRef.current ? elementsFocalisables(corpsRef.current)[0] : undefined) ??
      carteRef.current;
    cible?.focus();
    return () => {
      if (declencheur?.isConnected) declencheur.focus();
    };
    // Au montage seulement : refocaliser à chaque rendu volerait la saisie.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    pile.push(titreId);
    return () => {
      pile.splice(pile.lastIndexOf(titreId), 1);
    };
  }, [titreId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (pile[pile.length - 1] !== titreId) return;
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key === "Tab" && carteRef.current) retenirFocus(e, carteRef.current);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, titreId]);

  return (
    <div className="ui-modal__backdrop" onClick={onClose}>
      <div
        ref={carteRef}
        className="ui-modal__card"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titreId : undefined}
        tabIndex={-1}
      >
        {title && (
          <div className="ui-modal__header">
            <h2 className="ui-modal__title" id={titreId}>{title}</h2>
            <IconButton label="Fermer" size="sm" icon="×" className="ui-modal__close" onClick={onClose} />
          </div>
        )}

        <div className="ui-modal__body" ref={corpsRef}>{children}</div>

        {footer && <div className="ui-modal__footer">{footer}</div>}
      </div>
    </div>
  );
}
