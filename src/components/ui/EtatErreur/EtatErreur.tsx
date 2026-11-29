// ============================================================
// BIDIWS — EtatErreur
// Fichier : src/components/ui/EtatErreur/EtatErreur.tsx
// ============================================================
//
// Échec de chargement. À afficher à la place des données, jamais à côté
// d'une liste vide ou d'un compteur à zéro : "rien à afficher" et "on
// n'a pas pu savoir" doivent rester distincts.

import { Button } from "../Button/Button";
import "./EtatErreur.css";

interface EtatErreurProps {
  message: string;
  onReessayer?: () => void;
}

export function EtatErreur({ message, onReessayer }: EtatErreurProps) {
  return (
    <div className="ui-etat-erreur" role="alert">
      <span className="ui-etat-erreur__message">{message}</span>
      {onReessayer && (
        <Button type="button" variant="secondary" size="sm" onClick={onReessayer}>
          Réessayer
        </Button>
      )}
    </div>
  );
}
