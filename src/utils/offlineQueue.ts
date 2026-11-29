// ============================================================
// BIDIWS — File d'attente hors-ligne
// Fichier : src/utils/offlineQueue.ts
// Scope volontairement limité à 3 actions (validerArret,
// signalerIncident, createSignalement) — pas un cache de lecture, pas
// une queue générique pour tout appel réseau. Persistée en
// localStorage : si l'appel échoue pour une cause RÉSEAU (pas
// d'erreur métier), l'action est mise en file plutôt que perdue, puis
// rejouée dans l'ordre par OfflineQueueContext au retour en ligne.
//
// Isolation : le stockage est partagé par tous les comptes de cet
// appareil. Chaque action porte son auteur ; seul ce compte la voit et
// la rejoue. À la déconnexion, ses actions restent en attente jusqu'à sa
// prochaine connexion.
// ============================================================

import axios from "axios";
import { validerArret, signalerIncident, type IncidentRequest } from "../api/arrets.api";
import { createSignalement } from "../api/signalements.api";
import { SessionDifferenteError, type OptionsEnvoi } from "../api/compteAttendu";
import { compteActif, surChangementDeCompte, type CompteActif } from "./compteActif";
import type { Arret, Signalement, StatutArret, SignalementRequest } from "../types";

const STORAGE_KEY = "bidiws_offline_queue";
// Actions d'auteur inconnu (écrites avant l'isolation) : conservées à
// part, jamais relues par l'application.
const CLE_SANS_AUTEUR = "bidiws_offline_queue_sans_auteur";
const VERROU_REJEU = "bidiws-rejeu";

type ActionEnFile =
  | { type: "validerArret"; args: { arretId: number; statut: StatutArret } }
  | { type: "signalerIncident"; args: { arretId: number; data: IncidentRequest } }
  | { type: "createSignalement"; args: { data: SignalementRequest } };

export type OfflineQueueItem = ActionEnFile & {
  id: string;
  createdAt: string;
  proprietaire: CompteActif;
};

/** Levée par les wrappers *Offline ci-dessous quand l'appel a échoué
 * pour une cause réseau et a été mis en file — permet à l'appelant de
 * distinguer ce cas d'un vrai échec pour afficher un message adapté
 * ("sera renvoyé automatiquement") plutôt qu'une erreur générique. */
export class OfflineQueuedError extends Error {
  constructor() {
    super("Action mise en file d'attente hors-ligne");
    this.name = "OfflineQueuedError";
  }
}

/** Erreur réseau (aucune réponse du serveur — timeout, DNS, connexion
 * coupée) à distinguer d'une vraie erreur métier (réponse 4xx/5xx) :
 * seule la première doit être mise en file, la seconde a réellement
 * échoué et ne doit pas être rejouée telle quelle. */
export function isNetworkError(e: unknown): boolean {
  return axios.isAxiosError(e) && !e.response;
}

// ─────────────────────────────────────────
// PERSISTANCE
// ─────────────────────────────────────────

const estAttribuee = (entree: unknown): entree is OfflineQueueItem => {
  if (typeof entree !== "object" || entree === null) return false;
  const { id, type, args, proprietaire } = entree as Partial<OfflineQueueItem>;
  return (
    typeof id === "string" &&
    (type === "validerArret" || type === "signalerIncident" || type === "createSignalement") &&
    typeof args === "object" && args !== null &&
    Number.isSafeInteger(proprietaire?.utilisateurId)
  );
};

const lireListe = (cle: string): unknown[] => {
  try {
    const brut = localStorage.getItem(cle);
    const contenu: unknown = brut ? JSON.parse(brut) : [];
    return Array.isArray(contenu) ? contenu : [];
  } catch {
    return [];
  }
};

// Non exportée : aucun écran ne doit voir les actions de tous les comptes.
const lireTout = (): unknown[] => lireListe(STORAGE_KEY);

const appartientA = (item: OfflineQueueItem, compte: CompteActif): boolean =>
  item.proprietaire.utilisateurId === compte.utilisateurId &&
  (item.proprietaire.villeId === undefined || item.proprietaire.villeId === compte.villeId);

