// ============================================================
// BIDIWS — EtatErreur
// Fichier : src/components/ui/EtatErreur/EtatErreur.tsx
// ============================================================
//
// Ancien nom d'ErrorState, conservé pour les écrans qui l'utilisent
// encore. Dans tout nouveau code ou écran migré : <ErrorState>.

import { ErrorState } from "../ErrorState/ErrorState";

interface EtatErreurProps {
  message: string;
  onReessayer?: () => void;
}

/** @deprecated Utiliser ErrorState. */
export function EtatErreur({ message, onReessayer }: EtatErreurProps) {
  return <ErrorState message={message} onRetry={onReessayer} />;
}
