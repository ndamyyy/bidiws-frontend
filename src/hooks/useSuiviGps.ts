// ============================================================
// BIDIWS — Partage de la position du chauffeur
// Fichier : src/hooks/useSuiviGps.ts
// ============================================================
//
// LIMITE : le suivi vit avec le composant qui appelle ce hook. Quitter
// l'écran l'arrête, et rien ne garantit qu'il continue écran verrouillé
// ou application en arrière-plan. Architecture visée pour un suivi
// persistant : docs/suivi-gps.md.

import { useEffect, useState } from "react";
import { Geolocation, type CallbackID, type Position } from "@capacitor/geolocation";
import { envoyerSignalGps } from "../api/arrets.api";
import { extractErrorMessage } from "../utils/extractErrorMessage";
import type { SignalGpsRequest } from "../types";

/** Délai minimal entre deux envois : watchPosition peut émettre
 * plusieurs fois par seconde en haute précision. */
export const INTERVALLE_ENVOI_MS = 12_000;

/** precisionM est stocké sur 16 bits côté backend. */
const PRECISION_MAX_M = 32_767;

export const MESSAGES_GPS = {
  permissionRefusee:
    "Permission de localisation refusée — activez-la dans les paramètres de l'appareil, puis réactivez le suivi.",
  positionIndisponible: "Impossible d'obtenir votre position — vérifiez que la localisation est activée.",
  envoiImpossible: "Envoi de la position impossible",
  demarrageImpossible: "Impossible de démarrer le suivi GPS sur cet appareil.",
} as const;

// Code 1 : GeolocationPositionError.PERMISSION_DENIED (web).
// OS-PLUG-GLOC-0003 : refus remonté par le plugin Capacitor (natif).
const estUnRefus = (erreur: unknown): boolean => {
  const code = typeof erreur === "object" && erreur !== null && "code" in erreur ? erreur.code : undefined;
  return code === 1 || code === "OS-PLUG-GLOC-0003";
};

// checkPermissions() existe sur le web et en natif ; requestPermissions()
// n'est pas implémenté sur le web, où watchPosition() déclenche lui-même
// la demande du navigateur. false uniquement sur un refus certain, jamais
// parce qu'une plateforme ne sait pas répondre.
const demanderPermissionLocalisation = async (): Promise<boolean> => {
  try {
    const statut = await Geolocation.checkPermissions();
    if (statut.location === "granted") return true;
    if (statut.location === "denied") return false;
  } catch {
    return true;
  }

  try {
    const demande = await Geolocation.requestPermissions();
    return demande.location === "granted";
  } catch {
    return true;
  }
};

/** null si le relevé est inexploitable : le backend exige la précision,
 * et on n'en invente pas. */
export const construireSignal = (tourneeId: number, position: Position): SignalGpsRequest | null => {
  const { latitude, longitude, speed, accuracy } = position.coords;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(accuracy)) return null;

  return {
    tourneeId,
    latitude,
    longitude,
    // Certaines plateformes renvoient -1 quand la vitesse est inconnue.
    vitesseKmh: speed != null && speed >= 0 ? speed * 3.6 : undefined,
    precisionM: Math.min(Math.max(Math.round(accuracy), 0), PRECISION_MAX_M),
    horodatage: new Date(position.timestamp).toISOString(),
    source: "APP",
  };
};

interface OptionsSuiviGps {
  tourneeId: number | undefined;
  /** La position n'est lue et envoyée que tant que cette valeur est vraie. */
  actif: boolean;
  /** Le suivi ne peut pas fonctionner (refus, appareil) : à l'appelant de
   * le désactiver. Doit être stable d'un rendu à l'autre. */
  onBlocage: () => void;
}

interface EtatSuiviGps {
  /** Relevé de la dernière position acceptée par le backend ; null tant
   * qu'aucun envoi n'est confirmé, ou après un échec. */
  dernierPartage: Date | null;
  erreur: string;
}

export function useSuiviGps({ tourneeId, actif, onBlocage }: OptionsSuiviGps): EtatSuiviGps {
  const [dernierPartage, setDernierPartage] = useState<Date | null>(null);
  const [erreur, setErreur] = useState<string>("");

  useEffect(() => {
    if (!actif || tourneeId === undefined) return;

    let watchId: CallbackID | null = null;
    let arrete = false;
    let bloque = false;
    let dernierEnvoiAt = -Infinity;

    const arreterWatch = (): void => {
      if (watchId === null) return;
      void Geolocation.clearWatch({ id: watchId });
      watchId = null;
    };

    // Le message de blocage doit survivre à la désactivation du suivi.
    const bloquer = (message: string): void => {
      bloque = true;
      setDernierPartage(null);
      setErreur(message);
      arreterWatch();
      onBlocage();
    };

    const signalerEchec = (message: string): void => {
      setDernierPartage(null);
      setErreur(message);
    };

    const traiterReleve = (position: Position | null, err: unknown): void => {
      if (arrete || bloque) return;

      if (err || !position) {
        console.error("BIDIWS GPS — erreur watchPosition", err);
        if (estUnRefus(err)) bloquer(MESSAGES_GPS.permissionRefusee);
        else signalerEchec(MESSAGES_GPS.positionIndisponible);
        return;
      }

      const maintenant = Date.now();
      if (maintenant - dernierEnvoiAt < INTERVALLE_ENVOI_MS) return;

      const signal = construireSignal(tourneeId, position);
      if (!signal) {
        signalerEchec(MESSAGES_GPS.positionIndisponible);
        return;
      }
      dernierEnvoiAt = maintenant;

      envoyerSignalGps(signal)
        .then(() => {
          if (arrete || bloque) return;
          setDernierPartage(new Date(position.timestamp));
          setErreur("");
        })
        .catch((e: unknown) => {
          console.error("BIDIWS GPS — erreur envoi signal", e);
          if (arrete || bloque) return;
          const cause = extractErrorMessage(e, MESSAGES_GPS.envoiImpossible);
          signalerEchec(`${cause} — nouvelle tentative au prochain relevé.`);
        });
    };

    const demarrer = async (): Promise<void> => {
      const autorise = await demanderPermissionLocalisation();
      if (arrete) return;
      if (!autorise) {
        bloquer(MESSAGES_GPS.permissionRefusee);
        return;
      }
      setErreur("");

      try {
        const id = await Geolocation.watchPosition({ enableHighAccuracy: true, timeout: 15000 }, traiterReleve);
        watchId = id;
        // Arrêt demandé pendant l'attente : le watch vient seulement d'exister.
        if (arrete || bloque) arreterWatch();
      } catch (e) {
        console.error("BIDIWS GPS — erreur démarrage watchPosition", e);
        if (!arrete) bloquer(estUnRefus(e) ? MESSAGES_GPS.permissionRefusee : MESSAGES_GPS.demarrageImpossible);
      }
    };

    void demarrer();

    return () => {
      arrete = true;
      arreterWatch();
      setDernierPartage(null);
      if (!bloque) setErreur("");
    };
  }, [actif, tourneeId, onBlocage]);

  return { dernierPartage, erreur };
}
