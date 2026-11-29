// ============================================================
// BIDIWS — Recherche texte dans une liste
// Fichier : src/utils/recherche.ts
// ============================================================

/** Minuscules sans accents : « residence » trouve « Résidence ». */
const normaliser = (texte: string): string =>
  texte.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Vrai si chaque mot cherché figure dans au moins un des champs. */
export const contient = (champs: (string | undefined)[], recherche: string): boolean => {
  const foin = normaliser(champs.filter(Boolean).join(" "));
  return normaliser(recherche).split(/\s+/).filter(Boolean).every((mot) => foin.includes(mot));
};
