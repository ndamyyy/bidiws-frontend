// Écrans Syndic et Administration : périmètre par rôle, états distincts,
// actions sensibles et filtres mémorisés.

import { describe, expect, it } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DashboardPage from "./syndic/DashboardPage/DashboardPage";
import TourneesPage from "./syndic/TourneesPage/TourneesPage";
import ResidencesPage from "./syndic/ResidencesPage/ResidencesPage";
import AdminTourneesPage from "./admin/AdminTourneesPage/AdminTourneesPage";
import AdminUsersPage from "./admin/AdminUsersPage/AdminUsersPage";
import AdminAppareilsIotPage from "./admin/AdminAppareilsIotPage/AdminAppareilsIotPage";
import { rendreEcran } from "../test/rendreEcran";
import { echec, ok, simulerBackend } from "../test/backend";
import { dateDuJourISO } from "../utils/dates";
import type { Arret, StatutArret, StatutTournee, Tournee } from "../types";

const tournee = (statut: StatutTournee, zoneId?: number) => ({
  id: 10, statut, dateTournee: dateDuJourISO(), typeCollecteId: 1, typeCollecteLibelle: "Ordures ménagères",
  camionId: 1, camionImmatriculation: "AB-123-CD", chauffeurId: 5, chauffeurNom: "Sow",
  chauffeurPrenom: "Awa", zoneId, arrets: [],
}) as Tournee;

const arret = (id: number, statut: StatutArret, residenceNom = "Les Palmiers") => ({
  id, ordre: id, statut, tourneeId: 10, residenceId: id, residenceNom, nbConteneurs: 2,
  scoreConfiance: 0, incident: false,
}) as Arret;

const RESIDENCE = { id: 1, nom: "Les Palmiers", adresse: "1 rue A", codePostal: "21000", villeNom: "Thiès", actif: true };

const bouton = (nom: string | RegExp) => screen.findByRole("button", { name: nom });
const toasts = () => screen.getByRole("list", { name: "toasts" }).textContent ?? "";
const choisir = async (menu: string | RegExp, entree: string) => {
  await userEvent.click(await bouton(menu));
  await userEvent.click(screen.getByRole("menuitem", { name: entree }));
};

// ─────────────────────────────────────────
// TABLEAU DE BORD
// ─────────────────────────────────────────

describe("tableau de bord", () => {
  it("reconstitue le suivi du syndic sans les listes qui lui sont refusées", async () => {
    const backend = simulerBackend({
      "GET /residences": () => ok([RESIDENCE]),
      "GET /arrets/residence/1": () => ok([arret(1, "INCIDENT")]),
      "GET /tournees/10": () => ok(tournee("EN_COURS")),
    });
    rendreEcran(<DashboardPage />, { role: "SYNDIC" });

    const points = await screen.findByRole("list", { name: "Points à surveiller" });
    expect(points.textContent).toContain("1 incident");
    expect(backend.nombre("GET /tournees")).toBe(0);
    expect(backend.nombre("GET /signalements")).toBe(0);
    screen.getByText("Signalements indisponibles pour votre rôle");
  });

  it("dit au bailleur que le suivi est indisponible, sans interroger le serveur", async () => {
    const backend = simulerBackend({});
    rendreEcran(<DashboardPage />, { role: "BAILLEUR" });

    screen.getByText("Suivi des tournées indisponible pour votre rôle");
    expect(screen.queryByText("Rien à signaler")).toBeNull();
    expect(screen.queryByRole("button", { name: "Ouvrir le suivi des tournées" })).toBeNull();
    expect(backend.appels).toEqual([]);
  });

  it("n'annonce « Rien à signaler » que si toutes les sources ont répondu", async () => {
    let enPanne = true;
    simulerBackend({
      "GET /tournees": () => ok([tournee("EN_COURS")]),
      "GET /arrets/tournee/10": () => (enPanne ? echec(500) : ok([arret(1, "EN_ATTENTE")])),
      "GET /signalements": () => ok([]),
    });
    rendreEcran(<DashboardPage />, { role: "ADMIN" });

    await screen.findByText(/Surveillance incomplète : une partie des tournées/);
    expect(screen.queryByText("Rien à signaler")).toBeNull();

    enPanne = false;
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await screen.findByText("Rien à signaler");
  });
});

