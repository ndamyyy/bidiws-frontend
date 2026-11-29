// ============================================================
// BIDIWS — Ce qu'un statut veut dire pour le gardien et l'habitant
// Fichier : src/utils/etatPassage.ts
// ============================================================
//
// Textes et consignes tirés du seul statut renvoyé par le backend. Rien
// d'inventé : pas de délai d'arrivée, pas d'horaire de sortie des bacs.

import type { StatusTone } from "../components/ui/StatusPanel/StatusPanel";
import type { StatutArret, StatutTournee } from "../types";

export interface EtatPassage {
  titre: string;
  tone: StatusTone;
  consigne: string;
}

export type Lecteur = "gardien" | "habitant";

const BACS: Record<Lecteur, string> = { gardien: "les conteneurs", habitant: "vos bacs" };

export function decrirePassage(
  statut: StatutArret,
  lecteur: Lecteur,
  statutTournee?: StatutTournee
): EtatPassage {
  const bacs = BACS[lecteur];
  switch (statut) {
    case "EN_APPROCHE":
      return {
        titre: "Camion en approche", tone: "info",
        consigne: lecteur === "gardien" ? "Vérifiez que les conteneurs sont sortis." : "Si ce n'est pas fait, sortez vos bacs.",
      };
    case "COLLECTE_CONFIRMEE":
      return { titre: "Collecte confirmée", tone: "success", consigne: `Vous pouvez rentrer ${bacs}.` };
    case "COLLECTE_PROBABLE":
      return {
        titre: "Passage probable, non confirmé", tone: "warning",
        consigne: `Attendez la confirmation avant de rentrer ${bacs}.`,
      };
    case "INCIDENT":
      return { titre: "Incident sur la collecte", tone: "danger", consigne: "La collecte ne s'est pas déroulée normalement." };
    case "EN_ATTENTE":
      if (statutTournee === "ANNULEE") {
        return { titre: "Tournée annulée", tone: "warning", consigne: "Cette tournée n'aura pas lieu." };
      }
      if (statutTournee === "TERMINEE") {
        return { titre: "Passage non confirmé", tone: "warning", consigne: "La tournée est terminée sans passage confirmé à cette résidence." };
      }
      return {
        titre: "Collecte en attente", tone: "neutral",
        consigne:
          statutTournee === "PLANIFIEE" ? "La tournée n'a pas encore démarré."
          : statutTournee === "EN_COURS" ? "La tournée est en cours. Aucun passage confirmé pour l'instant."
          : "Aucun passage confirmé pour l'instant.",
      };
    default:
      // Statut ajouté côté backend : le montrer tel quel.
      return { titre: String(statut), tone: "neutral", consigne: "Ce statut n'est pas reconnu par l'application." };
  }
}
