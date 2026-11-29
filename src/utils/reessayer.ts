// ============================================================
// BIDIWS — reessayer
// Fichier : src/utils/reessayer.ts
// ============================================================

interface RequeteEnErreur {
  isLoadingError: boolean;
  refetch: () => unknown;
}

/** Relance les requêtes qui n'ont jamais abouti. `isLoadingError` (et non
 * `isError`) : une actualisation en échec garde les données affichées. */
export const reessayer = (...requetes: RequeteEnErreur[]): void => {
  requetes.filter((r) => r.isLoadingError).forEach((r) => void r.refetch());
};
