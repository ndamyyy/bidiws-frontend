import { describe, expect, it, vi } from "vitest";
import { AxiosError } from "axios";
import { OfflineQueuedError, readQueue, validerArretOffline } from "./offlineQueue";
import apiClient from "../api/axios";

// Aucune réponse du serveur : c'est ce qui définit une coupure réseau.
const couperLeReseau = () => {
  apiClient.defaults.adapter = async (config) => {
    throw new AxiosError("Network Error", "ERR_NETWORK", config);
  };
};

describe("file hors-ligne", () => {
  it("n'annonce un renvoi automatique que pour une action réellement mise en file", async () => {
    couperLeReseau();

    await expect(validerArretOffline(4, "COLLECTE_CONFIRMEE")).rejects.toBeInstanceOf(OfflineQueuedError);
    expect(readQueue()).toHaveLength(1);
  });

  it("remonte un échec quand la file ne peut pas être enregistrée", async () => {
    couperLeReseau();
    const stockagePlein = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("quota", "QuotaExceededError");
    });
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    const erreur = await validerArretOffline(4, "COLLECTE_CONFIRMEE").catch((e: unknown) => e);

    expect(erreur).not.toBeInstanceOf(OfflineQueuedError);
    expect(erreur).toBeInstanceOf(AxiosError);
    stockagePlein.mockRestore();
    vi.restoreAllMocks();
  });
});