const fileDe = (compte: CompteActif): OfflineQueueItem[] =>
  lireTout().filter(estAttribuee).filter((item) => appartientA(item, compte));

/** Les actions en attente du compte connecté, dans l'ordre d'ajout.
 * Vide sans session. */
export function fileDuCompteActif(): OfflineQueueItem[] {
  const compte = compteActif();
  return compte ? fileDe(compte) : [];
}

// false : quota dépassé ou stockage indisponible.
function ecrireListe(cle: string, entrees: unknown[]): boolean {
  try {
    localStorage.setItem(cle, JSON.stringify(entrees));
    return true;
  } catch (e) {
    console.error("BIDIWS — Erreur écriture file hors-ligne", e);
    return false;
  }
}

function pushItem(item: OfflineQueueItem): boolean {
  const enregistre = ecrireListe(STORAGE_KEY, [...lireTout(), item]);
  notifyListeners();
  return enregistre;
}

function removeItem(id: string): void {
  ecrireListe(STORAGE_KEY, lireTout().filter((e) => !(estAttribuee(e) && e.id === id)));
  notifyListeners();
}

/** Écarte les actions sans auteur : on ne peut les envoyer sous aucun
 * compte. Retourne leur nombre, pour que l'utilisateur en soit averti. */
export function isolerActionsSansAuteur(): number {
  const tout = lireTout();
  const sansAuteur = tout.filter((e) => !estAttribuee(e));
  if (sansAuteur.length === 0) return 0;
  if (!ecrireListe(CLE_SANS_AUTEUR, [...lireListe(CLE_SANS_AUTEUR), ...sansAuteur])) return 0;
  if (!ecrireListe(STORAGE_KEY, tout.filter(estAttribuee))) return 0;
  return sansAuteur.length;
}

// ─────────────────────────────────────────
// ABONNEMENT — permet à OfflineQueueContext de refléter la file en
// état React sans dupliquer la logique de lecture/écriture ici.
// ─────────────────────────────────────────

