import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminCamionsPage from "./AdminCamionsPage";
import { ToastProvider } from "../../../context/ToastContext";
import { ConfirmProvider } from "../../../context/ConfirmContext";
import { useToast } from "../../../hooks/useToast";
import { echec, ok, simulerBackend } from "../../../test/backend";

const CAMION = { id: 7, immatriculation: "AB-123-CD", gpsActif: true, capteurBenne: false, actif: true, villeId: 1 };
const DESACTIVER = "PATCH /camions/7/desactiver";

function Messages() {
  const { toasts } = useToast();
  return <ul>{toasts.map((t) => <li key={t.id}>{t.variant} : {t.message}</li>)}</ul>;
}

const ouvrir = () =>
  render(
    <HashRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <ToastProvider>
          <ConfirmProvider>
            <AdminCamionsPage />
          </ConfirmProvider>
          <Messages />
        </ToastProvider>
      </QueryClientProvider>
    </HashRouter>
  );

const backendNominal = (desactivation = () => ok()) =>
  simulerBackend({
    "GET /camions": () => ok([CAMION]),
    "GET /villes": () => ok([]),
    [DESACTIVER]: desactivation,
  });

const demanderDesactivation = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Désactiver" }));
  return screen.getByRole("dialog", { name: "Désactiver le camion AB-123-CD ?" });
};

describe("désactivation d'un camion", () => {
  it("n'envoie rien avant confirmation et met le focus sur « Annuler »", async () => {
    const backend = backendNominal();
    ouvrir();

    await demanderDesactivation();

    expect(backend.nombre(DESACTIVER)).toBe(0);
    expect(document.activeElement?.textContent).toBe("Annuler");
  });

  it.each([
    ["le bouton « Annuler »", () => userEvent.click(screen.getByRole("button", { name: "Annuler" }))],
    ["la touche Échap", () => userEvent.keyboard("{Escape}")],
    // Entrée sur la fenêtre à peine ouverte doit choisir l'option sans risque.
    ["la touche Entrée immédiate", () => userEvent.keyboard("{Enter}")],
  ])("est abandonnée avec %s, et le focus revient au déclencheur", async (_nom, abandonner) => {
    const backend = backendNominal();
    ouvrir();
    await demanderDesactivation();

    await abandonner();

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(backend.nombre(DESACTIVER)).toBe(0);
    expect(document.activeElement?.textContent).toBe("Désactiver");
  });

  it("garde le focus clavier dans la fenêtre", async () => {
    backendNominal();
    ouvrir();
    const dialogue = await demanderDesactivation();

    for (let i = 0; i < 5; i++) {
      await userEvent.tab();
      expect(dialogue.contains(document.activeElement)).toBe(true);
    }
    await userEvent.tab({ shift: true });
    expect(dialogue.contains(document.activeElement)).toBe(true);
  });

  it("envoie une seule requête après confirmation et annonce le succès", async () => {
    const backend = backendNominal();
    ouvrir();
    const dialogue = await demanderDesactivation();

    await userEvent.click([...dialogue.querySelectorAll("button")].find((b) => b.textContent === "Désactiver")!);

    await screen.findByText("success : Camion désactivé.");
    expect(backend.nombre(DESACTIVER)).toBe(1);
  });

  it("affiche le motif du refus, sans annoncer de succès", async () => {
    backendNominal(() => echec(409, "Un chauffeur est affecté à ce camion"));
    ouvrir();
    const dialogue = await demanderDesactivation();

    await userEvent.click([...dialogue.querySelectorAll("button")].find((b) => b.textContent === "Désactiver")!);

    await screen.findByText("error : Un chauffeur est affecté à ce camion");
    expect(screen.queryByText(/^success/)).toBeNull();
  });
});

describe("chargement des camions", () => {
  it("distingue une panne d'une liste vide, et permet de réessayer", async () => {
    let enPanne = true;
    simulerBackend({ "GET /camions": () => (enPanne ? echec(500) : ok([])) });
    ouvrir();

    await screen.findByText("Impossible de charger les camions.");
    expect(screen.queryByText("Aucun camion enregistré.")).toBeNull();

    enPanne = false;
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    await screen.findByText("Aucun camion enregistré.");
  });
});
