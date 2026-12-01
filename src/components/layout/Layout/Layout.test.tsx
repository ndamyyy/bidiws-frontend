// Navigation au clavier, en bureau et en mobile. jsdom n'applique ni le
// CSS ni `inert` : le masquage réel du menu fermé et l'inertie du contenu
// se vérifient dans un navigateur ; ici on vérifie l'attribut et le focus.

import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HashRouter, Route, Routes } from "react-router-dom";
import Layout from "./Layout";
import { AuthContext, type AuthContextType } from "../../../context/AuthContextValue";
import { NotificationContext, type NotificationContextType } from "../../../context/NotificationContextValue";
import { OfflineQueueContext } from "../../../context/OfflineQueueContextValue";
import { ThemeContext } from "../../../context/ThemeContextValue";
import type { Role } from "../../../types";

const LARGEUR_INITIALE = window.innerWidth;
const redimensionner = (largeur: number) => {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: largeur });
  window.dispatchEvent(new Event("resize"));
};
afterEach(() => redimensionner(LARGEUR_INITIALE));

function ouvrir(largeur: number, role: Role = "CHAUFFEUR") {
  redimensionner(largeur);
  const utilisateur = { id: 3, nom: "Test", prenom: "Compte", email: "compte@exemple.test", role, actif: true };
  const logout = vi.fn(async () => undefined);
  const auth = { utilisateur, logout, isAuthenticated: true } as unknown as AuthContextType;
  const notifications = { nonLuesCount: 2, wsConnected: false } as NotificationContextType;
  window.location.hash = "#/chauffeur/tournee";

  render(
    <HashRouter>
      <ThemeContext.Provider value={{ theme: "dark", themeResolu: "dark", setTheme: () => undefined }}>
        <AuthContext.Provider value={auth}>
          <NotificationContext.Provider value={notifications}>
            <OfflineQueueContext.Provider value={{ isOnline: true, pendingCount: 0, isReplaying: false }}>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="/chauffeur/tournee" element={<><h1>Écran tournée</h1><button>Action de la page</button></>} />
                  <Route path="/chauffeur/gps" element={<h1>Écran trajet</h1>} />
                </Route>
                <Route path="*" element={<h1>Connexion</h1>} />
              </Routes>
            </OfflineQueueContext.Provider>
          </NotificationContext.Provider>
        </AuthContext.Provider>
      </ThemeContext.Provider>
    </HashRouter>
  );
  return { logout };
}

/** Ce qu'un lecteur d'écran annonce : l'étiquette, sinon le texte non masqué. */
const nomDuFocus = (): string => {
  const actif = document.activeElement as HTMLElement;
  const copie = actif.cloneNode(true) as HTMLElement;
  copie.querySelectorAll("[aria-hidden='true']").forEach((masque) => masque.remove());
  return (actif.getAttribute("aria-label") ?? copie.textContent ?? "").replace(/\s+/g, " ").trim();
};

/** Les noms rencontrés en appuyant `n` fois sur Tab. */
const parcourir = async (n: number, shift = false): Promise<string[]> => {
  const noms: string[] = [];
  for (let i = 0; i < n; i++) {
    await userEvent.tab({ shift });
    noms.push(nomDuFocus());
  }
  return noms;
};

const lien = () => screen.getByRole("link", { name: "Aller au contenu principal" });
const zonePrincipale = () => document.getElementById("contenu-principal") as HTMLElement;
const enveloppe = () => zonePrincipale().parentElement as HTMLElement;
const boutonMenu = () => document.querySelector(".topbar__menu-btn") as HTMLButtonElement;
const menu = () => screen.queryByRole("dialog", { name: "Menu principal" });

const ouvrirLeMenu = async () => {
  boutonMenu().focus();
  await userEvent.keyboard("{Enter}");
};

const attendreMenuFerme = () => {
  expect(menu()).toBeNull();
  expect(boutonMenu().getAttribute("aria-expanded")).toBe("false");
  expect(enveloppe().hasAttribute("inert")).toBe(false);
  expect(lien().hasAttribute("inert")).toBe(false);
  expect(document.activeElement).toBe(boutonMenu());
};

describe("lien d'évitement", () => {
  it("est le premier arrêt du clavier et vise la zone principale", async () => {
    ouvrir(1280);

    await userEvent.tab();

    expect(document.activeElement).toBe(lien());
    expect(lien().getAttribute("href")).toBe("#contenu-principal");
    expect(zonePrincipale().tagName).toBe("MAIN");
    expect(zonePrincipale().getAttribute("tabindex")).toBe("-1");
  });

  it("amène au contenu sans changer d'adresse, puis Tab continue dans la page", async () => {
    ouvrir(1280);
    await userEvent.tab();

    await userEvent.keyboard("{Enter}");

    expect(document.activeElement).toBe(zonePrincipale());
    // Avec HashRouter, un « #contenu-principal » renverrait à la connexion.
    expect(window.location.hash).toBe("#/chauffeur/tournee");
    expect(screen.queryByRole("heading", { name: "Connexion" })).toBeNull();
    await userEvent.tab();
    expect(nomDuFocus()).toBe("Action de la page");
  });
});

