// ============================================================
// BIDIWS — ConfirmDialog
// Fichier : src/components/ui/ConfirmDialog/ConfirmDialog.tsx
// Ne pas monter directement : passer par useConfirm().
// ============================================================

import { useCallback, useEffect, useRef, type KeyboardEvent } from "react";
import { Modal } from "../Modal/Modal";
import { Button } from "../Button/Button";
import type { ConfirmOptions } from "../../../context/ConfirmContextValue";
import "./ConfirmDialog.css";

export function ConfirmDialog({
  options,
  onReponse,
}: {
  options   : ConfirmOptions;
  onReponse : (accord: boolean) => void;
}) {
  const annulerRef = useRef<HTMLButtonElement>(null);
  const confirmerRef = useRef<HTMLButtonElement>(null);
  const refuser = useCallback(() => onReponse(false), [onReponse]);

  // Focus sur le choix sans risque, puis restitution à la fermeture.
  useEffect(() => {
    const precedent = document.activeElement as HTMLElement | null;
    annulerRef.current?.focus();
    return () => precedent?.focus();
  }, []);

  // Le clavier ne doit pas pouvoir atteindre la page derrière la fenêtre.
  const garderLeFocus = (e: KeyboardEvent): void => {
    if (e.key !== "Tab") return;
    e.preventDefault();
    const suivant =
      document.activeElement === annulerRef.current ? confirmerRef : annulerRef;
    suivant.current?.focus();
  };

  return (
    <div onKeyDown={garderLeFocus}>
      <Modal
        onClose={refuser}
        title={options.titre}
        maxWidth={420}
        footer={
          <>
            <Button ref={annulerRef} variant="secondary" onClick={refuser}>
              {options.libelleRetour ?? "Annuler"}
            </Button>
            <Button
              ref={confirmerRef}
              variant={options.variante ?? "danger"}
              onClick={() => onReponse(true)}
            >
              {options.libelleAction}
            </Button>
          </>
        }
      >
        <p className="ui-confirm__message">{options.message}</p>
      </Modal>
    </div>
  );
}
