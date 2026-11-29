// Écrans gardien et habitant : ce qu'ils affichent doit être prouvé.
import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import GardienHomePage from "./gardien/GardienHomePage/GardienHomePage";
import GardienAlertsPage from "./gardien/GardienAlertsPage/GardienAlertsPage";
import HabitantHomePage from "./habitant/HabitantHomePage/HabitantHomePage";
import { rendreEcran } from "../test/rendreEcran";
import { echec, ok, simulerBackend, type Reponse } from "../test/backend";
import { dateDuJourISO } from "../utils/dates";
import type { Arret, CalendrierCollecte, Notification, StatutArret } from "../types";

const AUJOURDHUI = dateDuJourISO();
const JOUR_SEMAINE = new Date().getDay() || 7;

const arret = (id: number, statut: StatutArret, champs: Partial<Arret> = {}): Arret => ({
  id, statut, tourneeId: id, residenceId: 1, residenceNom: "Résidence A", ordre: 1,
  nbConteneurs: 1, scoreConfiance: 0, incident: false, ...champs,
});
const tournee = (id: number, dateTournee: string, statut = "EN_COURS") => ({
  id, dateTournee, statut, typeCollecteId: 1, typeCollecteLibelle: "Ordures ménagères",
  camionImmatriculation: "AB-123-CD", chauffeurPrenom: "Awa", chauffeurNom: "Test",
});
const DEMAIN: CalendrierCollecte = {
  id: 1, residenceId: 1, typeCollecteId: 1, typeCollecteLibelle: "Tri sélectif",
  jourSemaine: (JOUR_SEMAINE % 7) + 1, heureEstimee: "07:30:00", actif: true,
};

const routes = (arrets: Arret[], calendrier: CalendrierCollecte[] = [], extra: Record<string, () => Reponse> = {}) => ({
  "GET /residence-gardiens/gardien/3": () => ok([{ id: 1, residenceId: 1, residenceNom: "Résidence A", principal: true }]),
  "GET /residence-habitants/habitant/3": () => ok([{ id: 1, residenceId: 1, residenceNom: "Résidence A" }]),
  "GET /arrets/residence/1": () => ok(arrets),
  "GET /calendriers-collecte/residence/1": () => ok(calendrier),
  "GET /types-collecte": () => ok([]),
  ...extra,
});

/** Les chemins des liens résidence sont lus dans le code d'API réel. */
const preparer = async (table: Record<string, () => Reponse>) => {
  const { default: client } = await import("../api/axios");
  const demandes: string[] = [];
  client.interceptors.request.use((c) => { demandes.push(c.url ?? ""); return c; });
  return { backend: simulerBackend(table), demandes };
};

describe("accueil gardien", () => {
  it("ne présente pas un ancien passage comme celui d'aujourd'hui", async () => {
    await preparer(routes(
      [arret(9, "COLLECTE_CONFIRMEE", { heureCollecte: "2026-01-05T08:00:00" })],
      [DEMAIN],
      { "GET /tournees/9": () => ok(tournee(9, "2026-01-05", "TERMINEE")) }
    ));
    rendreEcran(<GardienHomePage />, { role: "GARDIEN" });

    await screen.findByRole("heading", { name: "Aucun passage enregistré" });
    expect(screen.queryByText(/rentrer les conteneurs/)).toBeNull();
    expect(screen.getByText(/Prochaine collecte au calendrier : demain — Tri sélectif, vers 07:30/)).toBeTruthy();
  });

  it("affiche le statut du passage daté d'aujourd'hui par sa tournée, sans délai inventé", async () => {
    await preparer(routes(
      [arret(7, "EN_APPROCHE", { heureApproche: `${AUJOURDHUI}T07:05:00` })], [],
      { "GET /tournees/7": () => ok(tournee(7, AUJOURDHUI)) }
    ));
    rendreEcran(<GardienHomePage />, { role: "GARDIEN" });

    await screen.findByRole("heading", { name: "Camion en approche" });
    expect(screen.getByText("Vérifiez que les conteneurs sont sortis.")).toBeTruthy();
    expect(screen.getByText("Approche signalée à 07:05.")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/minutes/);
    expect(screen.getByRole("button", { name: "Signaler un problème" })).toBeTruthy();
  });

  it("ne conclut pas « aucun passage » quand une tournée ne peut pas être vérifiée", async () => {
    await preparer(routes([arret(7, "EN_ATTENTE")], [], { "GET /tournees/7": () => echec(500) }));
    rendreEcran(<GardienHomePage />, { role: "GARDIEN" });

    await screen.findByText("Impossible de vérifier tous les passages d'aujourd'hui.");
    expect(screen.queryByRole("heading", { name: "Aucun passage enregistré" })).toBeNull();
  });
});

