import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import ChauffeurTourneePage from "./ChauffeurTourneePage";
import { rendreEcran } from "../../../test/rendreEcran";
import { echec, ok, simulerBackend, type Reponse } from "../../../test/backend";
import { fileDuCompteActif } from "../../../utils/offlineQueue";
import { ouvrirSession } from "../../../test/session";
import type { Arret, StatutArret, StatutTournee, Tournee } from "../../../types";

const gps = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  watchPosition: vi.fn(),
  clearWatch: vi.fn(),
}));
vi.mock("@capacitor/geolocation", () => ({ Geolocation: gps }));

beforeEach(() => {
  vi.resetAllMocks();
  gps.checkPermissions.mockResolvedValue({ location: "granted" });
  gps.watchPosition.mockResolvedValue("watch-1");
});

const arret = (id: number, ordre: number, residenceNom: string, statut: StatutArret = "EN_ATTENTE"): Arret => ({
  id, ordre, residenceNom, statut,
  tourneeId: 59, residenceId: id, nbConteneurs: 2, scoreConfiance: 0, incident: statut === "INCIDENT",
});

/** Backend avec état : les actions acceptées changent les lectures suivantes. */
const monde = (
  statutTournee: StatutTournee,
  arrets: Arret[],
  surcharges: Record<string, (config: InternalAxiosRequestConfig) => Reponse> = {}
) => {
  const tournee = {
    id: 59, statut: statutTournee, dateTournee: "2026-11-28", typeCollecteId: 1,
    typeCollecteLibelle: "Ordures ménagères", camionId: 1, camionImmatriculation: "AB-123-CD",
    chauffeurId: 3, chauffeurNom: "Test", chauffeurPrenom: "Compte", arrets: [],
  } as Tournee;
  const copies = arrets.map((a) => ({ ...a }));

  const routes: Record<string, (config: InternalAxiosRequestConfig) => Reponse> = {
    "GET /tournees": () => ok([{ ...tournee }]),
    "GET /arrets/tournee/59": () => ok(copies.map((a) => ({ ...a }))),
    "PATCH /tournees/59/demarrer": () => ok(Object.assign(tournee, { statut: "EN_COURS" })),
    "PATCH /tournees/59/terminer": () => ok(Object.assign(tournee, { statut: "TERMINEE" })),
  };
  for (const a of copies) {
    routes[`PATCH /arrets/${a.id}/statut`] = (config) =>
      ok({ ...Object.assign(a, { statut: config.params.statut }) });
    routes[`PATCH /arrets/${a.id}/incident`] = () => ok({ ...Object.assign(a, { statut: "INCIDENT" }) });
  }
  return simulerBackend({ ...routes, ...surcharges });
};

const ouvrir = () => rendreEcran(<ChauffeurTourneePage />, { role: "CHAUFFEUR" });
const bouton = (nom: string | RegExp) => screen.findByRole("button", { name: nom });
const aucunBouton = (nom: string | RegExp) => expect(screen.queryByRole("button", { name: nom })).toBeNull();
const toasts = () => screen.getByRole("list", { name: "toasts" }).textContent ?? "";

// Données volontairement dans le désordre.
const DEUX_ARRETS = [arret(11, 2, "Résidence B"), arret(10, 1, "Résidence A")];

describe("tournée planifiée", () => {
  it("n'offre que le démarrage, sans lire la position, puis passe au premier arrêt", async () => {
    const backend = monde("PLANIFIEE", DEUX_ARRETS);
    ouvrir();

    const demarrer = await bouton("Démarrer la tournée");
    aucunBouton(/Valider/);
    expect(gps.watchPosition).not.toHaveBeenCalled();

    await userEvent.click(demarrer);

    await bouton("Valider cet arrêt : Résidence A");
    expect(backend.nombre("PATCH /tournees/59/demarrer")).toBe(1);
    await waitFor(() => expect(gps.watchPosition).toHaveBeenCalledTimes(1));
  });

  it("affiche le refus du serveur près du bouton", async () => {
    monde("PLANIFIEE", DEUX_ARRETS, { "PATCH /tournees/59/demarrer": () => echec(409, "Déjà démarrée") });
    ouvrir();

    await userEvent.click(await bouton("Démarrer la tournée"));

    expect((await screen.findByRole("alert")).textContent).toBe("Déjà démarrée");
    expect(toasts()).not.toContain("success");
  });
});

