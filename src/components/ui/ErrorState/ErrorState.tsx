// ============================================================
// BIDIWS — ErrorState
// Fichier : src/components/ui/ErrorState/ErrorState.tsx
// ============================================================
//
// Échec de CHARGEMENT. À afficher à la place des données, jamais à côté
// d'une liste vide ou d'un compteur à zéro : « rien à afficher » et « on
// n'a pas pu savoir » doivent rester distincts.
//
// L'échec d'une ACTION se signale autrement : message près du formulaire,
// ou toast d'erreur.
//
//   message : ce qui n'a pas pu être chargé, en langage clair.
//   title   : facultatif, quand l'erreur occupe toute la page.
//   onRetry : toujours le fournir si relancer a un sens.

import { Button } from "../Button/Button";
import "./ErrorState.css";

export interface ErrorStateProps {
  message: string;
  title?: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorState({ message, title, onRetry, retryLabel = "Réessayer" }: ErrorStateProps) {
  return (
    <div className="ui-error" role="alert">
      <div className="ui-error__text">
        {title && <p className="ui-error__title">{title}</p>}
        <p className="ui-error__message">{message}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
