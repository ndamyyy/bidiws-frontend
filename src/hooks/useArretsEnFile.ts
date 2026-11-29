// ============================================================
// BIDIWS — Arrêts dont une action attend le réseau
// Fichier : src/hooks/useArretsEnFile.ts
// ============================================================
//
// Lecture seule de la file hors-ligne (utils/offlineQueue), pour ne pas
// présenter comme « à faire » un arrêt déjà validé sur l'appareil, ni
// comme « validé » un arrêt que le serveur n'a pas encore reçu.

import { useMemo, useSyncExternalStore } from "react";
import { fileDuCompteActif, subscribeQueueChange } from "../utils/offlineQueue";

// useSyncExternalStore exige un instantané comparable : une chaîne.
const instantane = (): string =>
  fileDuCompteActif()
    .flatMap((a) => (a.type === "validerArret" || a.type === "signalerIncident" ? [a.args.arretId] : []))
    .join(",");

export function useArretsEnFile(): ReadonlySet<number> {
  const ids = useSyncExternalStore(subscribeQueueChange, instantane);
  return useMemo(() => new Set(ids ? ids.split(",").map(Number) : []), [ids]);
}