type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeQueueChange(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

// Changer de compte change la file visible.
surChangementDeCompte(notifyListeners);

// ─────────────────────────────────────────
// WRAPPERS — appel réel, mise en file uniquement sur erreur réseau
// ─────────────────────────────────────────

async function envoyerOuMettreEnFile<T>(
  appel: (options?: OptionsEnvoi) => Promise<T>,
  action: ActionEnFile
): Promise<T> {
  // Relevé AVANT l'appel : l'attente peut durer, et la session changer.
  const auteur = compteActif();
  try {
    return await appel(auteur ? { compteAttendu: auteur.utilisateurId } : undefined);
  } catch (e) {
    if (!isNetworkError(e)) throw e;
    // Sans auteur identifiable, ou si sa session s'est fermée entre-temps,
    // rien n'est mis en file : l'appelant annonce un échec.
    if (!auteur || compteActif()?.utilisateurId !== auteur.utilisateurId) throw e;
    const enFile = pushItem({ ...action, id: crypto.randomUUID(), createdAt: new Date().toISOString(), proprietaire: auteur });
    throw enFile ? new OfflineQueuedError() : e;
  }
}

export function validerArretOffline(arretId: number, statut: StatutArret): Promise<Arret> {
  return envoyerOuMettreEnFile(
    (options) => validerArret(arretId, statut, options),
    { type: "validerArret", args: { arretId, statut } }
  );
}

export function signalerIncidentOffline(arretId: number, data: IncidentRequest): Promise<Arret> {
  return envoyerOuMettreEnFile(
    (options) => signalerIncident(arretId, data, options),
    { type: "signalerIncident", args: { arretId, data } }
  );
}

export function createSignalementOffline(data: SignalementRequest): Promise<Signalement> {
  return envoyerOuMettreEnFile(
    (options) => createSignalement(data, options),
    { type: "createSignalement", args: { data } }
  );
}

// ─────────────────────────────────────────
// REJEU
// ─────────────────────────────────────────

/** true : le backend confirme que l'action est enregistrée. Il répond 200
 * même quand il ignore un changement de statut : seul le statut fait foi. */
async function executeItem(item: OfflineQueueItem, options: OptionsEnvoi): Promise<boolean> {
  switch (item.type) {
    case "validerArret":
      return (await validerArret(item.args.arretId, item.args.statut, options)).statut === item.args.statut;
    case "signalerIncident":
      return (await signalerIncident(item.args.arretId, item.args.data, options)).statut === "INCIDENT";
    case "createSignalement":
      await createSignalement(item.args.data, options);
      return true;
  }
}

/** L'action n'a pas été refusée : réseau, session à rouvrir ou à changer,
 * renouvellement de session momentanément impossible. */
function doitResterEnFile(e: unknown): boolean {
  if (e instanceof SessionDifferenteError) return true;
  if (!axios.isAxiosError(e)) return false;
  return !e.response || e.response.status === 401 || (e.config?.url ?? "").includes("/auth/refresh");
}

export interface ReplayResult {
  /** Compte dont la file a été rejouée ; null sans session. */
  utilisateurId: number | null;
  /** Actions confirmées par le backend. */
  succeeded: number;
  /** Actions refusées ou ignorées par le backend, retirées de la file. */
  failed: number;
  /** true si le rejeu s'est arrêté avant la fin (nouvelle coupure
   * réseau, session perdue ou changée) — les items restants ne sont PAS
   * retirés de la file. */
  stoppedEarly: boolean;
}

let compteEnRejeu: number | null = null;

/** Vrai pendant l'envoi des actions du compte connecté. */
export function rejeuEnCours(): boolean {
  return compteEnRejeu !== null && compteEnRejeu === compteActif()?.utilisateurId;
}

async function rejouerFileDuCompteActif(): Promise<ReplayResult> {
  const compte = compteActif();
  const bilan: ReplayResult = { utilisateurId: compte?.utilisateurId ?? null, succeeded: 0, failed: 0, stoppedEarly: false };
  if (!compte) return bilan;
  const aEnvoyer = fileDe(compte);
  if (aEnvoyer.length === 0) return bilan;

  compteEnRejeu = compte.utilisateurId;
  notifyListeners();
  try {
    for (const item of aEnvoyer) {
      // Déconnexion ou autre compte pendant le rejeu : on s'arrête là.
      const courant = compteActif();
      if (!courant || courant.utilisateurId !== compte.utilisateurId || !appartientA(item, courant)) {
        return { ...bilan, stoppedEarly: true };
      }
      try {
        const confirme = await executeItem(item, { compteAttendu: item.proprietaire.utilisateurId });
        removeItem(item.id);
        if (confirme) {
          bilan.succeeded++;
        } else {
          console.error("BIDIWS — Action en file ignorée par le serveur", item.type);
          bilan.failed++;
        }
      } catch (e) {
        if (doitResterEnFile(e)) return { ...bilan, stoppedEarly: true };
        console.error("BIDIWS — Échec définitif d'une action en file hors-ligne", item.type, e);
        removeItem(item.id);
        bilan.failed++;
      }
    }
    return bilan;
  } finally {
    compteEnRejeu = null;
    notifyListeners();
  }
}

// Un seul rejeu à la fois — dans l'onglet (chaîne) et entre onglets (Web
// Locks) — sinon une même action partirait deux fois.
let rejeuPrecedent: Promise<unknown> = Promise.resolve();

/** Rejoue, dans l'ordre d'ajout, les actions du compte connecté. S'arrête
 * à la première erreur réseau (probablement de nouveau hors-ligne), sans
 * retirer l'item en cours ni les suivants — on ne veut pas rejouer dans
 * le désordre à la prochaine tentative. Une erreur métier (ex. arrêt déjà
 * validé entre-temps) retire l'item : l'action a réellement échoué côté
 * serveur, la garder en file la referait échouer indéfiniment. */
export function replayQueue(): Promise<ReplayResult> {
  const suivant = rejeuPrecedent.then(async (): Promise<ReplayResult> =>
    navigator.locks
      ? await navigator.locks.request(VERROU_REJEU, rejouerFileDuCompteActif)
      : rejouerFileDuCompteActif()
  );
  rejeuPrecedent = suivant.catch(() => undefined);
  return suivant;
}
