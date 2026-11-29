import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { Position } from "@capacitor/geolocation";
import { construireSignal, MESSAGES_GPS, useSuiviGps } from "./useSuiviGps";
import { echec, ok, simulerBackend, type Reponse } from "../test/backend";

const gps = vi.hoisted(() => ({
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
  watchPosition: vi.fn(),
  clearWatch: vi.fn(),
}));
vi.mock("@capacitor/geolocation", () => ({ Geolocation: gps }));

type Releve = (position: Position | null, erreur?: unknown) => void;
let releve: Releve;

beforeEach(() => {
  vi.resetAllMocks();
  gps.checkPermissions.mockResolvedValue({ location: "granted" });
  gps.watchPosition.mockImplementation(async (_options: unknown, rappel: Releve) => {
    releve = rappel;
    return "watch-1";
  });
});

const position = (coords: Partial<Position["coords"]> = {}): Position => ({
  timestamp: Date.UTC(2026, 10, 28, 15, 0, 0),
  coords: {
    latitude: 14.69, longitude: -17.44, accuracy: 12.7, speed: 10,
    altitude: null, altitudeAccuracy: null, heading: null,
    ...coords,
  },
}) as Position;

const monter = async (actif = true) => {
  const onBlocage = vi.fn();
  const vue = renderHook((props: { actif: boolean }) => useSuiviGps({ tourneeId: 59, onBlocage, ...props }), {
    initialProps: { actif },
  });
  if (actif) await waitFor(() => expect(gps.watchPosition).toHaveBeenCalled());
  return { ...vue, onBlocage };
};

const emettre = (...args: Parameters<Releve>) => act(async () => releve(...args));

describe("useSuiviGps", () => {
  it("ne lit pas la position tant que le suivi n'est pas actif", async () => {
    const backend = simulerBackend({});
    await monter(false);

    expect(gps.checkPermissions).not.toHaveBeenCalled();
    expect(gps.watchPosition).not.toHaveBeenCalled();
    expect(backend.appels).toHaveLength(0);
  });

  it("n'annonce un partage qu'après l'accord du backend", async () => {
    let accepter!: (r: Reponse) => void;
    simulerBackend({ "POST /signaux-gps": () => new Promise<Reponse>((r) => (accepter = r)) });
    const { result } = await monter();

    await emettre(position());
    await waitFor(() => expect(accepter).toBeDefined());
    expect(result.current.dernierPartage).toBeNull();

    await act(async () => accepter(ok()));
    await waitFor(() => expect(result.current.dernierPartage).toEqual(new Date(position().timestamp)));
  });

  it("signale un envoi refusé sans annoncer de partage", async () => {
    simulerBackend({ "POST /signaux-gps": () => echec(403, "Accès refusé") });
    const { result } = await monter();

    await emettre(position());

    await waitFor(() => expect(result.current.erreur).toBe("Accès refusé — nouvelle tentative au prochain relevé."));
    expect(result.current.dernierPartage).toBeNull();
  });

  it("arrête la lecture quand le suivi est désactivé et quand l'écran est quitté", async () => {
    simulerBackend({});
    const premier = await monter();
    await act(async () => premier.rerender({ actif: false }));
    expect(gps.clearWatch).toHaveBeenCalledWith({ id: "watch-1" });

    gps.clearWatch.mockClear();
    gps.watchPosition.mockClear();
    const second = await monter();
    await act(async () => second.unmount());
    expect(gps.clearWatch).toHaveBeenCalledTimes(1);
  });

  it("libère un watch obtenu après que l'écran a déjà été quitté", async () => {
    simulerBackend({});
    let livrer!: (id: string) => void;
    gps.watchPosition.mockImplementation(() => new Promise<string>((r) => (livrer = r)));
    const { unmount } = await monter();

    unmount();
    await act(async () => livrer("tardif"));

    expect(gps.clearWatch).toHaveBeenCalledWith({ id: "tardif" });
  });

  it("n'ouvre aucun watch si la permission est refusée, et garde le message", async () => {
    simulerBackend({});
    gps.checkPermissions.mockResolvedValue({ location: "denied" });
    const onBlocage = vi.fn();
    const { result } = renderHook(() => useSuiviGps({ tourneeId: 59, actif: true, onBlocage }));

    await waitFor(() => expect(onBlocage).toHaveBeenCalled());
    expect(gps.watchPosition).not.toHaveBeenCalled();
    expect(result.current.erreur).toBe(MESSAGES_GPS.permissionRefusee);
  });

  it.each([
    ["web", { code: 1 }],
    ["natif", { code: "OS-PLUG-GLOC-0003" }],
  ])("coupe le suivi sur un refus survenu en route (%s)", async (_plateforme, erreur) => {
    simulerBackend({});
    const { result, rerender, onBlocage } = await monter();

    await emettre(null, erreur);
    await act(async () => rerender({ actif: false }));

    expect(onBlocage).toHaveBeenCalledTimes(1);
    expect(gps.clearWatch).toHaveBeenCalledTimes(1);
    expect(result.current.erreur).toBe(MESSAGES_GPS.permissionRefusee);
  });

  it("garde le suivi sur une position momentanément introuvable", async () => {
    simulerBackend({});
    const { result, onBlocage } = await monter();

    await emettre(null, { code: 3 });

    expect(onBlocage).not.toHaveBeenCalled();
    expect(result.current.erreur).toBe(MESSAGES_GPS.positionIndisponible);
  });
});

describe("construireSignal", () => {
  it("envoie une précision entière et bornée au stockage du backend", () => {
    expect(construireSignal(59, position({ accuracy: 12.7 }))?.precisionM).toBe(13);
    expect(construireSignal(59, position({ accuracy: 50_000 }))?.precisionM).toBe(32_767);
  });

  it("n'envoie rien sans précision plutôt que d'en inventer une", () => {
    expect(construireSignal(59, position({ accuracy: undefined }))).toBeNull();
  });

  it("convertit la vitesse en km/h et ignore une vitesse inconnue", () => {
    expect(construireSignal(59, position({ speed: 10 }))?.vitesseKmh).toBe(36);
    expect(construireSignal(59, position({ speed: -1 }))?.vitesseKmh).toBeUndefined();
    expect(construireSignal(59, position({ speed: null }))?.vitesseKmh).toBeUndefined();
  });
});
