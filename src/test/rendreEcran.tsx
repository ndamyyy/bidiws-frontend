// Monte un écran avec les mêmes fournisseurs que l'application. Les
// toasts émis sont listés dans la page pour être vérifiables.

import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { HashRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "../context/AuthContextValue";
import { NotificationContext, type NotificationContextType } from "../context/NotificationContextValue";
import { ToastProvider } from "../context/ToastContext";
import { ConfirmProvider } from "../context/ConfirmContext";
import { ToastsAffiches } from "./ToastsAffiches";
import type { Role } from "../types";

const NOTIFICATIONS_VIDES: NotificationContextType = {
  notifications: [],
  nonLuesCount: 0,
  wsConnected: false,
  chargement: false,
  erreurChargement: false,
  recharger: () => undefined,
  marquerLue: async () => undefined,
  marquerToutesLues: async () => undefined,
  ajouterNotification: () => undefined,
};

export function rendreEcran(
  ecran: ReactNode,
  { role, notifications = {} }: { role: Role; notifications?: Partial<NotificationContextType> }
) {
  const utilisateur = { id: 3, nom: "Test", prenom: "Compte", email: "compte@exemple.test", role, actif: true };
  const auth = {
    authUser: { token: "jeton", utilisateur },
    utilisateur,
    isAuthenticated: true,
    isLoading: false,
    isInitializing: false,
    sessionExpiree: false,
    login: async () => utilisateur,
    logout: async () => undefined,
    refreshUtilisateur: async () => undefined,
  } as AuthContextType;
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  const rendu = render(
    <HashRouter>
      <QueryClientProvider client={cache}>
        <AuthContext.Provider value={auth}>
          <NotificationContext.Provider value={{ ...NOTIFICATIONS_VIDES, ...notifications }}>
            <ToastProvider>
              <ConfirmProvider>{ecran}</ConfirmProvider>
              <ToastsAffiches />
            </ToastProvider>
          </NotificationContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>
    </HashRouter>
  );
  /** Le cache, pour provoquer un rafraîchissement comme en usage réel. */
  return { ...rendu, cache };
}
