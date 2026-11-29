// La file hors-ligne avec les vrais fournisseurs : connexion, déconnexion,
// expiration de session et retour du réseau.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { AuthProvider } from "./AuthContext";
import { OfflineQueueProvider } from "./OfflineQueueContext";
import { ToastProvider } from "./ToastContext";
import { useAuth } from "../hooks/useAuth";
import { useOfflineQueue } from "../hooks/useOfflineQueue";
import apiClient from "../api/axios";
import { removeTokens, setTokens } from "../api/tokenStorage";
import { OfflineQueuedError, validerArretOffline } from "../utils/offlineQueue";
import { lireSujetJeton } from "../utils/jeton";
import { ToastsAffiches } from "../test/ToastsAffiches";
import { jetonDe } from "../test/session";
import { echec, ok, simulerBackend, type Reponse } from "../test/backend";

const A = 1;
const B = 2;
const compte = (id: number) => ({
  id, nom: "Test", prenom: `Compte ${id}`, email: `compte${id}@exemple.test`, role: "CHAUFFEUR", actif: true, villeId: null,
});

type Route = (config: InternalAxiosRequestConfig) => Reponse | Promise<Reponse>;
const coupure: Route = (config) => {
  throw new AxiosError("Network Error", "ERR_NETWORK", config);
};
const accepte: Route = (config) => ok({ statut: config.params.statut });

/** `validation` décide du sort des PATCH ; le reste du backend répond. */
const serveur = (validation: { reponse: Route }) => {
  const arrets = Object.fromEntries(
    [10, 11, 20].map((id) => [`PATCH /arrets/${id}/statut`, ((c) => validation.reponse(c)) as Route])
  );
  return simulerBackend({
    ...arrets,
    "POST /auth/login": (config) => {
      const { email } = JSON.parse(config.data as string) as { email: string };
      const id = Number(email.match(/\d+/)?.[0]);
      return ok({ accessToken: jetonDe(id), refreshToken: `renouvellement-${id}` });
    },
    "POST /auth/refresh": () => echec(401),
    "GET /utilisateurs/moi": (config) => {
      const id = lireSujetJeton(String(config.headers.Authorization).replace("Bearer ", ""));
      return id ? ok(compte(id)) : echec(401);
    },
    "GET /protege": () => echec(401),
  });
};

function Poste() {
  const { utilisateur, login, logout } = useAuth();
  const { pendingCount } = useOfflineQueue();
  const connecter = (id: number) => void login({ email: `compte${id}@exemple.test`, motDePasse: "factice" });
  return (
    <>
      <p data-testid="compte">{utilisateur?.prenom ?? "personne"}</p>
      <p data-testid="attente">{pendingCount}</p>
      <button onClick={() => connecter(A)}>Connecter A</button>
      <button onClick={() => connecter(B)}>Connecter B</button>
      <button onClick={() => void logout()}>Se déconnecter</button>
    </>
  );
}

const ouvrirApplication = () =>
  render(
    <ToastProvider>
      <OfflineQueueProvider>
        <HashRouter>
          <QueryClientProvider client={new QueryClient()}>
            <AuthProvider>
              <Poste />
            </AuthProvider>
          </QueryClientProvider>
        </HashRouter>
      </OfflineQueueProvider>
      <ToastsAffiches />
    </ToastProvider>
  );

const texte = (id: string) => screen.getByTestId(id).textContent;
const attendreCompte = (nom: string) => waitFor(() => expect(texte("compte")).toBe(nom), { timeout: 3000 });
const cliquer = (nom: string) => userEvent.click(screen.getByRole("button", { name: nom }));
const toasts = () => screen.getByRole("list", { name: "toasts" }).textContent ?? "";
const reseau = (etat: "online" | "offline") => act(() => { window.dispatchEvent(new Event(etat)); });
const validations = (backend: ReturnType<typeof serveur>) =>
  backend.appels.filter((a) => a.cle.startsWith("PATCH "));

const validerHorsLigne = async (id: number) => {
  await act(async () => {
    await expect(validerArretOffline(id, "COLLECTE_CONFIRMEE")).rejects.toBeInstanceOf(OfflineQueuedError);
  });
};

/** A connecté, réseau coupé, avec les validations demandées en attente. */
const compteAHorsLigne = async (...ids: number[]) => {
  const validation = { reponse: coupure as Route };
  const backend = serveur(validation);
  await setTokens(jetonDe(A), "renouvellement-1");
  ouvrirApplication();
  await attendreCompte("Compte 1");
  await reseau("offline");
  for (const id of ids) await validerHorsLigne(id);
  backend.appels.length = 0;
  return { backend, validation };
};

