// ============================================================
// BIDIWS — Hook useConfirm
// Fichier : src/hooks/useConfirm.ts
// ============================================================

import { useContext } from "react";
import { ConfirmContext, type ConfirmContextType } from "../context/ConfirmContextValue";

export function useConfirm(): ConfirmContextType {
  const context = useContext(ConfirmContext);

  if (!context) {
    throw new Error("useConfirm doit être utilisé dans un ConfirmProvider");
  }

  return context;
}
