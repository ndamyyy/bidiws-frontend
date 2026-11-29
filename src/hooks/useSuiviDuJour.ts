// ============================================================
// BIDIWS — Hook : les tournées du jour et leurs arrêts, selon le rôle
// Fichier : src/hooks/useSuiviDuJour.ts
// ============================================================
//
// Admin, mairie : GET /tournees?date, puis les arrêts de chacune.
// Syndic : le backend lui refuse la liste, mais lui ouvre les arrêts de
// SES résidences et les tournées qui les desservent. On les reconstitue
// donc, limitées aux arrêts de ses résidences.
// Bailleur : aucune de ces routes ne lui est ouverte.
//
// Mêmes clés de cache que les autres écrans.

import { useQueries, useQuery } from "@tanstack/react-query";
import { getAllTournees } from "../api/tournee.api";
import { getArretsByResidence, getArretsByTournee } from "../api/arrets.api";
import { getAllResidences } from "../api/residences.api";
import { INTERVALLE_SUIVI_MS, useTourneesParId } from "./usePassages";
import { dateDuJourISO } from "../utils/dates";
import { peutListerTournees, peutSuivreParResidences } from "../utils/droits";
import { tourneesADater } from "../utils/passages";
import { reessayer } from "../utils/reessayer";
import type { SuiviTournee } from "../utils/surveillance";
import type { Arret, Role } from "../types";

/** Syndic : tournées récentes examinées par résidence pour trouver celles
 * du jour. */
export const TOURNEES_PAR_RESIDENCE = 5;

export type PerimetreSuivi = "toutes" | "residences" | "indisponible";

export interface SuiviDuJour {
  perimetre: PerimetreSuivi;
  chargement: boolean;
  /** La source principale n'a pas répondu : aucune liste à montrer. */
  echec: boolean;
  /** Une partie seulement a échoué : la liste peut être incomplète. */
  incomplet: boolean;
  suivis: SuiviTournee[];
  reessayer: () => void;
  /** Dernière réponse de la source principale. */
  verifieA: number;
  actualisationEnEchec: boolean;
}

export function useSuiviDuJour(role: Role | undefined): SuiviDuJour {
  const perimetre: PerimetreSuivi =
    peutListerTournees(role) ? "toutes" : peutSuivreParResidences(role) ? "residences" : "indisponible";
  const date = dateDuJourISO();

  // ── Admin, mairie ──
  const requeteTournees = useQuery({
    queryKey: ["tournees", { date }],
    queryFn: () => getAllTournees({ date }),
    enabled: perimetre === "toutes",
    refetchInterval: INTERVALLE_SUIVI_MS,
  });
  const tournees = requeteTournees.data ?? [];
  const arretsParTournee = useQueries({
    queries: tournees.map((t) => ({
      queryKey: ["arrets", "tournee", t.id],
      queryFn: () => getArretsByTournee(t.id),
      refetchInterval: INTERVALLE_SUIVI_MS,
    })),
  });

  // ── Syndic ──
  const requeteResidences = useQuery({
    queryKey: ["residences"],
    queryFn: getAllResidences,
    enabled: perimetre === "residences",
  });
  const residences = perimetre === "residences" ? requeteResidences.data ?? [] : [];
  const arretsParResidence = useQueries({
    queries: residences.map((r) => ({
      queryKey: ["arrets", "residence", r.id],
      queryFn: () => getArretsByResidence(r.id),
      refetchInterval: INTERVALLE_SUIVI_MS,
    })),
  });
  const { parId, requetes: requetesParId } = useTourneesParId(
    [...new Set(arretsParResidence.flatMap((r) => tourneesADater(r.data ?? [], TOURNEES_PAR_RESIDENCE)))],
    { suivi: true }
  );

  if (perimetre === "indisponible") {
    return {
      perimetre, chargement: false, echec: false, incomplet: false, suivis: [],
      reessayer: () => undefined, verifieA: 0, actualisationEnEchec: false,
    };
  }

  if (perimetre === "toutes") {
    return {
      perimetre,
      chargement: requeteTournees.isLoading,
      echec: requeteTournees.isLoadingError,
      incomplet: arretsParTournee.some((r) => r.isLoadingError),
      suivis: tournees.map((tournee, i) => ({ tournee, arrets: arretsParTournee[i]?.data })),
      reessayer: () => reessayer(requeteTournees, ...arretsParTournee),
      verifieA: requeteTournees.dataUpdatedAt,
      actualisationEnEchec: requeteTournees.isRefetchError || arretsParTournee.some((r) => r.isRefetchError),
    };
  }

  const arretsConnus: Arret[] = arretsParResidence.flatMap((r) => r.data ?? []);
  return {
    perimetre,
    chargement:
      requeteResidences.isLoading ||
      arretsParResidence.some((r) => r.isLoading) ||
      requetesParId.some((r) => r.isLoading),
    echec: requeteResidences.isLoadingError,
    incomplet:
      arretsParResidence.some((r) => r.isLoadingError) || requetesParId.some((r) => r.isLoadingError),
    suivis: [...parId.values()]
      .filter((t) => t.dateTournee === date)
      .map((tournee) => ({ tournee, arrets: arretsConnus.filter((a) => a.tourneeId === tournee.id) })),
    reessayer: () => reessayer(requeteResidences, ...arretsParResidence, ...requetesParId),
    verifieA: Math.min(...arretsParResidence.map((r) => r.dataUpdatedAt), requeteResidences.dataUpdatedAt),
    actualisationEnEchec: arretsParResidence.some((r) => r.isRefetchError),
  };
}
