// Session de test : un jeton de même forme que celui du backend (`sub` =
// identifiant utilisateur), sans signature valide.

import { setTokens } from "../api/tokenStorage";
import { definirCompteActif } from "../utils/compteActif";

const encoder = (objet: object): string =>
  btoa(JSON.stringify(objet)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

export const jetonDe = (utilisateurId: number, version = 1): string =>
  `${encoder({ alg: "HS256" })}.${encoder({ sub: String(utilisateurId), version, exp: 4102444800 })}.signature`;

/** Ce que fait une connexion réussie : jetons écrits, compte publié. */
export const ouvrirSession = async (utilisateurId: number, villeId?: number): Promise<void> => {
  await setTokens(jetonDe(utilisateurId), `renouvellement-${utilisateurId}`);
  definirCompteActif({ id: utilisateurId, villeId });
};
