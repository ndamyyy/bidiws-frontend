// Vérifie les jetons tels qu'ils sont écrits dans les fichiers CSS.
import { describe, expect, it } from "vitest";
import primitivesBrut from "./primitives.css?raw";
import semanticBrut from "./semantic.css?raw";
import indexBrut from "../index.css?raw";
import { BREAKPOINTS } from "../breakpoints";

const sansCommentaires = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

const primitives = sansCommentaires(primitivesBrut);
const semantic = sansCommentaires(semanticBrut);
const index = sansCommentaires(indexBrut);

/** Déclarations de tous les blocs dont la liste de sélecteurs contient `selecteur`. */
const declarations = (css: string, selecteur: string): Record<string, string> => {
  const resultat: Record<string, string> = {};
  for (const [, selecteurs, corps] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const liste = selecteurs.split(";").pop()!.split(",").map((s) => s.trim());
    if (!liste.includes(selecteur)) continue;
    for (const [, nom, valeur] of corps.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) resultat[nom] = valeur.trim();
  }
  return resultat;
};

const sombre = { ...declarations(primitives, ":root"), ...declarations(semantic, ":root") };
const THEMES = {
  sombre,
  clair: { ...sombre, ...declarations(semantic, '[data-theme="light"]') },
};

type Rgb = [number, number, number];

const resoudre = (jetons: Record<string, string>, nom: string): Rgb => {
  const valeur = jetons[nom];
  if (valeur === undefined) throw new Error(`Jeton absent : ${nom}`);
  const alias = /^var\((--[\w-]+)\)$/.exec(valeur);
  if (alias) return resoudre(jetons, alias[1]);
  if (!/^#[0-9a-f]{6}$/i.test(valeur)) throw new Error(`${nom} n'est pas une couleur : ${valeur}`);
  return [1, 3, 5].map((i) => parseInt(valeur.slice(i, i + 2), 16)) as Rgb;
};

/** Fond teinté « color-mix(in srgb, var(--x) N%, transparent) » posé sur une surface. */
const teinte = (jetons: Record<string, string>, nom: string, surface: Rgb): Rgb => {
  const m = /^color-mix\(in srgb, var\((--[\w-]+)\) (\d+)%, transparent\)$/.exec(jetons[nom] ?? "");
  if (!m) throw new Error(`${nom} n'est pas un fond teinté : ${jetons[nom]}`);
  const couleur = resoudre(jetons, m[1]);
  const part = Number(m[2]) / 100;
  return couleur.map((v, i) => v * part + surface[i] * (1 - part)) as Rgb;
};

const luminance = (couleur: Rgb): number => {
  const [r, v, b] = couleur.map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * v + 0.0722 * b;
};

const contraste = (a: Rgb, b: Rgb): number => {
  const [haut, bas] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (haut + 0.05) / (bas + 0.05);
};

const SURFACES = ["--ds-bg", "--ds-surface", "--ds-surface-hover"];
const ETATS = ["success", "warning", "danger", "info", "neutral"];

describe.each(Object.entries(THEMES))("contrastes — thème %s", (_nom, jetons) => {
  const surLePire = (avant: string, surfaces = SURFACES) =>
    Math.min(...surfaces.map((s) => contraste(resoudre(jetons, avant), resoudre(jetons, s))));

  it.each(["--ds-text", "--ds-text-secondary", "--ds-text-muted", "--ds-brand-text"])(
    "%s reste lisible sur toutes les surfaces",
    (texte) => expect(surLePire(texte)).toBeGreaterThanOrEqual(4.5)
  );

  it.each(ETATS)("l'état %s reste lisible, y compris sur son fond teinté", (etat) => {
    expect(surLePire(`--ds-${etat}-text`)).toBeGreaterThanOrEqual(4.5);
    for (const surface of SURFACES) {
      const fond = teinte(jetons, `--ds-${etat}-bg`, resoudre({ ...jetons }, surface));
      expect(contraste(resoudre(jetons, `--ds-${etat}-text`), fond)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("le texte d'une action reste lisible au repos, au survol et pressé", () => {
    for (const fond of ["--ds-action-bg", "--ds-action-bg-hover", "--ds-action-bg-active"]) {
      expect(contraste(resoudre(jetons, "--ds-on-action"), resoudre(jetons, fond))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("le compteur de notifications reste lisible", () => {
    expect(contraste(resoudre(jetons, "--ds-bg"), resoudre(jetons, "--ds-danger-text"))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(["om", "tri", "verre", "encombrants", "dechets-verts", "biodechets", "autre"])(
    "le repère de collecte « %s » se distingue du fond",
    (type) => expect(surLePire(`--ds-collecte-${type}`)).toBeGreaterThanOrEqual(3)
  );

  it("le focus et le contour des contrôles se voient", () => {
    expect(surLePire("--ds-focus-ring")).toBeGreaterThanOrEqual(3);
    expect(surLePire("--ds-border-control", ["--ds-bg", "--ds-surface"])).toBeGreaterThanOrEqual(3);
  });
});

describe("compatibilité avec les anciens jetons", () => {
  const clair = declarations(index, '[data-theme="light"]');

  it.each([
    ["--success", "--ds-success-text"],
    ["--danger", "--ds-danger-text"],
    ["--critical", "--ds-danger-text"],
    ["--alert", "--ds-warning-text"],
    ["--info", "--ds-info-text"],
    ["--neutral", "--ds-neutral-text"],
    ["--text-muted", "--ds-text-muted"],
  ])("en thème clair, %s suit %s", (ancien, nouveau) => {
    expect(clair[ancien]).toBe(`var(${nouveau})`);
  });

  it("charge les jetons et la règle de focus depuis la feuille globale", () => {
    for (const fichier of ["primitives", "semantic", "focus"]) {
      expect(index).toContain(`@import "./tokens/${fichier}.css";`);
    }
  });
});

describe("points de rupture", () => {
  it("sont identiques en CSS et en TypeScript", () => {
    const jetons = declarations(primitives, ":root");
    for (const [nom, pixels] of Object.entries(BREAKPOINTS)) {
      expect(jetons[`--ds-bp-${nom}`]).toBe(`${pixels}px`);
    }
  });
});
