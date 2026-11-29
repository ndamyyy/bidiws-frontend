// ============================================================
// BIDIWS — Instance Axios + intercepteurs JWT
// Fichier : src/api/axios.ts
// ============================================================

import axios from "axios";
import type {
  AxiosInstance,
  AxiosResponse,
  InternalAxiosRequestConfig,
} from "axios";
import { effacerSession, getRefreshToken, getToken, setTokens } from "./tokenStorage";
import { signalerSessionExpiree } from "./sessionExpiree";
import type { AuthResponse } from "../types";
import { SessionDifferenteError } from "./compteAttendu";
import { lireChargeJeton, lireSujetJeton } from "../utils/jeton";

// ─────────────────────────────────────────
// CONSTANTES
// ─────────────────────────────────────────

const BASE_URL = (import.meta as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL ?? "http://localhost:8081/bidiws";

// ─────────────────────────────────────────
// INSTANCE AXIOS
// ─────────────────────────────────────────

const apiClient: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

// ─────────────────────────────────────────
// RENOUVELLEMENT DE SESSION
// Le refresh token est à usage unique : le présenter deux fois fait
// révoquer toute la session par le backend. D'où un seul renouvellement
// à la fois, partagé entre les requêtes simultanées (promesse) et entre
// les onglets (Web Locks).
// ─────────────────────────────────────────

let renouvellementEnCours: Promise<string | null> | null = null;

// null : session définitivement perdue. Exception : échec passager
// (réseau, 5xx), la session reste à conserver.
const executerRenouvellement = async (tokenPerime: string | null): Promise<string | null> => {
  const tokenCourant = await getToken();
  if (tokenCourant && tokenCourant !== tokenPerime) return tokenCourant;

  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  try {
    // axios nu : passer par apiClient rejouerait les intercepteurs.
    const { data } = await axios.post<AuthResponse>(
      `${BASE_URL}/auth/refresh`,
      { refreshToken },
      { timeout: 10000 }
    );
    // Déconnexion ou autre connexion pendant l'appel : ne pas écraser.
    if ((await getRefreshToken()) !== refreshToken) return getToken();
    await setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  } catch (error) {
    if (axios.isAxiosError(error) && error.response?.status === 401) return null;
    throw error;
  }
};

const renouvelerSession = (tokenPerime: string | null): Promise<string | null> => {
  renouvellementEnCours ??= (async (): Promise<string | null> =>
    navigator.locks
      ? await navigator.locks.request("bidiws-refresh", () => executerRenouvellement(tokenPerime))
      : executerRenouvellement(tokenPerime)
  )().finally(() => {
    renouvellementEnCours = null;
  });
  return renouvellementEnCours;
};

const estExpire = (jwt: string): boolean => {
  const exp = lireChargeJeton(jwt)?.exp;
  return typeof exp === "number" && exp * 1000 <= Date.now();
};

// Session définitivement perdue. Le nettoyage est attendu avant le
// signal : sur un stockage async, une requête lancée entre-temps
// relirait encore le token périmé.
const terminerSessionExpiree = async (): Promise<void> => {
  await effacerSession();
  signalerSessionExpiree();
};

// Pour les clients hors apiClient (WebSocket), qui ne bénéficient pas
// du renouvellement sur 401.
export const getTokenValide = async (): Promise<string | null> => {
  const token = await getToken();
  if (!token || !estExpire(token)) return token;
  const nouveauToken = await renouvelerSession(token);
  if (!nouveauToken) await terminerSessionExpiree();
  return nouveauToken;
};

// ─────────────────────────────────────────
// INTERCEPTEUR REQUÊTE
// Ajoute automatiquement le token JWT
// à chaque requête sortante
// ─────────────────────────────────────────

apiClient.interceptors.request.use(
  async (config: InternalAxiosRequestConfig): Promise<InternalAxiosRequestConfig> => {
    const token = await getToken();
    // Contrôle fait sur le jeton qui va partir, y compris au rejeu après
    // un 401 : un en-tête déjà présent ne suffit pas.
    if (config.compteAttendu !== undefined && lireSujetJeton(token) !== config.compteAttendu) {
      throw new SessionDifferenteError();
    }
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// ─────────────────────────────────────────
// INTERCEPTEUR RÉPONSE
// Gère les erreurs globales :
// 401 → renouvellement puis rejeu, sinon déconnexion
// 403 → accès refusé
// 500 → erreur serveur
// ─────────────────────────────────────────

apiClient.interceptors.response.use(
  (response: AxiosResponse): AxiosResponse => {
    return response;
  },
  async (error) => {
    const status = error.response?.status;

    if (status === 401) {
      // Un 401 sur /auth/login ou /auth/register est un échec de
      // connexion normal (mauvais mot de passe) — géré localement par
      // LoginPage, pas une session expirée. Ne pas y appliquer le
      // nettoyage/redirection global.
      const url = error.config?.url ?? "";
      const isAuthEndpoint = url.includes("/auth/login") || url.includes("/auth/register");
      if (!isAuthEndpoint) {
        const config = error.config as InternalAxiosRequestConfig & { dejaRejouee?: boolean };

        if (!config.dejaRejouee) {
          const tokenEnvoye =
            String(config.headers.Authorization ?? "").replace(/^Bearer /, "") || null;
          // Un échec passager remonte tel quel à l'appelant, sans déconnecter.
          const nouveauToken = await renouvelerSession(tokenEnvoye);
          if (nouveauToken) {
            config.dejaRejouee = true;
            return apiClient(config);
          }
        }

        await terminerSessionExpiree();
      }
    }

    if (status === 403) {
      console.error("BIDIWS — Accès refusé :", error.response?.data?.message);
    }

    if (status === 500) {
      console.error("BIDIWS — Erreur serveur :", error.response?.data?.message);
    }

    return Promise.reject(error);
  }
);

export default apiClient;
