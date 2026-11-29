// ============================================================
// BIDIWS — Filtres mémorisés
// Fichier : src/hooks/useFiltresPersistants.ts
// ============================================================
//
// Les filtres d'une liste survivent à la navigation et au rechargement,
// le temps de l'onglet (sessionStorage : une recherche peut contenir un
// nom, elle ne doit pas rester sur l'appareil). La clé porte
// l'identifiant du compte : un autre utilisateur ne les hérite pas.

import { useCallback, useState } from "react";
import { useAuth } from "./useAuth";

type Filtres = Record<string, string>;

const lire = <T extends Filtres>(cle: string, defauts: T): T => {
  try {
    const brut: unknown = JSON.parse(sessionStorage.getItem(cle) ?? "null");
    if (typeof brut !== "object" || brut === null) return defauts;
    // Seules les clés attendues, en texte : le stockage n'est pas fiable.
    const connus = Object.entries(brut).filter(([k, v]) => k in defauts && typeof v === "string");
    return { ...defauts, ...Object.fromEntries(connus) };
  } catch {
    return defauts;
  }
};

export function useFiltresPersistants<T extends Filtres>(page: string, defauts: T) {
  const { utilisateur } = useAuth();
  const cle = `bidiws_filtres:${utilisateur?.id ?? "anonyme"}:${page}`;
  const [filtres, setFiltres] = useState<T>(() => lire(cle, defauts));

  const ecrire = useCallback((suivants: T): void => {
    try {
      sessionStorage.setItem(cle, JSON.stringify(suivants));
    } catch {
      // Stockage indisponible : les filtres restent valables à l'écran.
    }
  }, [cle]);

  const filtrer = (changement: Partial<T>): void => {
    const suivants = { ...filtres, ...changement } as T;
    setFiltres(suivants);
    ecrire(suivants);
  };

  const reinitialiser = (): void => {
    setFiltres(defauts);
    ecrire(defauts);
  };

  const actifs = Object.keys(defauts).some((k) => filtres[k] !== defauts[k]);

  return { filtres, filtrer, reinitialiser, actifs };
}