describe("validation d'un arrêt", () => {
  it("met en avant le premier arrêt dans l'ordre et envoie la validation attendue", async () => {
    let envoye: unknown;
    const backend = monde("EN_COURS", DEUX_ARRETS);
    ouvrir();
    await screen.findByRole("heading", { name: "Résidence A" });
    expect(screen.getByText("Prochain arrêt · 1 sur 2")).toBeTruthy();
    await waitFor(() => expect(gps.watchPosition).toHaveBeenCalledTimes(1));
    const { default: client } = await import("../../../api/axios");
    client.interceptors.request.use((c) => { if (c.method === "patch") envoye = c.params; return c; });

    await userEvent.click(await bouton("Valider cet arrêt : Résidence A"));

    await screen.findByRole("heading", { name: "Résidence B" });
    expect(envoye).toEqual({ statut: "COLLECTE_CONFIRMEE" });
    expect(backend.nombre("PATCH /arrets/10/statut")).toBe(1);
    expect(toasts()).toContain("success : Arrêt validé.");
    expect(screen.getByRole("progressbar", { name: "1 arrêt traité sur 2" })).toBeTruthy();
    // Le suivi n'est ni coupé ni relancé quand l'arrêt mis en avant change.
    expect(gps.watchPosition).toHaveBeenCalledTimes(1);
    expect(gps.clearWatch).not.toHaveBeenCalled();
  });

  it("ne laisse pas un double appui valider l'arrêt suivant", async () => {
    const backend = monde("EN_COURS", DEUX_ARRETS);
    ouvrir();

    await userEvent.click(await bouton("Valider cet arrêt : Résidence A"));
    const suivant = await bouton("Valider cet arrêt : Résidence B");
    await userEvent.click(suivant);

    expect(backend.nombre("PATCH /arrets/11/statut")).toBe(0);
    await waitFor(() => expect((suivant as HTMLButtonElement).disabled).toBe(false), { timeout: 3000 });
  });

  it("n'annonce pas de succès quand le serveur répond 200 sans rien changer", async () => {
    monde("EN_COURS", DEUX_ARRETS, { "PATCH /arrets/10/statut": () => ok(arret(10, 1, "Résidence A")) });
    ouvrir();

    await userEvent.click(await bouton("Valider cet arrêt : Résidence A"));

    await waitFor(() => expect(toasts()).toContain("error : Le serveur n'a pas enregistré la validation"));
    expect(toasts()).not.toContain("success");
    expect(screen.getByRole("heading", { name: "Résidence A" })).toBeTruthy();
  });

  it("hors ligne : met en file, ne dit pas « validé » et ne propose pas de terminer", async () => {
    const coupure = (config: InternalAxiosRequestConfig): Reponse => {
      throw new AxiosError("Network Error", "ERR_NETWORK", config);
    };
    await ouvrirSession(3);
    monde("EN_COURS", [arret(10, 1, "Résidence A")], { "PATCH /arrets/10/statut": coupure });
    ouvrir();

    await userEvent.click(await bouton("Valider cet arrêt : Résidence A"));

    await screen.findByRole("heading", { name: "Actions en attente d'envoi" });
    expect(fileDuCompteActif().map((a) => a.type)).toEqual(["validerArret"]);
    expect(toasts()).toContain("info : Pas de réseau — sera renvoyé automatiquement.");
    expect(toasts()).not.toContain("success");
    const liste = screen.getByRole("list", { name: "Arrêts de la tournée" });
    expect(within(liste).getByText("En attente d'envoi")).toBeTruthy();
    expect(within(liste).queryByText("Confirmé")).toBeNull();
    aucunBouton(/Valider/);
    aucunBouton("Terminer la tournée");
  });

  it("permet de traiter un autre arrêt que le suivant", async () => {
    const backend = monde("EN_COURS", DEUX_ARRETS);
    ouvrir();

    await userEvent.click(await bouton("Choisir l'arrêt Résidence B"));

    expect(await screen.findByText("Arrêt choisi · 2 sur 2")).toBeTruthy();
    await userEvent.click(await bouton("Valider cet arrêt : Résidence B"));
    await waitFor(() => expect(backend.nombre("PATCH /arrets/11/statut")).toBe(1));
    expect(backend.nombre("PATCH /arrets/10/statut")).toBe(0);
  });
});

