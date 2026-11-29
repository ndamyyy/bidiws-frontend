// ============================================================
// BIDIWS — Contexte Authentification
// Fichier : src/context/AuthContext.tsx
// ============================================================

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { login as apiLogin, logout as apiLogout, getMe } from "../api/auth.api";
import { getToken } from "../api/tokenStorage";
import { surSessionExpiree } from "../api/sessionExpiree";
import { redirectByRole } from "../utils/redirectByRole";
import type { AuthUser, LoginRequest, Utilisateur } from "../types";
import { AuthContext, type AuthContextType } from "./AuthContextValue";
import { definirCompteActif } from "../utils/compteActif";

// ─────────────────────────────────────────
// DURÉE MINIMALE DU SPLASH
// Évite un flash trop brutal si la validation du token répond
// quasi instantanément ; ne rallonge jamais une réponse lente.
// ─────────────────────────────────────────

const MIN_SPLASH_MS = 450;

// Une session perdue sur l'une de ces pages ne doit pas en chasser le
// visiteur (inscription en cours, par exemple).
const ROUTES_PUBLIQUES = ["/login", "/admin/login", "/register"];

// ─────────────────────────────────────────
// PROVIDER
// ─────────────────────────────────────────

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [sessionExpiree, setSessionExpiree] = useState<boolean>(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const queryClient = useQueryClient();
  // Vrai tant qu'une session est censée exister. Évite d'annoncer une
  // expiration pour un 401 anonyme, ou arrivé après une déconnexion
  // volontaire, et ne traite qu'une fois des 401 simultanés.
  const sessionOuverteRef = useRef<boolean>(false);

  // La file hors-ligne est informée en même temps que React, pas par un
  // effet : ceux des composants enfants passeraient avant.
  const changerDeCompte = useCallback((session: AuthUser | null): void => {
    definirCompteActif(session?.utilisateur ?? null);
    setAuthUser(session);
  }, []);

  // ── Session perdue (signalée par la couche HTTP) ──
  // Déclaré avant la revalidation : celle-ci peut déjà la signaler.
  useEffect(() => {
    return surSessionExpiree(() => {
      if (!sessionOuverteRef.current) return;
      sessionOuverteRef.current = false;
      queryClient.clear();
      changerDeCompte(null);
      setSessionExpiree(true);
      if (!ROUTES_PUBLIQUES.includes(pathname)) {
        navigate("/login", { replace: true });
      }
    });
  }, [changerDeCompte, navigate, pathname, queryClient]);

  // ── Revalider la session au montage ──
  // Le localStorage seul ne suffit pas à savoir si le token est encore
  // valide (peut avoir expiré côté serveur) — on le vérifie réellement
  // via GET /utilisateurs/moi pendant l'affichage du SplashScreen.
  useEffect(() => {
    let cancelled = false;
    let timeoutId: ReturnType<typeof setTimeout>;

    const revaliderSession = async (): Promise<void> => {
      const token = await getToken();
      if (!token) return;
      sessionOuverteRef.current = true;

      try {
        const utilisateur = await getMe();
        if (cancelled) return;
        localStorage.setItem("bidiws_user", JSON.stringify(utilisateur));
        // Relu après getMe() : le token a pu être renouvelé entre-temps.
        const tokenCourant = (await getToken()) ?? token;
        // La session a pu se fermer pendant les attentes ci-dessus.
        if (cancelled || !sessionOuverteRef.current) return;
        changerDeCompte({ token: tokenCourant, utilisateur });
      } catch {
        // Les jetons ne sont pas effacés ici : l'intercepteur le fait
        // quand la session est réellement perdue. Un backend injoignable
        // ne doit pas détruire une session encore valide.
      }
    };

    const minDelay = new Promise<void>((resolve) => {
      timeoutId = setTimeout(resolve, MIN_SPLASH_MS);
    });

    Promise.all([revaliderSession(), minDelay]).finally(() => {
      if (!cancelled) setIsInitializing(false);
    });

    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [changerDeCompte]);

  // ── Login ──
  // Retourne l'utilisateur connecté (voir AuthContextType.login) —
  // l'appelant peut ainsi vérifier son rôle sans dépendre du contexte,
  // qui n'a pas encore re-rendu à ce point de l'exécution.
  const login = useCallback(async (data: LoginRequest): Promise<Utilisateur> => {
    setIsLoading(true);
    try {
      const response = await apiLogin(data);
      const utilisateur = await getMe();
      localStorage.setItem("bidiws_user", JSON.stringify(utilisateur));
      // Aucune donnée en cache ne doit passer d'un compte à l'autre.
      queryClient.clear();
      sessionOuverteRef.current = true;
      setSessionExpiree(false);
      changerDeCompte({ token: response.accessToken, utilisateur });
      navigate(redirectByRole[utilisateur.role]);
      return utilisateur;
    } finally {
      setIsLoading(false);
    }
  }, [changerDeCompte, navigate, queryClient]);

  // ── Logout ──
  const logout = useCallback(async (redirectTo: string = "/login"): Promise<void> => {
    // Avant l'effacement des jetons : un 401 tardif n'est pas une expiration.
    sessionOuverteRef.current = false;
    // Dès maintenant : un rejeu en cours ne doit plus rien envoyer.
    definirCompteActif(null);
    await apiLogout();
    queryClient.clear();
    setSessionExpiree(false);
    setAuthUser(null);
    navigate(redirectTo);
  }, [navigate, queryClient]);

  // ── Rafraîchir l'utilisateur courant (après modification du profil) ──
  const refreshUtilisateur = useCallback(async (): Promise<void> => {
    const token = await getToken();
    if (!token) return;
    const utilisateur = await getMe();
    if (!sessionOuverteRef.current) return;
    localStorage.setItem("bidiws_user", JSON.stringify(utilisateur));
    changerDeCompte({ token, utilisateur });
  }, [changerDeCompte]);

  const value: AuthContextType = {
    authUser,
    utilisateur    : authUser?.utilisateur ?? null,
    isAuthenticated: authUser !== null,
    isLoading,
    isInitializing,
    sessionExpiree,
    login,
    logout,
    refreshUtilisateur,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