describe("alertes gardien", () => {
  it("marque une alerte comme lue par un vrai bouton, et ne dit pas « tout lu » en cas de panne", async () => {
    const lues: number[] = [];
    const alerte = { id: 4, titre: "Collecte terminée", message: "Rentrez les bacs.", lu: false } as Notification;
    rendreEcran(<GardienAlertsPage />, {
      role: "GARDIEN",
      notifications: { notifications: [alerte], nonLuesCount: 1, marquerLue: async (id) => { lues.push(id); } },
    });

    const liste = screen.getByRole("list", { name: "Alertes" });
    expect(within(liste).getByText("Non lue")).toBeTruthy();
    await userEvent.click(within(liste).getByRole("button", { name: /^Marquer comme lue : Collecte terminée/ }));

    expect(lues).toEqual([4]);
  });

  it("signale la panne au lieu d'une liste vide", () => {
    rendreEcran(<GardienAlertsPage />, { role: "GARDIEN", notifications: { erreurChargement: true } });

    expect(screen.getByRole("alert").textContent).toContain("Impossible de charger vos alertes.");
    expect(screen.queryByText("Tout est lu")).toBeNull();
    expect(screen.queryByText("Aucune alerte pour le moment.")).toBeNull();
  });
});

describe("accueil habitant", () => {
  it("met en avant la prochaine collecte et n'affirme rien sur aujourd'hui sans preuve", async () => {
    const { demandes } = await preparer(routes([arret(9, "EN_ATTENTE")], [DEMAIN]));
    rendreEcran(<HabitantHomePage />, { role: "HABITANT" });

    await screen.findByText("Demain");
    expect(screen.getByText("Tri sélectif")).toBeTruthy();
    expect(screen.getByText("Vers 07:30")).toBeTruthy();
    expect(screen.getByText("Sortez vos bacs avant le passage, prévu vers 07:30.")).toBeTruthy();
    expect(screen.queryByText("Aujourd'hui")).toBeNull();
    expect(document.body.textContent).not.toMatch(/pas encore passé|en attente|notifications/i);
    // Le backend refuse les tournées à ce rôle.
    expect(demandes.filter((u) => u.startsWith("/tournees"))).toEqual([]);
  });

  it("ne dit pas de sortir les bacs quand un passage est confirmé aujourd'hui", async () => {
    await preparer(routes(
      [arret(9, "COLLECTE_CONFIRMEE", { heureCollecte: `${AUJOURDHUI}T06:40:00` })],
      [{ ...DEMAIN, jourSemaine: JOUR_SEMAINE, heureEstimee: undefined }]
    ));
    rendreEcran(<HabitantHomePage />, { role: "HABITANT" });

    await screen.findByRole("heading", { name: "Collecte confirmée" });
    expect(screen.getByText("Confirmée à 06:40.")).toBeTruthy();
    expect(screen.getByText("Un passage a déjà été confirmé aujourd'hui.")).toBeTruthy();
    expect(screen.queryByText(/Sortez vos bacs/)).toBeNull();
    expect(screen.getByText("Heure non communiquée")).toBeTruthy();
  });

  it("distingue un calendrier vide d'une panne", async () => {
    await preparer({ ...routes([]), "GET /calendriers-collecte/residence/1": () => echec(500) });
    rendreEcran(<HabitantHomePage />, { role: "HABITANT" });

    await screen.findByText("Impossible de charger vos informations de collecte.");
    expect(screen.queryByText("Aucune collecte programmée pour votre résidence.")).toBeNull();
  });
});
