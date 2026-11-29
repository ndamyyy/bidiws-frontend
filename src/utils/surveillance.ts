// ============================================================
// BIDIWS — Ce qui mérite l'attention
// Fichier : src/utils/surveillance.ts
// ============================================================
//
// Chaque anomalie découle d'un statut renvoyé par le backend. Pas de
// « retard » : les tournées et les arrêts n'ont aucune heure prévue.

import type { Arret, Signalement, Tournee } from "../types";

export interface SuiviTournee {
  tournee: Tournee;
  /** undefined : arrêts non chargés — on ne conclut rien. */
  arrets: Arret[] | undefined;
}

export type Gravite = "critique" | "attention";

export interface Anomalie {
  gravite: Gravite;
  libelle: string;
}

export const avancement = (arrets: Arret[]) => ({
  total: arrets.length,
  confirmes: arrets.filter((a) => a.statut === "COLLECTE_CONFIRMEE").length,
  incidents: arrets.filter((a) => a.statut === "INCIDENT").length,
  probables: arrets.filter((a) => a.statut === "COLLECTE_PROBABLE").length,
  /** Ni confirmé ni en incident. */
  ouverts: arrets.filter((a) => a.statut !== "COLLECTE_CONFIRMEE" && a.statut !== "INCIDENT").length,
});

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`): string => `${n} ${n > 1 ? motPluriel : mot}`;

export function anomaliesTournee({ tournee, arrets }: SuiviTournee): Anomalie[] {
  const liste: Anomalie[] = [];
  if (tournee.statut === "ANNULEE") return [{ gravite: "attention", libelle: "Tournée annulée" }];
  if (!arrets) return liste;

  const a = avancement(arrets);
  if (a.incidents > 0) liste.push({ gravite: "critique", libelle: pluriel(a.incidents, "incident") });
  if (tournee.statut === "TERMINEE" && a.ouverts > 0) {
    liste.push({
      gravite: "critique",
      libelle: `Terminée avec ${pluriel(a.ouverts, "arrêt non confirmé", "arrêts non confirmés")}`,
    });
  } else if (a.probables > 0) {
    liste.push({ gravite: "attention", libelle: pluriel(a.probables, "passage à confirmer", "passages à confirmer") });
  }
  if (a.total === 0) liste.push({ gravite: "attention", libelle: "Aucun arrêt prévu" });
  return liste;
}

const POIDS: Record<Gravite, number> = { critique: 0, attention: 1 };
const ORDRE_STATUT: Record<Tournee["statut"], number> = { EN_COURS: 0, PLANIFIEE: 1, TERMINEE: 2, ANNULEE: 3 };

const urgence = (s: SuiviTournee): number =>
  Math.min(2, ...anomaliesTournee(s).map((a) => POIDS[a.gravite]));

/** Les tournées en anomalie d'abord, puis par état d'avancement. */
export const trierSuivis = (suivis: SuiviTournee[]): SuiviTournee[] =>
  [...suivis].sort((a, b) =>
    urgence(a) - urgence(b) ||
    ORDRE_STATUT[a.tournee.statut] - ORDRE_STATUT[b.tournee.statut] ||
    a.tournee.id - b.tournee.id);

export interface PointASurveiller {
  cle: string;
  gravite: Gravite;
  titre: string;
  detail: string;
  cible: "tournees" | "signalements";
}

export const pointsASurveiller = (suivis: SuiviTournee[], signalements: Signalement[] = []): PointASurveiller[] => {
  const tournees = trierSuivis(suivis).flatMap((s) =>
    anomaliesTournee(s).map((anomalie): PointASurveiller => ({
      cle: `tournee-${s.tournee.id}-${anomalie.libelle}`,
      gravite: anomalie.gravite,
      titre: anomalie.libelle,
      detail: `${s.tournee.typeCollecteLibelle} · ${s.tournee.camionImmatriculation} · ${s.tournee.chauffeurPrenom} ${s.tournee.chauffeurNom}`,
      cible: "tournees",
    })));

  const ouverts = signalements
    .filter((s) => s.statut === "OUVERT")
    // Le plus ancien d'abord : c'est lui qui attend depuis le plus longtemps.
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((s): PointASurveiller => ({
      cle: `signalement-${s.id}`,
      gravite: "attention",
      titre: "Signalement non traité",
      detail: s.residenceNom ?? "Résidence non précisée",
      cible: "signalements",
    }));

  return [...tournees, ...ouverts].sort((a, b) => POIDS[a.gravite] - POIDS[b.gravite]);
};
