// Mouvement réduit : aucun composant Framer Motion ne doit animer. Chaque
// vérification a son témoin avec animations, sans quoi elle ne prouverait
// rien.

import { beforeEach, describe, expect, it } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { AnimatePresence } from "framer-motion";
import { useState, type ReactNode } from "react";
import userEvent from "@testing-library/user-event";
import PageTransition from "./PageTransition";
import { AnimatedCard } from "../AnimatedCard/AnimatedCard";
import { StaggerContainer, StaggerItem } from "../StaggerContainer/StaggerContainer";
import { Toast, ToastContainer } from "../Toast/Toast";
import { changerMouvement, simulerMouvement } from "../../../test/media";

beforeEach(() => simulerMouvement(false));

/** L'enveloppe animée la plus proche du texte, avec son style au montage. */
const styleAnime = (texte: string, selecteur = "div"): string =>
  screen.getByText(texte).closest(selecteur)?.getAttribute("style") ?? "";

const estInvisible = (style: string) => /opacity: 0(;|$)/.test(style);
const estDeplace = (style: string) => /transform: (?!none)/.test(style);

const laisserPasserUnTour = () => act(async () => { await Promise.resolve(); });

const CAS: [string, (contenu: ReactNode) => ReactNode, string][] = [
  ["PageTransition", (c) => <PageTransition>{c}</PageTransition>, ".page-transition"],
  ["AnimatedCard", (c) => <AnimatedCard>{c}</AnimatedCard>, ".animated-card"],
  ["StaggerContainer", (c) => <StaggerContainer className="cascade">{c}</StaggerContainer>, ".cascade"],
  ["StaggerItem", (c) => (
    <StaggerContainer><StaggerItem className="element">{c}</StaggerItem></StaggerContainer>
  ), ".element"],
  ["Toast", (c) => (
    <ToastContainer><Toast id="t" message={String(c)} duration={0} onDismiss={() => undefined} /></ToastContainer>
  ), ".ui-toast"],
];

describe.each(CAS)("%s", (_nom, monter, selecteur) => {
  it("sans la préférence (témoin) : part invisible", () => {
    render(<>{monter("contenu")}</>);

    expect(estInvisible(styleAnime("contenu", selecteur))).toBe(true);
  });

  it("avec la préférence : affiché d'emblée, sans fondu ni déplacement", () => {
    simulerMouvement(true);

    render(<>{monter("contenu")}</>);

    const style = styleAnime("contenu", selecteur);
    expect(estInvisible(style)).toBe(false);
    expect(estDeplace(style)).toBe(false);
  });
});

/** Changement de page, comme dans Layout. */
function Pages() {
  const [page, setPage] = useState("première");
  return (
    <>
      <button onClick={() => setPage("seconde")}>Changer</button>
      <AnimatePresence mode="wait" initial={false}>
        <PageTransition key={page}><p>page {page}</p></PageTransition>
      </AnimatePresence>
    </>
  );
}

describe("changement de page", () => {
  it("sans la préférence (témoin) : l'ancienne page reste le temps de sa sortie", async () => {
    render(<Pages />);

    await userEvent.click(screen.getByRole("button", { name: "Changer" }));
    await laisserPasserUnTour();

    expect(screen.getByText("page première")).toBeTruthy();
    expect(screen.queryByText("page seconde")).toBeNull();
    expect(await screen.findByText("page seconde")).toBeTruthy();
  });

  it("avec la préférence : la nouvelle page remplace l'ancienne sans délai", async () => {
    simulerMouvement(true);
    render(<Pages />);

    await userEvent.click(screen.getByRole("button", { name: "Changer" }));
    await laisserPasserUnTour();

    expect(screen.queryByText("page première")).toBeNull();
    const style = styleAnime("page seconde", ".page-transition");
    expect(estInvisible(style)).toBe(false);
    expect(estDeplace(style)).toBe(false);
  });
});

describe("fermeture d'un message", () => {
  function Messages() {
    const [ouvert, setOuvert] = useState(true);
    return (
      <ToastContainer>
        {ouvert && <Toast id="t" message="Enregistré" duration={0} onDismiss={() => setOuvert(false)} />}
      </ToastContainer>
    );
  }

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
  it("s'applique sans remonter la page : une saisie en cours est conservée", async () => {
    render(<Pages />);
    render(<PageTransition><input aria-label="Saisie" /></PageTransition>);
    const champ = screen.getByRole("textbox", { name: "Saisie" });
    await userEvent.type(champ, "brouillon");

    act(() => changerMouvement(true));

    expect(screen.getByRole("textbox", { name: "Saisie" })).toBe(champ);
    expect(champ).toHaveProperty("value", "brouillon");
    await userEvent.click(screen.getByRole("button", { name: "Changer" }));
    await laisserPasserUnTour();
    expect(screen.queryByText("page première")).toBeNull();
    expect(screen.getByText("page seconde")).toBeTruthy();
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
    expect(quiAniment.length).toBeGreaterThanOrEqual(5);
    const oublis = quiAniment.filter(([, code]) => !/useMouvementReduit\(\)/.test(code)).map(([chemin]) => chemin);
    expect(oublis).toEqual([]);
  });
});
