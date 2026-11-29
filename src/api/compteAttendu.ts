// ============================================================
// BIDIWS — Requête réservée à un compte précis
// Fichier : src/api/compteAttendu.ts
// ============================================================
//
// Le jeton est lu au moment de l'envoi : entre la décision d'envoyer et
// le départ (rejeu, renouvellement, autre onglet), la session peut avoir
// changé de titulaire. Une requête qui déclare `compteAttendu` ne part
// que si le jeton joint appartient à ce compte (voir api/axios).

import type { AxiosRequestConfig } from "axios";

declare module "axios" {
  interface AxiosRequestConfig {
    compteAttendu?: number;
  }
}

export type OptionsEnvoi = Pick<AxiosRequestConfig, "compteAttendu">;

/** La requête n'a PAS été envoyée. */
export class SessionDifferenteError extends Error {
  constructor() {
    super("La session active n'est pas celle du compte à l'origine de l'action");
    this.name = "SessionDifferenteError";
  }
}
