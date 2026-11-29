import { describe, expect, it } from "vitest";
import { choisirTournee } from "./choisirTournee";
import type { StatutTournee, Tournee } from "../types";

const tournee = (id: number, statut: StatutTournee, champs: Partial<Tournee> = {}): Tournee => ({
  id,
  statut,
  dateTournee: "2026-11-28",
  typeCollecteId: 1,
  typeCollecteLibelle: "Ordures ménagères",
  camionId: 1,
  camionImmatriculation: "AB-123-CD",
  chauffeurId: 3,
  chauffeurNom: "Test",
  chauffeurPrenom: "Chauffeur",
  arrets: [],
  ...champs,
});

// Le backend ne garantit aucun ordre : le résultat ne doit pas en dépendre.
const choisir = (liste: Tournee[]) => {
  const dansUnSens = choisirTournee(liste)?.id;
  expect(choisirTournee([...liste].reverse())?.id).toBe(dansUnSens);
  return dansUnSens;
};

describe("choisirTournee", () => {
  const toutes = [
    tournee(1, "ANNULEE"),
    tournee(2, "TERMINEE"),
    tournee(3, "PLANIFIEE"),
    tournee(4, "EN_COURS"),
  ];

  it("préfère en cours, puis planifiée, puis terminée, puis annulée", () => {
    expect(choisir(toutes)).toBe(4);
    expect(choisir(toutes.filter((t) => t.id <= 3))).toBe(3);
    expect(choisir(toutes.filter((t) => t.id <= 2))).toBe(2);
    expect(choisir(toutes.filter((t) => t.id <= 1))).toBe(1);
  });

  it("entre plusieurs planifiées, prend la première créée", () => {
    expect(choisir([tournee(9, "PLANIFIEE"), tournee(5, "PLANIFIEE")])).toBe(5);
  });

  it("entre plusieurs en cours, prend la démarrée le plus récemment", () => {
    expect(
      choisir([
        tournee(1, "EN_COURS", { heureDebut: "2026-11-28T14:00:00" }),
        tournee(2, "EN_COURS", { heureDebut: "2026-11-28T08:00:00" }),
      ])
    ).toBe(1);
  });

  it("entre plusieurs terminées, prend la dernière clôturée", () => {
    expect(
      choisir([
        tournee(1, "TERMINEE", { heureFin: "2026-11-28T17:00:00" }),
        tournee(2, "TERMINEE", { heureFin: "2026-11-28T09:00:00" }),
      ])
    ).toBe(1);
  });

  it("ne renvoie rien sans tournée, et ne modifie pas la liste reçue", () => {
    expect(choisirTournee(undefined)).toBeUndefined();
    expect(choisirTournee([])).toBeUndefined();
    const liste = [...toutes];
    choisirTournee(liste);
    expect(liste).toEqual(toutes);
  });
});