describe("bureau", () => {
  it("ordre de tabulation : lien d'évitement, menu, barre, contenu", async () => {
    ouvrir(1280);

    const noms = await parcourir(8);

    expect(noms[0]).toBe("Aller au contenu principal");
    expect(noms[1]).toMatch(/^Compte Test ?Chauffeur$/);
    expect(noms.slice(2)).toEqual([
      "Ma tournée", "Trajet", "Déconnexion", "Fermer le menu",
      "Basculer le thème (actuellement Sombre)", "Action de la page",
    ]);
  });

  it("le menu ouvert ne retient pas le focus et ne rend rien inerte", () => {
    ouvrir(1280);

    expect(boutonMenu().getAttribute("aria-expanded")).toBe("true");
    expect(menu()).toBeNull();
    expect(enveloppe().hasAttribute("inert")).toBe(false);
    expect(screen.queryAllByRole("button", { name: "Fermer le menu" })).toHaveLength(1);
    expect(document.activeElement).toBe(document.body);
  });

  it("Échap ne replie pas le menu ; son bouton le fait, sans déplacer le focus", async () => {
    ouvrir(1280);

    await userEvent.keyboard("{Escape}");
    expect(boutonMenu().getAttribute("aria-expanded")).toBe("true");

    await userEvent.click(boutonMenu());
    expect(boutonMenu().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(boutonMenu());
  });
});

describe("menu mobile", () => {
  it("fermé au départ, sans prendre le focus", () => {
    ouvrir(375);

    expect(boutonMenu().getAttribute("aria-expanded")).toBe("false");
    expect(boutonMenu().getAttribute("aria-controls")).toBe("menu-principal");
    expect(menu()).toBeNull();
    expect(enveloppe().hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("à l'ouverture : le focus entre, le reste de la page devient inerte", async () => {
    ouvrir(375);

    await ouvrirLeMenu();

    const fenetre = menu() as HTMLElement;
    expect(fenetre.getAttribute("aria-modal")).toBe("true");
    expect(fenetre.id).toBe("menu-principal");
    expect(document.activeElement).toBe(within(fenetre).getByRole("button", { name: "Fermer le menu" }));
    expect(enveloppe().hasAttribute("inert")).toBe(true);
    expect(enveloppe().contains(boutonMenu())).toBe(true);
    expect(lien().hasAttribute("inert")).toBe(true);
  });

  it("Tab et Maj+Tab bouclent dans le menu, dans l'ordre", async () => {
    ouvrir(375);
    await ouvrirLeMenu();

    const aller = await parcourir(5);
    expect(aller[0]).toMatch(/^Compte Test ?Chauffeur$/);
    expect(aller.slice(1)).toEqual(["Ma tournée", "Trajet", "Déconnexion", "Fermer le menu"]);

    expect((await parcourir(2, true))).toEqual(["Déconnexion", "Trajet"]);
    for (let i = 0; i < 12; i++) {
      await userEvent.tab({ shift: i % 5 === 0 });
      expect(menu()?.contains(document.activeElement)).toBe(true);
    }
  });

  it("ramène dans le menu un focus qui en serait sorti", async () => {
    ouvrir(375);
    await ouvrirLeMenu();
    (document.activeElement as HTMLElement).blur();

    await userEvent.tab();

    expect(menu()?.contains(document.activeElement)).toBe(true);
  });

  it("Échap ferme et rend le focus au bouton menu", async () => {
    ouvrir(375);
    await ouvrirLeMenu();
    await userEvent.tab();

    await userEvent.keyboard("{Escape}");

    attendreMenuFerme();
  });

  it("le bouton « Fermer le menu » rend le focus au bouton menu", async () => {
    ouvrir(375);
    await ouvrirLeMenu();

    await userEvent.keyboard("{Enter}");

    attendreMenuFerme();
  });

  it("un clic sur le fond ferme toujours et rend le focus", async () => {
    ouvrir(375);
    await ouvrirLeMenu();

    await userEvent.click(document.querySelector(".sidebar__backdrop") as HTMLElement);

    attendreMenuFerme();
    expect(document.querySelector(".sidebar__backdrop")).toBeNull();
  });

  it("choisir une page navigue, ferme et rend le focus", async () => {
    ouvrir(375);
    await ouvrirLeMenu();

    await userEvent.click(within(menu() as HTMLElement).getByRole("button", { name: "Trajet" }));

    expect(await screen.findByRole("heading", { name: "Écran trajet" })).toBeTruthy();
    attendreMenuFerme();
  });

  it("se rouvre et se referme plusieurs fois", async () => {
    ouvrir(375);
    for (let i = 0; i < 3; i++) {
      await ouvrirLeMenu();
      expect(menu()).not.toBeNull();
      await userEvent.keyboard("{Escape}");
      attendreMenuFerme();
    }
  });

  it("élargir la fenêtre libère la page sans déplacer le focus", async () => {
    ouvrir(375);
    await ouvrirLeMenu();
    await userEvent.tab();
    const avant = document.activeElement;

    act(() => redimensionner(1280));

    await waitFor(() => expect(menu()).toBeNull());
    expect(enveloppe().hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(avant);
    await userEvent.keyboard("{Escape}");
    expect(boutonMenu().getAttribute("aria-expanded")).toBe("true");
  });
});

describe("noms accessibles", () => {
  it.each([["bureau", 1280], ["mobile", 375]] as const)("aucun bouton sans nom (%s)", async (_nom, largeur) => {
    ouvrir(largeur, "GARDIEN");
    expect(screen.queryAllByRole("button", { name: /^\s*$/ })).toEqual([]);
    expect(screen.getByRole("button", { name: "Voir les notifications (2 non lues)" })).toBeTruthy();

    if (largeur === 375) {
      await ouvrirLeMenu();
      expect(screen.queryAllByRole("button", { name: /^\s*$/ })).toEqual([]);
    }
  });
});
