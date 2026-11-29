import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { AuthProvider } from "./AuthContext";
import { useAuth } from "../hooks/useAuth";
import ProtectedRoute from "../components/ProtectedRoute/ProtectedRoute";
import LoginPage from "../pages/LoginPage/LoginPage";
import apiClient from "../api/axios";
import { getRefreshToken, getToken, setTokens } from "../api/tokenStorage";
import { echec, ok, simulerBackend } from "../test/backend";

const MESSAGE = "Votre session a expiré. Reconnectez-vous pour continuer.";
const ADMIN = { id: 1, nom: "Test", prenom: "Admin", email: "admin@exemple.test", role: "ADMIN", actif: true };

function PagePrivee() {
  const { logout } = useAuth();
  const [resultat, setResultat] = useState("");
  const appeler = (n: number) =>
    void Promise.all(Array.from({ length: n }, () => apiClient.get("/protege")))
      .then(() => setResultat("succès"))
      .catch(() => setResultat("échec"));
  return (
    <>
      <h1>Page privée</h1>
      <p>{resultat}</p>
      <button onClick={() => appeler(1)}>Appeler</button>
      <button onClick={() => appeler(3)}>Appeler trois fois</button>
      <button onClick={() => void logout()}>Se déconnecter</button>
    </>
  );
}

function Application() {
  const { isInitializing } = useAuth();
  if (isInitializing) return <p>Initialisation</p>;
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<h1>Inscription</h1>} />
      <Route path="/prive" element={<ProtectedRoute roles={["ADMIN"]}><PagePrivee /></ProtectedRoute>} />
    </Routes>
  );
}

const ouvrir = (hash: string) => {
  window.location.hash = hash;
  const cache = new QueryClient();
  render(
    <HashRouter>
      <QueryClientProvider client={cache}>
        <AuthProvider>
          <Application />
        </AuthProvider>
      </QueryClientProvider>
    </HashRouter>
  );
  return cache;
};

const attendrePagePrivee = () => screen.findByRole("heading", { name: "Page privée" }, { timeout: 3000 });
const cliquer = (nom: string) => userEvent.click(screen.getByRole("button", { name: nom }));

describe("session expirée", () => {
  it("mène à #/login avec un message, sans quitter l'application, et vide la session", async () => {
    await setTokens("acces", "renouvellement");
    simulerBackend({
      "GET /utilisateurs/moi": () => ok(ADMIN),
      "GET /protege": () => echec(401),
      "POST /auth/refresh": () => echec(401),
    });
    const cache = ouvrir("#/prive");
    await attendrePagePrivee();
    cache.setQueryData(["donnees-du-compte"], "secret");

    await cliquer("Appeler");

    expect(await screen.findByRole("status")).toHaveProperty("textContent", MESSAGE);
    expect(window.location.hash).toBe("#/login");
    // "/login" hors du hash sortirait de l'application sous HashRouter.
    expect(window.location.pathname).toBe("/");
    expect(await getToken()).toBeNull();
    expect(await getRefreshToken()).toBeNull();
    expect(localStorage.getItem("bidiws_user")).toBeNull();
    expect(cache.getQueryData(["donnees-du-compte"])).toBeUndefined();
  });

  it("est annoncée aussi quand elle est constatée au démarrage", async () => {
    await setTokens("acces", "renouvellement");
    simulerBackend({
      "GET /utilisateurs/moi": () => echec(401),
      "POST /auth/refresh": () => echec(401),
    });
    ouvrir("#/prive");

    expect(await screen.findByText(MESSAGE, undefined, { timeout: 3000 })).toBeTruthy();
    expect(window.location.hash).toBe("#/login");
  });

  it("ne chasse pas un visiteur d'une page publique", async () => {
    await setTokens("acces", "renouvellement");
    simulerBackend({
      "GET /utilisateurs/moi": () => echec(401),
      "POST /auth/refresh": () => echec(401),
    });
    ouvrir("#/register");

    await screen.findByRole("heading", { name: "Inscription" }, { timeout: 3000 });
    await waitFor(async () => expect(await getToken()).toBeNull());
    expect(window.location.hash).toBe("#/register");
  });

  it("n'est pas annoncée pour un 401 arrivé après une déconnexion volontaire", async () => {
    await setTokens("acces", "renouvellement");
    simulerBackend({
      "GET /utilisateurs/moi": () => ok(ADMIN),
      "GET /protege": () => echec(401),
    });
    ouvrir("#/prive");
    await attendrePagePrivee();

    await cliquer("Se déconnecter");
    await screen.findByRole("heading", { name: "Connexion" });
    await apiClient.get("/protege").catch(() => undefined);

    expect(screen.queryByText(MESSAGE)).toBeNull();
    expect(window.location.hash).toBe("#/login");
  });

  it("ne déconnecte pas quand le renouvellement réussit, et rejoue la requête", async () => {
    await setTokens("ancien", "renouvellement");
    let essais = 0;
    const backend = simulerBackend({
      "GET /utilisateurs/moi": () => ok(ADMIN),
      "GET /protege": () => (essais++ === 0 ? echec(401) : ok()),
      "POST /auth/refresh": () => ok({ accessToken: "nouveau", refreshToken: "suivant" }),
    });
    ouvrir("#/prive");
    await attendrePagePrivee();

    await cliquer("Appeler");

    await screen.findByText("succès");
    expect(backend.appels[backend.appels.length - 1]).toEqual({ cle: "GET /protege", autorisation: "Bearer nouveau" });
    expect(window.location.hash).toBe("#/prive");
  });

  it("n'utilise qu'une fois le refresh token quand plusieurs requêtes expirent ensemble", async () => {
    await setTokens("ancien", "renouvellement");
    const backend = simulerBackend({
      "GET /utilisateurs/moi": () => ok(ADMIN),
      "GET /protege": (config) => (config.headers.Authorization === "Bearer nouveau" ? ok() : echec(401)),
      "POST /auth/refresh": () => ok({ accessToken: "nouveau", refreshToken: "suivant" }),
    });
    ouvrir("#/prive");
    await attendrePagePrivee();

    await cliquer("Appeler trois fois");

    await screen.findByText("succès");
    // Le présenter deux fois ferait révoquer la session par le backend.
    expect(backend.nombre("POST /auth/refresh")).toBe(1);
  });

  it("conserve la session si le renouvellement échoue pour une raison passagère", async () => {
    await setTokens("acces", "renouvellement");
    simulerBackend({
      "GET /utilisateurs/moi": () => ok(ADMIN),
      "GET /protege": () => echec(401),
      "POST /auth/refresh": () => echec(503),
    });
    ouvrir("#/prive");
    await attendrePagePrivee();

    await cliquer("Appeler");

    await screen.findByText("échec");
    expect(window.location.hash).toBe("#/prive");
    expect(await getRefreshToken()).toBe("renouvellement");
  });

  it("n'est pas confondue avec un mauvais mot de passe", async () => {
    simulerBackend({ "POST /auth/login": () => echec(401, "Identifiants incorrects") });
    ouvrir("#/login");
    await screen.findByRole("heading", { name: "Connexion" }, { timeout: 3000 });

    await userEvent.type(screen.getByLabelText("Email"), "admin@exemple.test");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "saisie-erronee");
    await cliquer("Accéder à mon espace");

    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Identifiants incorrects");
    expect(screen.queryByText(MESSAGE)).toBeNull();
  });
});