// ─────────────────────────────────────────
// SUIVI DES TOURNÉES
// ─────────────────────────────────────────

describe("suivi des tournées", () => {
  const monde = (reponseValidation: StatutArret) =>
    simulerBackend({
      "GET /tournees": () => ok([tournee("EN_COURS")]),
      "GET /arrets/tournee/10": () => ok([arret(1, "EN_ATTENTE")]),
      "PATCH /arrets/1/statut": () => ok(arret(1, reponseValidation)),
    });
  const ouvrirDetail = async () => userEvent.click(await bouton(/^Détails de la tournée/));

  it("n'offre pas la validation au syndic", async () => {
    simulerBackend({
      "GET /residences": () => ok([RESIDENCE]),
      "GET /arrets/residence/1": () => ok([arret(1, "EN_ATTENTE")]),
      "GET /tournees/10": () => ok(tournee("EN_COURS")),
    });
    rendreEcran(<TourneesPage />, { role: "SYNDIC" });
    await ouvrirDetail();

    screen.getByText(/La validation d'un arrêt est réservée/);
    expect(screen.queryByRole("button", { name: /^Valider l'arrêt/ })).toBeNull();
  });

  it("n'annonce pas de succès quand le serveur répond 200 sans rien changer", async () => {
    monde("EN_ATTENTE");
    rendreEcran(<TourneesPage />, { role: "ADMIN" });
    await ouvrirDetail();

    await userEvent.click(await bouton("Valider l'arrêt Les Palmiers"));

    await waitFor(() => expect(toasts()).toContain("n'a pas enregistré la validation"));
    expect(toasts()).not.toContain("success");
  });

  it("confirme la validation réellement enregistrée", async () => {
    const backend = monde("COLLECTE_CONFIRMEE");
    rendreEcran(<TourneesPage />, { role: "ADMIN" });
    await ouvrirDetail();

    await userEvent.click(await bouton("Valider l'arrêt Les Palmiers"));

    await waitFor(() => expect(toasts()).toContain("success : Arrêt validé."));
    expect(backend.nombre("PATCH /arrets/1/statut")).toBe(1);
  });
});

// ─────────────────────────────────────────
// RÉSIDENCES ET FILTRES MÉMORISÉS
// ─────────────────────────────────────────

describe("résidences", () => {
  const routes = {
    "GET /residences": () => ok([RESIDENCE, { ...RESIDENCE, id: 2, nom: "Les Étoiles" }]),
    "GET /residence-gardiens/residence/1": () => ok([]),
    "GET /residence-gardiens/residence/2": () => echec(500),
    "GET /arrets/residence/1": () => ok([]),
    "GET /arrets/residence/2": () => ok([]),
  };

  it("réserve l'ajout aux rôles autorisés", async () => {
    simulerBackend(routes);
    rendreEcran(<ResidencesPage />, { role: "SYNDIC" });

    await screen.findByRole("table", { name: "Résidences" });
    expect(screen.queryByRole("button", { name: "Ajouter une résidence" })).toBeNull();
  });

  it("distingue un gardien absent d'un gardien non chargé", async () => {
    simulerBackend(routes);
    rendreEcran(<ResidencesPage />, { role: "ADMIN" });

    await screen.findByText("Aucun gardien");
    await screen.findByText("Indisponible");
  });

  it("retrouve les filtres au retour sur la page et permet de les effacer", async () => {
    simulerBackend(routes);
    const premiere = rendreEcran(<ResidencesPage />, { role: "ADMIN" });
    await userEvent.type(await screen.findByLabelText("Rechercher"), "etoiles");
    await screen.findByText("1 résultat sur 2");
    premiere.unmount();

    rendreEcran(<ResidencesPage />, { role: "ADMIN" });
    await screen.findByText("1 résultat sur 2");
    expect((screen.getByLabelText("Rechercher") as HTMLInputElement).value).toBe("etoiles");

    await userEvent.click(screen.getByRole("button", { name: "Réinitialiser les filtres" }));
    await screen.findByText("2 au total");
  });
});

// ─────────────────────────────────────────
// ACTIONS SENSIBLES (ADMINISTRATION)
// ─────────────────────────────────────────

describe("annulation d'une tournée", () => {
  const ANNULER = "PATCH /tournees/10/annuler";

  it("n'envoie rien avant confirmation, puis une seule requête", async () => {
    const backend = simulerBackend({
      "GET /tournees": () => ok([tournee("PLANIFIEE")]),
      "GET /arrets/tournee/10": () => ok([]),
      [ANNULER]: () => ok(tournee("ANNULEE")),
    });
    rendreEcran(<AdminTourneesPage />, { role: "ADMIN" });

    await choisir(/^Actions pour la tournée n° 10/, "Annuler la tournée");
    const dialogue = screen.getByRole("dialog", { name: "Annuler cette tournée ?" });
    expect(backend.nombre(ANNULER)).toBe(0);

    await userEvent.click(within(dialogue).getByRole("button", { name: "Annuler la tournée" }));

    await waitFor(() => expect(toasts()).toContain("success : Tournée annulée."));
    expect(backend.nombre(ANNULER)).toBe(1);
  });

  it("n'est pas proposée pour une tournée déjà commencée", async () => {
    simulerBackend({
      "GET /tournees": () => ok([tournee("EN_COURS")]),
      "GET /arrets/tournee/10": () => ok([]),
    });
    rendreEcran(<AdminTourneesPage />, { role: "ADMIN" });

    await userEvent.click(await bouton(/^Actions pour la tournée n° 10/));
    expect(screen.queryByRole("menuitem", { name: "Annuler la tournée" })).toBeNull();
  });

  it("garde la sélection des suggestions quand les arrêts sont rafraîchis", async () => {
    let statut: StatutArret = "EN_ATTENTE";
    const backend = simulerBackend({
      "GET /tournees": () => ok([tournee("PLANIFIEE", 4)]),
      "GET /arrets/tournee/10": () => ok([arret(1, statut)]),
      "GET /residences": () => ok([RESIDENCE]),
      "GET /calendriers-collecte/residences-a-desservir": () =>
        ok([RESIDENCE, { ...RESIDENCE, id: 2, nom: "Les Étoiles" }]),
    });
    const { cache } = rendreEcran(<AdminTourneesPage />, { role: "ADMIN" });
    await choisir(/^Actions pour la tournée n° 10/, "Gérer les arrêts");
    await userEvent.click(await bouton("Suggérer depuis le calendrier"));
    const dialogue = screen.getByRole("dialog", { name: "Suggestions du calendrier" });

    // La résidence déjà desservie (n° 1) n'est pas reproposée.
    const case2 = await within(dialogue).findByRole("checkbox", { name: /Les Étoiles/ });
    expect(within(dialogue).getAllByRole("checkbox")).toHaveLength(1);
    await userEvent.click(case2);

    await within(dialogue).findByRole("button", { name: "Créer 0 arrêt" });

    // Le panneau parent se redessine pendant que la fenêtre est ouverte.
    statut = "COLLECTE_PROBABLE";
    await act(() => cache.invalidateQueries({ queryKey: ["arrets"] }));
    await screen.findByText("Probable");

    within(dialogue).getByRole("button", { name: "Créer 0 arrêt" });
    expect(within(dialogue).getByRole<HTMLInputElement>("checkbox", { name: /Les Étoiles/ }).checked).toBe(false);
    expect(backend.nombre("GET /calendriers-collecte/residences-a-desservir")).toBe(1);
  });
});

describe("comptes utilisateurs", () => {
  const MAIRE = { id: 8, nom: "Diop", prenom: "Fatou", email: "f@exemple.test", role: "HABITANT", actif: true };

  it("confirme la désactivation avant de l'envoyer", async () => {
    const DESACTIVER = "PATCH /admin/utilisateurs/8/desactiver";
    const backend = simulerBackend({
      "GET /admin/utilisateurs": () => ok([MAIRE]),
      [DESACTIVER]: () => ok(),
    });
    rendreEcran(<AdminUsersPage />, { role: "ADMIN" });

    await choisir("Actions pour Fatou Diop", "Désactiver");
    const dialogue = screen.getByRole("dialog", { name: "Désactiver Fatou Diop ?" });
    expect(backend.nombre(DESACTIVER)).toBe(0);

    await userEvent.click(within(dialogue).getByRole("button", { name: "Désactiver" }));
    await waitFor(() => expect(backend.nombre(DESACTIVER)).toBe(1));
  });

  it("dit que le compte existe quand seule la ville a échoué", async () => {
    simulerBackend({
      "GET /admin/utilisateurs": () => ok([MAIRE]),
      "GET /villes": () => ok([{ id: 2, nom: "Thiès" }]),
      "POST /admin/utilisateurs": () => ok({ ...MAIRE, id: 9, role: "MAIRIE" }),
      "PATCH /admin/utilisateurs/9/ville": () => echec(500),
    });
    rendreEcran(<AdminUsersPage />, { role: "ADMIN" });
    await userEvent.click(await bouton("Ajouter un utilisateur"));

    const dialogue = screen.getByRole("dialog", { name: "Ajouter un utilisateur" });
    const champ = (nom: RegExp) => within(dialogue).getByLabelText(nom);
    await userEvent.type(champ(/^Prénom/), "Ali");
    await userEvent.type(champ(/^Nom/), "Ba");
    await userEvent.type(champ(/^Email/), "ali@exemple.test");
    await userEvent.type(champ(/^Mot de passe/), "x".repeat(12));
    await userEvent.selectOptions(champ(/^Rôle/), "MAIRIE");
    await within(dialogue).findByRole("option", { name: "Thiès" });
    await userEvent.selectOptions(champ(/^Ville/), "2");
    await userEvent.click(within(dialogue).getByRole("button", { name: "Créer l'utilisateur" }));

    await waitFor(() => expect(toasts()).toContain("Compte créé, mais sa ville n'a pas été enregistrée"));
    expect(toasts()).not.toContain("success");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("clés des appareils IoT", () => {
  const APPAREIL = { id: 4, identifiantMateriel: "CAPT-1", typeAppareil: "CAPTEUR_BENNE", actif: true, camionId: 1, camionImmatriculation: "AB-123-CD" };
  const REGENERER = "POST /appareils-iot/4/regenerer-cle";

  it("confirme la régénération, et protège la clé affichée", async () => {
    const backend = simulerBackend({
      "GET /appareils-iot": () => ok([APPAREIL]),
      [REGENERER]: () => ok({ ...APPAREIL, cleApi: "cle-de-test" }),
    });
    rendreEcran(<AdminAppareilsIotPage />, { role: "ADMIN" });

    await choisir("Actions pour CAPT-1", "Régénérer la clé");
    const dialogue = screen.getByRole("dialog", { name: "Régénérer la clé de CAPT-1 ?" });
    expect(backend.nombre(REGENERER)).toBe(0);
    await userEvent.click(within(dialogue).getByRole("button", { name: "Régénérer la clé" }));
    await screen.findByText("cle-de-test");

    // Une seconde clé remplacerait la première, perdue pour de bon.
    await choisir("Actions pour CAPT-1", "Régénérer la clé");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(backend.nombre(REGENERER)).toBe(1);
    screen.getByText("cle-de-test");
  });

  it("n'abandonne pas les clés d'un import sans confirmation, et ne les affiche jamais", async () => {
    simulerBackend({
      "GET /appareils-iot": () => ok([APPAREIL]),
      "POST /appareils-iot/import": () =>
        ok({ crees: [{ ...APPAREIL, id: 5, identifiantMateriel: "CAPT-2", cleApi: "cle-importee" }], echecs: [] }),
    });
    rendreEcran(<AdminAppareilsIotPage />, { role: "ADMIN" });
    await userEvent.click(await bouton("Importer un fichier CSV"));
    await userEvent.upload(
      screen.getByLabelText("Fichier CSV"), new File(["a"], "lot.csv", { type: "text/csv" }));
    await bouton("Télécharger les clés (1)");
    expect(document.body.textContent).not.toContain("cle-importee");

    await userEvent.click(screen.getByRole("button", { name: "Fermer le résumé" }));
    const dialogue = screen.getByRole("dialog", { name: "Fermer sans télécharger les clés ?" });
    await userEvent.click(within(dialogue).getByRole("button", { name: "Retour" }));

    screen.getByRole("button", { name: "Télécharger les clés (1)" });
  });
});
