// ============================================================
// BIDIWS — LoadingState
// Fichier : src/components/ui/LoadingState/LoadingState.tsx
// ============================================================
//
// Chargement annoncé aux lecteurs d'écran. Sans animation d'apparition :
// le contenu ne doit pas attendre un effet.
//
//   layout="page"    : remplace le contenu d'une page ou d'une route.
//   layout="section" (défaut) : une partie de page, une carte, un panneau.
//   layout="inline"  : dans une ligne de texte ou près d'un contrôle.
//
// Préciser `label` quand plusieurs chargements peuvent coexister
// (« Chargement des arrêts… »). Pour un bouton, utiliser sa prop
// `loading` plutôt que ce composant.

import { Spinner } from "../Spinner/Spinner";
import "./LoadingState.css";

export interface LoadingStateProps {
  label?: string;
  layout?: "page" | "section" | "inline";
}

export function LoadingState({ label = "Chargement…", layout = "section" }: LoadingStateProps) {
  return (
    <div className={`ui-loading ui-loading--${layout}`} role="status">
      <Spinner size={layout === "page" ? "lg" : layout === "section" ? "md" : "sm"} decorative />
      <span className="ui-loading__label">{label}</span>
    </div>
  );
}
