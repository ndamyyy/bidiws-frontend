import { beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import {
  createSignalementOffline, fileDuCompteActif, isolerActionsSansAuteur, OfflineQueuedError,
  replayQueue, signalerIncidentOffline, validerArretOffline,
} from "./offlineQueue";
import { definirCompteActif } from "./compteActif";
import { getRefreshToken, getToken, removeTokens, setTokens } from "../api/tokenStorage";
import { jetonDe, ouvrirSession } from "../test/session";
import { echec, ok, simulerBackend, type Reponse } from "../test/backend";

const A = 1;
const B = 2;
const CLE = "bidiws_offline_queue";

type Route = (config: InternalAxiosRequestConfig) => Reponse | Promise<Reponse>;

// Aucune réponse du serveur : c'est ce qui définit une coupure réseau.
const coupure: Route = (config) => {
  throw new AxiosError("Network Error", "ERR_NETWORK", config);
};
const accepte: Route = (config) => ok({ statut: config.params?.statut ?? "INCIDENT" });

const stockees = (): { proprietaire: { utilisateurId: number }; args: { arretId?: number } }[] =>
  JSON.parse(localStorage.getItem(CLE) ?? "[]");
const arretsStockes = () => stockees().map((a) => a.args.arretId);
const arretsEnAttente = () => fileDuCompteActif().map((a) => ("arretId" in a.args ? a.args.arretId : null));

const routesArrets = (reponse: Route, ids = [10, 11, 12, 20]): Record<string, Route> =>
  Object.fromEntries(ids.map((id) => [`PATCH /arrets/${id}/statut`, reponse]));

/** Met des validations en file comme le ferait l'application hors ligne. */
const mettreEnFile = async (...ids: number[]) => {
  simulerBackend(routesArrets(coupure));
  for (const id of ids) {
    await expect(validerArretOffline(id, "COLLECTE_CONFIRMEE")).rejects.toBeInstanceOf(OfflineQueuedError);
  }
};

const envois = (backend: ReturnType<typeof simulerBackend>) =>
  backend.appels.filter((a) => !a.cle.startsWith("POST /auth/"));

beforeEach(async () => {
  await removeTokens();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("mise en file", () => {
  it("rattache chaque action à son auteur, avec sa ville quand elle existe", async () => {
    await ouvrirSession(A, 7);
    await mettreEnFile(10);

    expect(stockees()[0].proprietaire).toEqual({ utilisateurId: A, villeId: 7 });
  });

  it("rattache aussi les incidents et les signalements", async () => {
    await ouvrirSession(A);
    simulerBackend({ "PATCH /arrets/10/incident": coupure, "POST /signalements": coupure });

    await expect(signalerIncidentOffline(10, { descriptionIncident: "Accès bloqué" })).rejects.toBeInstanceOf(OfflineQueuedError);
    await expect(createSignalementOffline({ residenceId: 1, type: "AUTRE" })).rejects.toBeInstanceOf(OfflineQueuedError);

    expect(stockees().map((a) => a.proprietaire.utilisateurId)).toEqual([A, A]);
  });

  it.each([
    ["aucun compte connecté, aucun jeton", async () => undefined],
    ["un jeton sans compte connecté", async () => { await setTokens(jetonDe(A), "r"); }],
  ])("refuse la mise en file : %s", async (_cas, preparer) => {
    await preparer();
    simulerBackend(routesArrets(coupure));

    const erreur = await validerArretOffline(10, "COLLECTE_CONFIRMEE").catch((e: unknown) => e);

    // L'écran reçoit l'échec réseau : il n'annonce aucun renvoi.
    expect(erreur).toBeInstanceOf(AxiosError);
    expect(stockees()).toEqual([]);
  });

  it.each([
    ["le jeton a disparu", async () => { await removeTokens(); }],
    ["le jeton est celui d'un autre compte (autre onglet)", async () => { await setTokens(jetonDe(B), "r"); }],
    ["le jeton est illisible", async () => { await setTokens("jeton-illisible", "r"); }],
  ])("n'envoie ni ne met en file quand %s", async (_cas, alterer) => {
    await ouvrirSession(A);
    await alterer();
    const backend = simulerBackend(routesArrets(accepte));

    const erreur = await validerArretOffline(10, "COLLECTE_CONFIRMEE").catch((e: unknown) => e);

    expect(erreur).toMatchObject({ name: "SessionDifferenteError" });
    expect(backend.appels).toEqual([]);
    expect(stockees()).toEqual([]);
  });

  it("ne met rien en file si la session se ferme pendant l'appel", async () => {
    await ouvrirSession(A);
    simulerBackend(routesArrets((config) => {
      definirCompteActif(null);
      return coupure(config);
    }));

    const erreur = await validerArretOffline(10, "COLLECTE_CONFIRMEE").catch((e: unknown) => e);

    expect(erreur).toBeInstanceOf(AxiosError);
    expect(stockees()).toEqual([]);
  });

  it("remonte un échec quand la file ne peut pas être enregistrée", async () => {
    await ouvrirSession(A);
    simulerBackend(routesArrets(coupure));
    const ecrire = Storage.prototype.setItem;
    const stockagePlein = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, cle, valeur) {
      if (cle === CLE) throw new DOMException("quota", "QuotaExceededError");
      ecrire.call(this, cle, valeur);
    });

    const erreur = await validerArretOffline(10, "COLLECTE_CONFIRMEE").catch((e: unknown) => e);

    expect(erreur).toBeInstanceOf(AxiosError);
    stockagePlein.mockRestore();
  });

  it.each([409, 500])("ne met pas en file une action à laquelle le serveur répond %i", async (statut) => {
    await ouvrirSession(A);
    simulerBackend(routesArrets(() => echec(statut)));

    await expect(validerArretOffline(10, "COLLECTE_CONFIRMEE")).rejects.toMatchObject({ response: { status: statut } });
    expect(stockees()).toEqual([]);
  });
});

describe("isolation entre comptes", () => {
  it("une action du compte A ne part jamais sous le compte B", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    simulerBackend({ "PATCH /arrets/10/incident": coupure, "POST /signalements": coupure });
    await signalerIncidentOffline(11, { descriptionIncident: "x" }).catch(() => undefined);
    await ouvrirSession(A);
    simulerBackend({ "POST /signalements": coupure });
    await createSignalementOffline({ residenceId: 1, type: "AUTRE" }).catch(() => undefined);
    const avant = stockees();

    await ouvrirSession(B);
    const backend = simulerBackend({});
    const bilan = await replayQueue();

    expect(backend.appels).toEqual([]);
    expect(fileDuCompteActif()).toEqual([]);
    expect(bilan).toEqual({ utilisateurId: B, succeeded: 0, failed: 0, stoppedEarly: false });
    expect(stockees()).toEqual(avant);
  });

  it("ne rejoue ni n'affiche rien sans session", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    definirCompteActif(null);
    const backend = simulerBackend({});

    await replayQueue();

    expect(fileDuCompteActif()).toEqual([]);
    expect(backend.appels).toEqual([]);
    expect(arretsStockes()).toEqual([10]);
  });

  it("ne rejoue rien si le jeton appartient à un autre compte que celui de l'onglet", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10, 11);
    await setTokens(jetonDe(B), "renouvellement-b"); // connexion de B dans un autre onglet
    const backend = simulerBackend(routesArrets(accepte));

    const bilan = await replayQueue();

    expect(backend.appels).toEqual([]);
    expect(bilan).toMatchObject({ succeeded: 0, failed: 0, stoppedEarly: true });
    expect(arretsStockes()).toEqual([10, 11]);
  });

  it("s'arrête quand un autre compte se connecte pendant le rejeu", async () => {
    await ouvrirSession(B);
    await mettreEnFile(20);
    await ouvrirSession(A);
    await mettreEnFile(10, 11);
    const backend = simulerBackend(routesArrets(async (config) => {
      await ouvrirSession(B);
      return accepte(config);
    }));

    await replayQueue();

    expect(envois(backend)).toEqual([{ cle: "PATCH /arrets/10/statut", autorisation: `Bearer ${jetonDe(A)}` }]);
    expect(arretsStockes()).toEqual([20, 11]);
  });

  it("s'arrête à la déconnexion pendant le rejeu", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10, 11);
    const backend = simulerBackend(routesArrets((config) => {
      definirCompteActif(null);
      return accepte(config);
    }));

    const bilan = await replayQueue();

    expect(envois(backend)).toHaveLength(1);
    expect(bilan.stoppedEarly).toBe(true);
    expect(arretsStockes()).toEqual([11]);
  });

  it("ne retente pas sous un autre compte après un 401", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    const backend = simulerBackend(routesArrets(async () => {
      await setTokens(jetonDe(B), "renouvellement-b");
      return echec(401);
    }));

    await replayQueue();

    expect(envois(backend)).toEqual([{ cle: "PATCH /arrets/10/statut", autorisation: `Bearer ${jetonDe(A)}` }]);
    expect(arretsStockes()).toEqual([10]);
    // La session de B n'est pas détruite par la requête de A.
    expect(await getToken()).toBe(jetonDe(B));
  });

  it("retient une action créée pour une autre ville", async () => {
    await ouvrirSession(A, 5);
    await mettreEnFile(10);
    await ouvrirSession(A, 6);
    const backend = simulerBackend(routesArrets(accepte));

    await replayQueue();

    expect(backend.appels).toEqual([]);
    expect(arretsStockes()).toEqual([10]);
  });

  it("écarte sans les envoyer les actions enregistrées sans auteur", async () => {
    const ancienne = { id: "x", createdAt: "2026-11-01T00:00:00Z", type: "validerArret", args: { arretId: 10, statut: "COLLECTE_CONFIRMEE" } };
    localStorage.setItem(CLE, JSON.stringify([ancienne]));
    await ouvrirSession(A);
    const backend = simulerBackend(routesArrets(accepte));

    expect(fileDuCompteActif()).toEqual([]);
    await replayQueue();
    expect(isolerActionsSansAuteur()).toBe(1);

    expect(backend.appels).toEqual([]);
    expect(stockees()).toEqual([]);
    expect(JSON.parse(localStorage.getItem("bidiws_offline_queue_sans_auteur") ?? "[]")).toEqual([ancienne]);
    expect(isolerActionsSansAuteur()).toBe(0);
  });
});

