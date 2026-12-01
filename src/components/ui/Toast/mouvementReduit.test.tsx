// Mouvement réduit : aucun composant Framer Motion ne doit animer. Chaque
// vérification a son témoin avec animations, sans quoi elle ne prouverait
// rien.

import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { Toast, ToastContainer } from "./Toast";
import { changerMouvement, simulerMouvement } from "../../../test/media";

beforeEach(() => simulerMouvement(false));

/** Style de l'enveloppe animée au montage. */
const styleAnime = (texte: string): string =>
  screen.getByText(texte).closest(".ui-toast")?.getAttribute("style") ?? "";

const estInvisible = (style: string) => /opacity: 0(;|$)/.test(style);
const estDeplace = (style: string) => /transform: (?!none)/.test(style);

const laisserPasserUnTour = () => act(async () => { await Promise.resolve(); });

function Messages() {
  const [ouvert, setOuvert] = useState(true);
  return (
    <ToastContainer>
      {ouvert && <Toast id="t" message="Enregistré" duration={0} onDismiss={() => setOuvert(false)} />}
    </ToastContainer>
  );
}

describe("apparition d'un message", () => {
  it("sans la préférence (témoin) : part invisible", () => {
    render(<Messages />);

    expect(estInvisible(styleAnime("Enregistré"))).toBe(true);
  });

  it("avec la préférence : affiché d'emblée, sans fondu ni déplacement", () => {
    simulerMouvement(true);

    render(<Messages />);

    const style = styleAnime("Enregistré");
    expect(estInvisible(style)).toBe(false);
    expect(estDeplace(style)).toBe(false);
  });
});

describe("fermeture d'un message", () => {
  it.each([
    ["sans la préférence (témoin) : il s'attarde", false, true],
    ["avec la préférence : il disparaît aussitôt", true, false],
  ])("%s", async (_nom, reduit, encorePresent) => {
    simulerMouvement(reduit);
    render(<Messages />);

    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    await laisserPasserUnTour();

    expect(screen.queryByText("Enregistré") !== null).toBe(encorePresent);
  });
});

describe("changement du réglage en cours de session", () => {
  it("s'applique au message déjà affiché, sans le remonter", async () => {
    render(<Messages />);
    const message = screen.getByRole("status");

    act(() => changerMouvement(true));

    expect(screen.getByRole("status")).toBe(message);
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    await laisserPasserUnTour();
    expect(screen.queryByText("Enregistré")).toBeNull();
  });
});

describe("garde-fou", () => {
  const sources = import.meta.glob<string>(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}"], {
    query: "?raw", import: "default", eager: true,
  });
  const quiAniment = Object.entries(sources).filter(([, code]) =>
    /import\s*\{[^}]*\b(motion|m|animate|useAnimate|useAnimation|useSpring)\b[^}]*\}\s*from\s*["']framer-motion["']/.test(code)
  );

  it("tout fichier qui anime avec Framer Motion lit la préférence", () => {
    // Témoin : la recherche trouve bien au moins le Toast.
    expect(quiAniment.map(([chemin]) => chemin)).toContain("/src/components/ui/Toast/Toast.tsx");
    const oublis = quiAniment.filter(([, code]) => !/useMouvementReduit\(\)/.test(code)).map(([chemin]) => chemin);
    expect(oublis).toEqual([]);
  });
});
