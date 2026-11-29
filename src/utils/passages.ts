// ============================================================
// BIDIWS — Passages d'une résidence : quand, et dans quel ordre
// Fichier : src/utils/passages.ts
// ============================================================
//
// Un arrêt n'a PAS de date propre. On ne le dit « d'aujourd'hui » qu'avec
// une preuve : la date de sa tournée (gardien — l'habitant n'y a pas
// accès), ou l'horodatage d'une approche ou d'une collecte. L'identifiant
// le plus élevé n'est pas une preuve, une heure estimée non plus.

import { dateDuJourISO, lireDate } from "./dates";
import type { Arret, StatutArret, Tournee } from "../types";

export interface Passage {
  arret: Arret;
  /** "YYYY-MM-DD" */
  jour: string;
  tournee: Tournee | undefined;
}

export type Tournees = ReadonlyMap<number, Tournee>;

const jourDe = (horodatage: string | undefined): string | undefined => {
  const date = lireDate(horodatage);
  return date ? dateDuJourISO(date) : undefined;
};

export const jourDeLArret = (arret: Arret, tournee?: Tournee): string | undefined =>
  tournee?.dateTournee ?? jourDe(arret.heureCollecte) ?? jourDe(arret.heureApproche);

const dater = (arrets: Arret[], tournees: Tournees) =>
  arrets.map((arret) => {
    const tournee = tournees.get(arret.tourneeId);
    return { arret, tournee, jour: jourDeLArret(arret, tournee) };
  });

// Ce qui demande le plus vite un geste passe devant.
const URGENCE: Record<StatutArret, number> = {
  EN_APPROCHE: 0,
  INCIDENT: 1,
  COLLECTE_PROBABLE: 2,
  EN_ATTENTE: 3,
  COLLECTE_CONFIRMEE: 4,
};

// Une tournée annulée ne masque jamais un passage encore attendu.
const rang = ({ arret, tournee }: Passage): number =>
  tournee?.statut === "ANNULEE" && arret.statut === "EN_ATTENTE" ? 9 : URGENCE[arret.statut] ?? 8;

/** Passages prouvés du jour, le plus important en premier. */
export const passagesDuJour = (arrets: Arret[], tournees: Tournees, aujourdhui: string): Passage[] =>
  dater(arrets, tournees)
    .filter((p): p is Passage => p.jour === aujourdhui)
    .sort((a, b) => rang(a) - rang(b) || b.arret.id - a.arret.id);

/** Historique : passages datés jusqu'à aujourd'hui, du plus récent au plus
 * ancien, et à part ceux qu'on ne peut pas dater. Les passages à venir
 * n'en font pas partie. */
export const historiquePassages = (
  arrets: Arret[],
  tournees: Tournees,
  aujourdhui: string
): { dates: Passage[]; sansDate: Arret[] } => {
  const tous = dater(arrets, tournees);
  const instant = (a: Arret) => a.heureCollecte ?? a.heureApproche ?? "";
  return {
    dates: tous
      .filter((p): p is Passage => p.jour !== undefined && p.jour <= aujourdhui)
      .sort((a, b) =>
        b.jour.localeCompare(a.jour) || instant(b.arret).localeCompare(instant(a.arret)) || b.arret.id - a.arret.id),
    sansDate: tous.filter((p) => p.jour === undefined).map((p) => p.arret),
  };
};

/** Tournées à interroger pour dater des arrêts. La liste du backend va du
 * plus récemment créé au plus ancien : on garde les premières. */
export const tourneesADater = (arrets: Arret[], limite: number): number[] =>
  [...new Set(arrets.map((a) => a.tourneeId))].slice(0, limite);

export const MODE_DETECTION_LABEL: Record<string, string> = {
  GPS_AUTO: "GPS automatique",
  VALIDATION_CHAUFFEUR: "Validation chauffeur",
  CAPTEUR_BENNE: "Capteur benne",
  RFID: "RFID",
  COMMUNAUTAIRE: "Signalement communautaire",
};
