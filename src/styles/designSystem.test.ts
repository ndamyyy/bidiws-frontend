// ============================================================
// BIDIWS — Garde-fou du système visuel
// Relit les sources : un style hérité ou une valeur en dur fait échouer
// le test, avec le fichier et la ligne.
// ============================================================

/// <reference types="node" />
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "src");

const fichiers = (dossier: string): string[] =>
  readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const chemin = join(dossier, e.name);
    return e.isDirectory() ? fichiers(chemin) : [chemin];
  });

/** Sources sans commentaires, numérotation des lignes conservée. */
const lire = (chemin: string): string => {
  const vider = (m: string) => m.replace(/[^\n]/g, "");
  const brut = readFileSync(chemin, "utf8");
  // En TS, « image/* » dans une chaîne n'ouvre pas un commentaire : seuls
  // comptent les commentaires en début de ligne ou de bloc JSX.
  return chemin.endsWith(".css")
    ? brut.replace(/\/\*[\s\S]*?\*\//g, vider)
    : brut.replace(/^[ \t]*\/\/.*$/gm, "").replace(/(?<=^[ \t]*\{?)\/\*[\s\S]*?\*\//gm, vider);
};

const tous = fichiers(RACINE).map((chemin) => ({
  chemin: chemin.slice(RACINE.length + 1).replace(/\\/g, "/"),
  complet: chemin,
}));
const feuilles = tous
  .filter((f) => f.chemin.endsWith(".css") && !f.chemin.startsWith("styles/tokens/"))
  .map((f) => ({ ...f, source: lire(f.complet) }));
const code = tous
  .filter((f) => /\.tsx?$/.test(f.chemin) && !/\.test\.tsx?$|^test\//.test(f.chemin))
  .map((f) => ({ ...f, source: lire(f.complet) }));

type Source = (typeof feuilles)[number];

const ecarts = (sources: Source[], motif: RegExp): string[] =>
  sources.flatMap(({ chemin, source }) =>
    source.split("\n").flatMap((ligne, i) => (motif.test(ligne) ? [`${chemin}:${i + 1} ${ligne.trim()}`] : []))
  );

describe("système visuel unique", () => {
  it("témoin : les feuilles et le code sont bien relus", () => {
    expect(feuilles.length).toBeGreaterThan(30);
    expect(code.length).toBeGreaterThan(60);
    expect(ecarts(feuilles, /var\(--ds-text\)/).length).toBeGreaterThan(10);
  });

  it("seules les variables --ds-* (et locales --ui-*) sont lues", () => {
    expect(ecarts([...feuilles, ...code], /var\(\s*--(?!ds-|ui-)/)).toEqual([]);
  });

  it("aucune couleur en dur hors des jetons", () => {
    expect(ecarts(feuilles, /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?)\(/i)).toEqual([]);
    expect(ecarts(code, /["'`]#[0-9a-f]{3,8}["'`]|\b(rgba?|hsla?)\(\s*\d/i)).toEqual([]);
  });

  it("ni dégradé, ni flou d'arrière-plan, ni halo", () => {
    expect(ecarts(feuilles, /gradient\(|backdrop-filter|text-shadow|drop-shadow\(|filter\s*:\s*blur/)).toEqual([]);
    expect(ecarts(feuilles, /box-shadow\s*:(?!\s*(none|var\(--ds-shadow-))/)).toEqual([]);
  });

  it("aucun soulèvement ni zoom au survol", () => {
    const fautives = feuilles.flatMap(({ chemin, source }) =>
      [...source.matchAll(/([^{}]*:hover[^{}]*)\{([^{}]*)\}/g)]
        .filter(([, , corps]) => /(^|;|\s)(transform|translate|scale)\s*:/.test(corps))
        .map(([, selecteur]) => `${chemin} ${selecteur.trim()}`)
    );
    expect(fautives).toEqual([]);
  });

  it("la seule animation en boucle est l'indicateur de chargement", () => {
    const animees = feuilles.filter((f) => /@keyframes/.test(f.source)).map((f) => f.chemin);
    expect(animees).toEqual(["components/ui/Spinner/Spinner.css"]);
  });

  it("police, texte et rayons passent par les jetons", () => {
    expect(ecarts(feuilles, /(^|[\s;{])font-size\s*:(?!\s*(var\(--ds-|inherit))/)).toEqual([]);
    expect(ecarts(feuilles, /(^|[\s;{])font-family\s*:(?!\s*(var\(--ds-|inherit))/)).toEqual([]);
    expect(ecarts(feuilles, /border-radius\s*:(?!\s*(var\(--ds-|50%|0\b|inherit))/)).toEqual([]);
  });

  it("les espacements passent par les jetons", () => {
    // Tolérés : 0, 1px et 2px (filets), et les calculs sur des jetons.
    const enDur = /(^|[\s;{])(padding|margin|gap|row-gap|column-gap)(-(top|right|bottom|left))?\s*:[^;]*(?<![\w.-])-?(?!(?:0|1|2)px)\d*\.?\d+(px|rem|em)\b/;
    // Exception documentée : .sr-only masque un texte sur 1px.
    expect(ecarts(feuilles, enDur).filter((e) => !/margin: -1px/.test(e))).toEqual([]);
  });

  it("aucun contour de focus supprimé", () => {
    expect(ecarts(feuilles, /outline\s*:\s*(none|0)\b/)).toEqual([]);
  });
});
