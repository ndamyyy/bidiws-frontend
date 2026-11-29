// ============================================================
// BIDIWS — LastChecked
// Fichier : src/components/ui/LastChecked/LastChecked.tsx
// ============================================================
//
// De quand date ce qui est affiché. À placer près d'un état « en
// direct » : si l'actualisation échoue, l'ancien état reste visible mais
// ne doit plus passer pour actuel.

import { heureLocale } from "../../../utils/dates";
import "./LastChecked.css";

export interface LastCheckedProps {
  /** Horodatage de la dernière réponse reçue (dataUpdatedAt). */
  at: number;
  failed?: boolean;
}

export function LastChecked({ at, failed = false }: LastCheckedProps) {
  if (!at) return null;
  const heure = heureLocale(new Date(at));
  return failed ? (
    <p className="ui-last-checked ui-last-checked--failed" role="status">
      Actualisation impossible — dernier état reçu à {heure}.
    </p>
  ) : (
    <p className="ui-last-checked">Vérifié à {heure}</p>
  );
}
