// ============================================================
// BIDIWS — ConfirmDialog
// Fichier : src/components/ui/ConfirmDialog/ConfirmDialog.tsx
// Ne pas monter directement : passer par useConfirm().
// ============================================================

import { useCallback, useRef } from "react";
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
  const refuser = useCallback(() => onReponse(false), [onReponse]);

  return (
    <Modal
      onClose={refuser}
      title={options.titre}
      maxWidth={420}
      // Le choix sans risque reçoit le focus.
      focusInitial={annulerRef}
      footer={
        <>
          <Button ref={annulerRef} variant="secondary" onClick={refuser}>
            {options.libelleRetour ?? "Annuler"}
          </Button>
          <Button variant={options.variante ?? "danger"} onClick={() => onReponse(true)}>
            {options.libelleAction}
          </Button>
        </>
      }
    >
      <p className="ui-confirm__message">{options.message}</p>
    </Modal>
  );
}
