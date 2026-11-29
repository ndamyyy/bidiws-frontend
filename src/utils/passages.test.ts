import { describe, expect, it } from "vitest";
import { historiquePassages, passagesDuJour } from "./passages";
import { libelleJour, prochainesCollectes } from "./prochainesCollectes";
import { decrirePassage } from "./etatPassage";
import type { Arret, CalendrierCollecte, StatutArret, Tournee } from "../types";

const arret = (id: number, statut: StatutArret, champs: Partial<Arret> = {}): Arret => ({
  id, statut, tourneeId: id, residenceId: 1, residenceNom: "Résidence A", ordre: 1,
  nbConteneurs: 1, scoreConfiance: 0, incident: false, ...champs,
});
const tournee = (id: number, dateTournee: string, statut: Tournee["statut"] = "EN_COURS") =>
  [id, { id, dateTournee, statut } as Tournee] as const;

const JOUR = "2026-11-28";

describe("passagesDuJour", () => {
  it("ne prend jamais un arrêt pour celui du jour parce qu'il est le plus récent", () => {
    // Aucune date : l'identifiant le plus élevé n'est pas une preuve.
    expect(passagesDuJour([arret(99, "EN_ATTENTE"), arret(98, "INCIDENT")], new Map(), JOUR)).toEqual([]);
  });

  it("écarte une collecte confirmée un autre jour", () => {
    const ancienne = arret(9, "COLLECTE_CONFIRMEE", { heureCollecte: "2026-09-08T23:24:04.74" });
    expect(passagesDuJour([ancienne], new Map(), JOUR)).toEqual([]);
  });

  it("accepte comme preuve la date de la tournée ou un horodatage", () => {
    const parTournee = arret(1, "EN_ATTENTE");
    const parHorodatage = arret(2, "COLLECTE_CONFIRMEE", { heureCollecte: `${JOUR}T07:10:00` });
    const ids = passagesDuJour([parTournee, parHorodatage], new Map([tournee(1, JOUR)]), JOUR).map((p) => p.arret.id);
    expect(ids.sort()).toEqual([1, 2]);
  });

  it("la date de la tournée prime sur un identifiant récent d'une tournée future", () => {
    const tournees = new Map([tournee(5, "2026-12-05", "PLANIFIEE"), tournee(4, JOUR)]);
    const ids = passagesDuJour([arret(5, "EN_ATTENTE"), arret(4, "EN_ATTENTE")], tournees, JOUR).map((p) => p.arret.id);
    expect(ids).toEqual([4]);
  });

  it("met en tête ce qui demande un geste, et les annulations en dernier", () => {
    const arrets = [
      arret(1, "COLLECTE_CONFIRMEE"), arret(2, "EN_ATTENTE"), arret(3, "EN_APPROCHE"),
      arret(4, "EN_ATTENTE"), arret(5, "INCIDENT"),
    ];
    const tournees = new Map([1, 2, 3, 5].map((i) => tournee(i, JOUR)).concat([tournee(4, JOUR, "ANNULEE")]));
    expect(passagesDuJour(arrets, tournees, JOUR).map((p) => p.arret.id)).toEqual([3, 5, 2, 1, 4]);
  });
});

describe("historiquePassages", () => {
  it("exclut le futur, trie du plus récent au plus ancien, et isole les arrêts sans date", () => {
    const arrets = [
      arret(1, "COLLECTE_CONFIRMEE", { heureCollecte: "2026-09-08T08:00:00" }),
      arret(2, "EN_ATTENTE"),
      arret(3, "EN_ATTENTE"),
      arret(4, "COLLECTE_CONFIRMEE", { heureCollecte: "2026-11-01T08:00:00" }),
    ];
    const { dates, sansDate } = historiquePassages(arrets, new Map([tournee(3, "2026-12-05")]), JOUR);
    expect(dates.map((p) => p.arret.id)).toEqual([4, 1]);
    expect(sansDate.map((a) => a.id)).toEqual([2]);
  });
});

const passage = (id: number, jourSemaine: number, heureEstimee?: string, actif = true): CalendrierCollecte => ({
  id, residenceId: 1, typeCollecteId: id, typeCollecteLibelle: `Type ${id}`, jourSemaine, heureEstimee, actif,
});
// Samedi 28 novembre 2026, 10 h, heure locale.
const SAMEDI_10H = new Date(2026, 10, 28, 10, 0);

describe("prochainesCollectes", () => {
  it("classe à partir d'aujourd'hui, avec la bonne date (1 = lundi … 7 = dimanche)", () => {
    const prevues = prochainesCollectes([passage(1, 1), passage(2, 7), passage(3, 6, "18:00:00")], SAMEDI_10H);
    expect(prevues.map((c) => [c.entree.id, c.dansJours, c.date])).toEqual([
      [3, 0, "2026-11-28"], [2, 1, "2026-11-29"], [1, 2, "2026-11-30"],
    ]);
    expect(prevues.map(libelleJour)).toEqual(["Aujourd'hui", "Demain", "Lundi 30 novembre"]);
    expect(prevues[0].heure).toBe("18:00");
  });

  it("signale une heure prévue dépassée sans repousser la collecte à la semaine suivante", () => {
    const [collecte] = prochainesCollectes([passage(1, 6, "07:30")], SAMEDI_10H);
    expect(collecte).toMatchObject({ dansJours: 0, heureDepassee: true });
  });

  it("ignore les passages désactivés et n'invente pas d'heure", () => {
    const prevues = prochainesCollectes([passage(1, 6, "07:00", false), passage(2, 6)], SAMEDI_10H);
    expect(prevues).toHaveLength(1);
    expect(prevues[0]).toMatchObject({ heure: "", heureDepassee: false });
  });
});

describe("decrirePassage", () => {
  it("n'invite à rentrer les bacs que sur une collecte confirmée", () => {
    const statuts: StatutArret[] = ["EN_ATTENTE", "EN_APPROCHE", "COLLECTE_PROBABLE", "COLLECTE_CONFIRMEE", "INCIDENT"];
    const invitent = statuts.filter((s) => decrirePassage(s, "habitant").consigne.startsWith("Vous pouvez rentrer"));
    expect(invitent).toEqual(["COLLECTE_CONFIRMEE"]);
  });

  it("n'annonce aucun délai d'arrivée", () => {
    const { titre, consigne } = decrirePassage("EN_APPROCHE", "gardien");
    expect(`${titre} ${consigne}`).not.toMatch(/\d|minute/i);
  });

  it("montre tel quel un statut inconnu", () => {
    expect(decrirePassage("REPORTE" as StatutArret, "gardien").titre).toBe("REPORTE");
  });
});