describe("rejeu pour un même compte", () => {
  it("préserve l'ordre d'ajout, même entrecoupé d'actions d'un autre compte", async () => {
    await ouvrirSession(A);
    await mettreEnFile(12);
    await ouvrirSession(B);
    await mettreEnFile(20);
    await ouvrirSession(A);
    await mettreEnFile(10, 11);
    const backend = simulerBackend(routesArrets(accepte));

    const bilan = await replayQueue();

    expect(envois(backend).map((a) => a.cle)).toEqual(
      [12, 10, 11].map((id) => `PATCH /arrets/${id}/statut`)
    );
    expect(envois(backend).every((a) => a.autorisation === `Bearer ${jetonDe(A)}`)).toBe(true);
    expect(bilan).toMatchObject({ succeeded: 3, failed: 0, stoppedEarly: false });
    expect(arretsStockes()).toEqual([20]);
  });

  it("erreur réseau : s'arrête, garde tout dans l'ordre et reprend ensuite", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10, 11, 12);
    simulerBackend({ ...routesArrets(accepte), "PATCH /arrets/11/statut": coupure });

    expect(await replayQueue()).toMatchObject({ succeeded: 1, failed: 0, stoppedEarly: true });
    expect(arretsEnAttente()).toEqual([11, 12]);

    const retabli = simulerBackend(routesArrets(accepte));
    expect(await replayQueue()).toMatchObject({ succeeded: 2, stoppedEarly: false });
    expect(envois(retabli).map((a) => a.cle)).toEqual(["PATCH /arrets/11/statut", "PATCH /arrets/12/statut"]);
    expect(arretsEnAttente()).toEqual([]);
  });

  it("erreur métier : retire l'action refusée et continue", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10, 11);
    simulerBackend({ ...routesArrets(accepte), "PATCH /arrets/10/statut": () => echec(409) });

    expect(await replayQueue()).toMatchObject({ succeeded: 1, failed: 1, stoppedEarly: false });
    expect(arretsEnAttente()).toEqual([]);
  });

  it("ne compte pas comme réussie une réponse 200 qui ignore la demande", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    simulerBackend(routesArrets(() => ok({ statut: "EN_ATTENTE" })));

    expect(await replayQueue()).toMatchObject({ succeeded: 0, failed: 1 });
  });

  it("session expirée : l'action reste en attente pour la prochaine connexion", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    simulerBackend({ ...routesArrets(() => echec(401)), "POST /auth/refresh": () => echec(401) });

    expect(await replayQueue()).toMatchObject({ succeeded: 0, failed: 0, stoppedEarly: true });
    expect(await getRefreshToken()).toBeNull();
    expect(arretsStockes()).toEqual([10]);

    await ouvrirSession(A);
    const backend = simulerBackend(routesArrets(accepte));
    expect(await replayQueue()).toMatchObject({ succeeded: 1 });
    expect(envois(backend)).toHaveLength(1);
  });

  it("renouvellement de session indisponible : l'action n'est pas abandonnée", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    simulerBackend({ ...routesArrets(() => echec(401)), "POST /auth/refresh": () => echec(503) });

    expect(await replayQueue()).toMatchObject({ failed: 0, stoppedEarly: true });
    expect(arretsStockes()).toEqual([10]);
  });

  it("deux rejeux simultanés n'envoient une action qu'une fois", async () => {
    await ouvrirSession(A);
    await mettreEnFile(10);
    const backend = simulerBackend(routesArrets(accepte));

    await Promise.all([replayQueue(), replayQueue()]);

    expect(backend.nombre("PATCH /arrets/10/statut")).toBe(1);
  });
});
