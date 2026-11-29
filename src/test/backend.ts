// Backend simulé au niveau de l'adaptateur Axios : les intercepteurs réels
// (jeton, renouvellement, session expirée) s'exécutent normalement.

import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import apiClient from "../api/axios";

export interface Reponse {
  statut: number;
  corps?: unknown;
}

type Route = (config: InternalAxiosRequestConfig) => Reponse | Promise<Reponse>;

export const ok = (corps?: unknown): Reponse => ({ statut: 200, corps });
export const echec = (statut: number, message = "Erreur"): Reponse => ({ statut, corps: { message } });

/** Clés "MÉTHODE /chemin". Une route non prévue fait échouer l'appel. */
export function simulerBackend(routes: Record<string, Route>) {
  const appels: { cle: string; autorisation: string }[] = [];

  const adaptateur: AxiosAdapter = async (config) => {
    const chemin = (config.url ?? "").replace(/^https?:\/\/[^/]+\/bidiws/, "");
    const cle = `${(config.method ?? "get").toUpperCase()} ${chemin}`;
    appels.push({ cle, autorisation: String(config.headers.Authorization ?? "") });

    const route = routes[cle];
    if (!route) throw new Error(`Route non simulée : ${cle}`);

    const { statut, corps } = await route(config);
    const reponse = { data: corps, status: statut, statusText: String(statut), headers: {}, config };
    if (statut >= 400) {
      throw new AxiosError(`HTTP ${statut}`, "ERR_BAD_REQUEST", config, null, reponse);
    }
    return reponse;
  };

  apiClient.defaults.adapter = adaptateur;
  // Le renouvellement passe volontairement par l'instance Axios nue.
  axios.defaults.adapter = adaptateur;

  return {
    appels,
    nombre: (cle: string): number => appels.filter((a) => a.cle === cle).length,
  };
}