describe("incident", () => {
  const ouvrirFormulaire = async () => {
    await userEvent.click(await bouton("Signaler un incident"));
    await userEvent.type(screen.getByLabelText("Que se passe-t-il à cet arrêt ?"), "Accès bloqué");
  };

  it("laisse une seule action principale, puis envoie la description", async () => {
    let corps: unknown;
    const backend = monde("EN_COURS", DEUX_ARRETS, {
      "PATCH /arrets/10/incident": (config) => {
        corps = JSON.parse(config.data as string);
        return ok(arret(10, 1, "Résidence A", "INCIDENT"));
      },
    });
    ouvrir();
    await ouvrirFormulaire();
    aucunBouton(/Valider/);

    await userEvent.click(screen.getByRole("button", { name: "Envoyer l'incident" }));

    await waitFor(() => expect(toasts()).toContain("success : Incident signalé."));
    expect(corps).toEqual({ descriptionIncident: "Accès bloqué" });
    expect(backend.nombre("PATCH /arrets/10/incident")).toBe(1);
    // Ouvrir le formulaire puis signaler ne relance pas le suivi.
    expect(gps.watchPosition).toHaveBeenCalledTimes(1);
    expect(gps.clearWatch).not.toHaveBeenCalled();
  });

  it("garde la saisie et le dit quand le serveur ignore l'incident", async () => {
    monde("EN_COURS", DEUX_ARRETS, { "PATCH /arrets/10/incident": () => ok(arret(10, 1, "Résidence A")) });
    ouvrir();
    await ouvrirFormulaire();

    await userEvent.click(screen.getByRole("button", { name: "Envoyer l'incident" }));

    expect((await screen.findByRole("alert")).textContent).toContain("n'a pas enregistré l'incident");
    expect((screen.getByLabelText("Que se passe-t-il à cet arrêt ?") as HTMLInputElement).value).toBe("Accès bloqué");
    expect(toasts()).not.toContain("success");
  });
});

describe("clôture", () => {
  const TRAITES = [arret(10, 1, "Résidence A", "COLLECTE_CONFIRMEE"), arret(11, 2, "Résidence B", "INCIDENT")];

  it("exige une confirmation, et n'envoie rien si on annule", async () => {
    const backend = monde("EN_COURS", TRAITES);
    ouvrir();

    await userEvent.click(await bouton("Terminer la tournée"));
    const dialogue = screen.getByRole("dialog", { name: "Terminer la tournée ?" });
    await userEvent.click(within(dialogue).getByRole("button", { name: "Annuler" }));
    expect(backend.nombre("PATCH /tournees/59/terminer")).toBe(0);

    await userEvent.click(await bouton("Terminer la tournée"));
    await userEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Terminer la tournée" })
    );

    await screen.findByRole("heading", { name: "Tournée terminée" });
    expect(backend.nombre("PATCH /tournees/59/terminer")).toBe(1);
    expect(screen.getByText("1 collecte confirmée · 1 incident")).toBeTruthy();
    aucunBouton("Terminer la tournée");
  });
});

describe("états sans action", () => {
  it("distingue une panne de l'absence de tournée", async () => {
    simulerBackend({ "GET /tournees": () => echec(500) });
    ouvrir();

    await screen.findByText("Impossible de charger la tournée.");
    expect(screen.queryByText("Aucune tournée programmée aujourd'hui.")).toBeNull();
  });
});
