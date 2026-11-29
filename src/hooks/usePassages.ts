// ============================================================
// BIDIWS — Hooks React Query : suivi des passages d'une résidence
// Fichier : src/hooks/usePassages.ts
// ============================================================
//
// Mêmes requêtes et mêmes clés que useArretsByResidence et useTournee :
// le cache est partagé. S'y ajoute une actualisation chaque minute sur
// les écrans qui affichent un statut « en direct ».

import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { getArretsByResidence } from "../api/arrets.api";
import { getTourneeById } from "../api/tournee.api";
import type { Arret, Tournee } from "../types";

export const INTERVALLE_SUIVI_MS = 60_000;

export function useArretsSuivis(residenceId: number | undefined): UseQueryResult<Arret[]> {
  return useQuery({
    queryKey: ["arrets", "residence", residenceId],
    queryFn: () => getArretsByResidence(residenceId as number),
    enabled: residenceId !== undefined,
    refetchInterval: INTERVALLE_SUIVI_MS,
  });
}

/** Tournées servant à dater des arrêts. À réserver aux rôles que le
 * backend autorise à les lire (gardien, pas habitant). */
export function useTourneesParId(ids: number[], { suivi = false }: { suivi?: boolean } = {}) {
  const requetes = useQueries({
    queries: ids.map((id) => ({
      queryKey: ["tournees", id],
      queryFn: () => getTourneeById(id),
      refetchInterval: suivi ? INTERVALLE_SUIVI_MS : (false as const),
    })),
  });
  const parId = new Map<number, Tournee>();
  requetes.forEach((r) => {
    if (r.data) parId.set(r.data.id, r.data);
  });
  return { parId, requetes };
}