beforeEach(async () => {
  await removeTokens();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("déconnexion et reconnexion", () => {
  it("garde les actions de A, les masque à B et ne les envoie qu'au retour de A", async () => {
    const { backend, validation } = await compteAHorsLigne(10, 11);
    expect(texte("attente")).toBe("2");

    await cliquer("Se déconnecter");
    await attendreCompte("personne");
    expect(texte("attente")).toBe("0");

    validation.reponse = accepte;
    await reseau("online");
    await cliquer("Connecter B");
    await attendreCompte("Compte 2");
    expect(texte("attente")).toBe("0");
    expect(validations(backend)).toEqual([]);
    expect(toasts()).not.toContain("renvoyée");

    await cliquer("Se déconnecter");
    await attendreCompte("personne");
    await cliquer("Connecter A");

    await waitFor(() => expect(toasts()).toContain("success : 2 actions en attente ont été renvoyées."));
    expect(validations(backend)).toEqual(
      [10, 11].map((id) => ({ cle: `PATCH /arrets/${id}/statut`, autorisation: `Bearer ${jetonDe(A)}` }))
    );
    expect(texte("attente")).toBe("0");
  });

  it("session expirée : les actions survivent et partent à la reconnexion", async () => {
    const { backend, validation } = await compteAHorsLigne(10);

    await act(async () => { await apiClient.get("/protege").catch(() => undefined); });
    await attendreCompte("personne");
    expect(texte("attente")).toBe("0");

    validation.reponse = accepte;
    await reseau("online");
    expect(validations(backend)).toEqual([]);

    await cliquer("Connecter A");
    await waitFor(() => expect(toasts()).toContain("success : 1 action en attente a été renvoyée."));
    expect(validations(backend)).toHaveLength(1);
  });
});

describe("reprise du réseau", () => {
  it("rejoue les actions du compte connecté, et elles seules", async () => {
    const { backend, validation } = await compteAHorsLigne(10);
    // Une action de B attend depuis une session précédente sur cet appareil.
    const file = JSON.parse(localStorage.getItem("bidiws_offline_queue") ?? "[]") as object[];
    localStorage.setItem("bidiws_offline_queue", JSON.stringify([
      { id: "b", createdAt: "2026-11-29T08:00:00Z", type: "validerArret", args: { arretId: 20, statut: "COLLECTE_CONFIRMEE" }, proprietaire: { utilisateurId: B } },
      ...file,
    ]));

    validation.reponse = accepte;
    await reseau("online");

    await waitFor(() => expect(toasts()).toContain("success : 1 action en attente a été renvoyée."));
    expect(validations(backend)).toEqual([{ cle: "PATCH /arrets/10/statut", autorisation: `Bearer ${jetonDe(A)}` }]);
    expect(localStorage.getItem("bidiws_offline_queue")).toContain('"arretId":20');
  });

  it("réseau toujours coupé : rien n'est annoncé, l'action attend la fois suivante", async () => {
    const { backend, validation } = await compteAHorsLigne(10);

    await reseau("online");
    await waitFor(() => expect(validations(backend)).toHaveLength(1));
    expect(texte("attente")).toBe("1");
    expect(toasts()).toBe("");

    validation.reponse = accepte;
    await reseau("offline");
    await reseau("online");
    await waitFor(() => expect(texte("attente")).toBe("0"));
    expect(toasts()).toContain("success");
  });

  it.each([
    ["une erreur métier", (() => echec(409)) as Route],
    ["une réponse 200 sans effet", (() => ok({ statut: "EN_ATTENTE" })) as Route],
  ])("%s est annoncée comme un échec, jamais comme un succès", async (_cas, reponse) => {
    const { validation } = await compteAHorsLigne(10);

    validation.reponse = reponse;
    await reseau("online");

    await waitFor(() => expect(toasts()).toContain("error : 1 action en attente a échoué et a été abandonnée."));
    expect(toasts()).not.toContain("success");
    expect(texte("attente")).toBe("0");
  });
});

describe("anciennes actions sans auteur", () => {
  it("prévient une fois et n'envoie rien", async () => {
    localStorage.setItem("bidiws_offline_queue", JSON.stringify([
      { id: "x", createdAt: "2026-11-01T00:00:00Z", type: "validerArret", args: { arretId: 10, statut: "COLLECTE_CONFIRMEE" } },
    ]));
    const backend = serveur({ reponse: accepte });
    await setTokens(jetonDe(A), "renouvellement-1");

    ouvrirApplication();
    await attendreCompte("Compte 1");

    expect(toasts()).toContain("1 ancienne action en attente n'a pas été envoyée");
    expect(texte("attente")).toBe("0");
    expect(validations(backend)).toEqual([]);
  });
});
