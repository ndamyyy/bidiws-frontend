// ============================================================
// BIDIWS — Prochaines collectes d'après le calendrier
// Fichier : src/utils/prochainesCollectes.ts
// ============================================================
//
// Le calendrier est hebdomadaire et récurrent : le backend ne connaît ni
// jours fériés ni exceptions. Ce qui en sort est une PRÉVISION, à
// présenter comme telle. jourSemaine : 1 = lundi … 7 = dimanche
// (DayOfWeek.getValue() côté backend).

import { dateDuJourISO, formatDate, formatHeure, heureLocale } from "./dates";
import type { CalendrierCollecte } from "../types";

export interface CollectePrevue {
  entree: CalendrierCollecte;
  /** "YYYY-MM-DD" */
  date: string;
  dansJours: number;
  /** "HH:mm", ou "" si le calendrier n'en donne pas. */
  heure: string;
  /** Prévue aujourd'hui à une heure déjà passée — ce qui ne dit PAS
   * que la collecte a eu lieu. */
  heureDepassee: boolean;
}

/** La prochaine occurrence de chaque passage actif, la plus proche d'abord. */
export function prochainesCollectes(
  calendrier: CalendrierCollecte[],
  maintenant: Date = new Date()
): CollectePrevue[] {
  const jourCourant = maintenant.getDay() || 7;

  return calendrier
    .filter((e) => e.actif && e.jourSemaine >= 1 && e.jourSemaine <= 7)
    .map((entree) => {
      const dansJours = (entree.jourSemaine - jourCourant + 7) % 7;
      const jour = new Date(maintenant);
      jour.setDate(jour.getDate() + dansJours);
      const heure = formatHeure(entree.heureEstimee, "");
      return {
        entree,
        date: dateDuJourISO(jour),
        dansJours,
        heure,
        heureDepassee: dansJours === 0 && heure !== "" && heure < heureLocale(maintenant),
      };
    })
    .sort((a, b) =>
      a.dansJours - b.dansJours ||
      a.heure.localeCompare(b.heure) ||
      a.entree.typeCollecteLibelle.localeCompare(b.entree.typeCollecteLibelle));
}

/** "Aujourd'hui", "Demain", sinon "Mardi 1 décembre". */
export function libelleJour({ date, dansJours }: Pick<CollectePrevue, "date" | "dansJours">): string {
  if (dansJours === 0) return "Aujourd'hui";
  if (dansJours === 1) return "Demain";
  const texte = formatDate(date, { weekday: "long", day: "numeric", month: "long" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}
