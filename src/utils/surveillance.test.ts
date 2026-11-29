import { describe, expect, it } from "vitest";
import { anomaliesTournee, pointsASurveiller, trierSuivis, type SuiviTournee } from "./surveillance";
import { contient } from "./recherche";
import type { Arret, Signalement, StatutArret, StatutTournee, Tournee } from "../types";

const suivi = (id: number, statut: StatutTournee, statuts?: StatutArret[]): SuiviTournee => ({
  tournee: {
    id, statut, dateTournee: "2026-11-29", typeCollecteId: 1, typeCollecteLibelle: `Collecte ${id}`,
    camionId: 1, camionImmatriculation: "AB-123-CD", chauffeurId: 3, chauffeurNom: "Test",
    chauffeurPrenom: "Compte", arrets: [],
  } as Tournee,
  arrets: statuts?.map((s, i) => ({ id: id * 100 + i, statut: s }) as Arret),
});

const libelles = (s: SuiviTournee) => anomaliesTournee(s).map((a) => `${a.gravite}:${a.libelle}`);

describe("anomalies d'une tournée", () => {
  it("ne conclut rien tant que les arrêts sont inconnus", () => {
    expect(libelles(suivi(1, "TERMINEE"))).toEqual([]);
    expect(libelles(suivi(2, "EN_COURS"))).toEqual([]);
  });

  it("signale une tournée terminée avec des arrêts non confirmés", () => {
    expect(libelles(suivi(1, "TERMINEE", ["COLLECTE_CONFIRMEE", "EN_ATTENTE", "COLLECTE_PROBABLE"])))
      .toEqual(["critique:Terminée avec 2 arrêts non confirmés"]);
  });

  it("n'invente pas de retard sur une tournée en cours", () => {
    expect(libelles(suivi(1, "EN_COURS", ["EN_ATTENTE", "EN_ATTENTE"]))).toEqual([]);
  });

  it("distingue incident, passage à confirmer, tournée vide et annulée", () => {
    expect(libelles(suivi(1, "EN_COURS", ["INCIDENT", "COLLECTE_PROBABLE"])))
      .toEqual(["critique:1 incident", "attention:1 passage à confirmer"]);
    expect(libelles(suivi(2, "PLANIFIEE", []))).toEqual(["attention:Aucun arrêt prévu"]);
    expect(libelles(suivi(3, "ANNULEE", ["INCIDENT"]))).toEqual(["attention:Tournée annulée"]);
  });

  it("place les critiques en tête", () => {
    const ordre = trierSuivis([
      suivi(1, "EN_COURS", ["EN_ATTENTE"]),
      suivi(2, "PLANIFIEE", []),
      suivi(3, "TERMINEE", ["INCIDENT"]),
    ]).map((s) => s.tournee.id);
    expect(ordre).toEqual([3, 2, 1]);
  });

  it("ne retient que les signalements ouverts, le plus ancien d'abord", () => {
    const signalement = (id: number, statut: string, createdAt: string) =>
      ({ id, statut, createdAt, residenceNom: `R${id}` }) as Signalement;
    const points = pointsASurveiller(
      [suivi(1, "EN_COURS", ["INCIDENT"])],
      [
        signalement(1, "OUVERT", "2026-11-28T10:00:00"),
        signalement(2, "RESOLU", "2026-11-01T10:00:00"),
        signalement(3, "OUVERT", "2026-11-20T10:00:00"),
      ]);
    expect(points.map((p) => p.cle)).toEqual(["tournee-1-1 incident", "signalement-3", "signalement-1"]);
  });
});

describe("recherche", () => {
  it("ignore accents et casse, et exige tous les mots", () => {
    expect(contient(["Résidence Les Étoiles", "Thiès"], "etoiles thies")).toBe(true);
    expect(contient(["Résidence Les Étoiles"], "etoiles dakar")).toBe(false);
    expect(contient([undefined], "")).toBe(true);
  });
});
