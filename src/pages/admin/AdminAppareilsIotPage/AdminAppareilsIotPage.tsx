// ============================================================
// BIDIWS — AdminAppareilsIotPage
// Fichier : src/pages/admin/AdminAppareilsIotPage/AdminAppareilsIotPage.tsx
// Gestion des capteurs de benne / lecteurs RFID : liste + création +
// désactivation + régénération de clé. Le rattachement (conteneur XOR
// camion, exactement un des deux) est un choix indépendant du
// typeAppareil — le backend n'impose aucun couplage entre les deux
// (AppareilIotService.appliquerRattachement).
// ============================================================

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useAppareilsIot } from "../../../hooks/useAppareilsIot";
import { useCamions } from "../../../hooks/useCamions";
import { useResidences } from "../../../hooks/useResidences";
import { useConteneursByResidence } from "../../../hooks/useConteneurs";
import {
  createAppareilIot,
  desactiverAppareilIot,
  importerAppareilsIotCsv,
  regenererCleAppareilIot,
} from "../../../api/appareils-iot.api";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { useToast } from "../../../hooks/useToast";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import type {
  ApiError,
  AppareilIot,
  AppareilIotCreeResponse,
  AppareilIotImportResultat,
  TypeAppareilIot,
} from "../../../types";
import { useConfirm } from "../../../hooks/useConfirm";
import { ActifBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./AdminAppareilsIotPage.css";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// LIBELLÉS
// ─────────────────────────────────────────

const TYPE_LABEL: Record<TypeAppareilIot, string> = {
  CAPTEUR_BENNE: "Capteur de benne",
  LECTEUR_RFID:  "Lecteur RFID",
};

type Rattachement = "CONTENEUR" | "CAMION";

// ─────────────────────────────────────────
// ENCART CLÉ API — révélation unique
// ─────────────────────────────────────────

const CleApiReveal = ({
  cree,
  onClose,
}: {
  cree   : AppareilIotCreeResponse;
  onClose: () => void;
}) => {
  const [copied, setCopied] = useState<boolean>(false);
  const [copyFailed, setCopyFailed] = useState<boolean>(false);
  const keyRef = useRef<HTMLDivElement>(null);

  const handleCopy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(cree.cleApi);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      // Copie automatique refusée par le navigateur (permissions) — on
      // sélectionne le texte pour que l'utilisateur puisse Ctrl+C
      // manuellement plutôt que de le laisser croire que ça a marché.
      setCopyFailed(true);
      const range = document.createRange();
      if (keyRef.current) {
        range.selectNodeContents(keyRef.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
  };

  return (
    <div className="admin-appareils-iot__reveal">
      <div className="admin-appareils-iot__reveal-title">
        Clé API générée pour « {cree.identifiantMateriel} »
      </div>
      <div className="admin-appareils-iot__reveal-warning">
        Cette clé ne sera plus jamais affichée — copiez-la maintenant et
        transmettez-la pour la configurer sur l'appareil physique.
      </div>
      <div className="admin-appareils-iot__reveal-key" ref={keyRef}>{cree.cleApi}</div>
      {copyFailed && (
        <div className="admin-appareils-iot__reveal-copy-error">
          Copie automatique impossible — la clé est sélectionnée ci-dessus, copiez-la avec Ctrl+C.
        </div>
      )}
      <div className="admin-appareils-iot__reveal-actions">
        <button
          className="admin-appareils-iot__reveal-copy"
          onClick={handleCopy}
          aria-label={copied ? "Clé API copiée" : "Copier la clé API"}
        >
          {copied ? "Copiée ✓" : "Copier"}
        </button>
        <button className="admin-appareils-iot__reveal-close" onClick={onClose}>
          J'ai copié la clé, fermer
        </button>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────
// IMPORT CSV — création en masse
// Une ligne par appareil, mêmes champs que la création unitaire
// (identifiantMateriel,typeAppareil,conteneurId,camionId). Les clés API
// générées ne sont jamais affichées en tableau à l'écran (même prudence
// que la création unitaire) : un fichier de résultat téléchargeable une
// seule fois, à la place.
// ─────────────────────────────────────────

const ImportCsvPanel = ({ onImported }: { onImported: () => void }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importError, setImportError] = useState<string>("");
  const [resultat, setResultat] = useState<AppareilIotImportResultat | null>(null);

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permet de resélectionner le même fichier après un échec
    if (!file) return;

    setImportError("");
    setResultat(null);
    setIsImporting(true);
    try {
      const res = await importerAppareilsIotCsv(file);
      setResultat(res);
      onImported();
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setImportError(backendMessage ?? "Erreur lors de l'import du fichier.");
    } finally {
      setIsImporting(false);
    }
  };

  // Fichier téléchargeable une seule fois — pas d'affichage des clés à
  // l'écran (URL.createObjectURL + clic programmatique, révoquée
  // aussitôt, rien ne reste dans le DOM).
  const handleTelechargerCles = (): void => {
    if (!resultat || resultat.crees.length === 0) return;

    const lignes = [
      "identifiantMateriel,cleApi",
      ...resultat.crees.map(c => `${c.identifiantMateriel},${c.cleApi}`),
    ];
    const blob = new Blob([lignes.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = `appareils-iot-cles-${Date.now()}.csv`;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        onChange={handleFileSelect}
        style={{ display: "none" }}
      />

      <p className="admin-appareils-iot__import-hint">
        Une ligne par appareil, en-tête obligatoire :
        identifiantMateriel,typeAppareil,conteneurId,camionId (conteneurId
        ou camionId laissé vide selon le rattachement).
      </p>

      {importError && <div className="admin-appareils-iot__error">{importError}</div>}

      {!resultat && (
        <button
          className="admin-appareils-iot__submit"
          type="button"
          disabled={isImporting}
          onClick={() => fileInputRef.current?.click()}
        >
          {isImporting ? "Import en cours..." : "Choisir un fichier CSV"}
        </button>
      )}

      {resultat && (
        <div className="admin-appareils-iot__import-resultat">
          <div className="admin-appareils-iot__import-summary">
            {resultat.crees.length} appareil{resultat.crees.length > 1 ? "s" : ""} créé
            {resultat.crees.length > 1 ? "s" : ""}
            {resultat.echecs.length > 0 &&
              ` · ${resultat.echecs.length} échec${resultat.echecs.length > 1 ? "s" : ""}`}
          </div>

          {resultat.crees.length > 0 && (
            <div className="admin-appareils-iot__reveal-warning">
              Les clés API générées ne seront plus jamais affichées après
              la fermeture de ce résumé — téléchargez-les maintenant.
            </div>
          )}

          {resultat.echecs.length > 0 && (
            <div className="admin-appareils-iot__import-echecs">
              <div className="admin-appareils-iot__import-echecs-title">Lignes en échec</div>
              {resultat.echecs.map((echec, i) => (
                <div key={i} className="admin-appareils-iot__import-echec-row">
                  <span className="admin-appareils-iot__import-echec-ligne">Ligne {echec.ligne}</span>
                  <span className="admin-appareils-iot__import-echec-id">
                    {echec.identifiantMateriel || "(identifiant manquant)"}
                  </span>
                  <span className="admin-appareils-iot__import-echec-raison">{echec.raison}</span>
                </div>
              ))}
            </div>
          )}

          <div className="admin-appareils-iot__reveal-actions">
            {resultat.crees.length > 0 && (
              <button className="admin-appareils-iot__reveal-copy" onClick={handleTelechargerCles}>
                Télécharger les clés ({resultat.crees.length})
              </button>
            )}
            <button className="admin-appareils-iot__reveal-close" onClick={() => setResultat(null)}>
              Fermer le résumé
            </button>
          </div>
        </div>
      )}
    </>
  );
};

// ─────────────────────────────────────────
// LIGNE APPAREIL
// ─────────────────────────────────────────

const AppareilRow = ({
  appareil,
  isPending,
  onDesactiver,
  onRegenererCle,
}: {
  appareil      : AppareilIot;
  isPending     : boolean;
  onDesactiver  : (id: number) => void;
  onRegenererCle: (id: number) => void;
}) => {
  const rattachement = appareil.conteneurId
    ? `Conteneur ${appareil.conteneurCode}`
    : appareil.camionId
      ? `Camion ${appareil.camionImmatriculation}`
      : "Aucun rattachement";

  return (
    <div className="admin-appareil-iot-row">
      <div className="admin-appareil-iot-row__info">
        <div className="admin-appareil-iot-row__id">{appareil.identifiantMateriel}</div>
        <div className="admin-appareil-iot-row__meta">
          {TYPE_LABEL[appareil.typeAppareil]} · {rattachement}
        </div>
      </div>

      <div className="admin-appareil-iot-row__right">
        <ActifBadge actif={appareil.actif} />

        <button
          className="admin-appareil-iot-row__action admin-appareil-iot-row__action--regenerer"
          onClick={() => onRegenererCle(appareil.id)}
          disabled={isPending}
        >
          {isPending ? "…" : "Régénérer la clé"}
        </button>

        {appareil.actif && (
          <button
            className="admin-appareil-iot-row__action admin-appareil-iot-row__action--desactiver"
            onClick={() => onDesactiver(appareil.id)}
            disabled={isPending}
          >
            {isPending ? "…" : "Désactiver"}
          </button>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function AdminAppareilsIotPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const requeteAppareils = useAppareilsIot();
  const { data: appareils, isLoading } = requeteAppareils;
  const confirmer = useConfirm();
  const requeteCamions = useCamions();
  const requeteResidences = useResidences();
  const { data: camions, isLoading: isLoadingCamions } = requeteCamions;
  const { data: residences, isLoading: isLoadingResidences } = requeteResidences;

  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [identifiantMateriel, setIdentifiantMateriel] = useState<string>("");
  const [typeAppareil, setTypeAppareil] = useState<TypeAppareilIot>("CAPTEUR_BENNE");
  const [rattachement, setRattachement] = useState<Rattachement>("CONTENEUR");
  const [residenceId, setResidenceId] = useState<string>("");
  const [conteneurId, setConteneurId] = useState<string>("");
  const [camionId, setCamionId] = useState<string>("");
  const [createError, setCreateError] = useState<string>("");
  const [isSubmittingCreate, setIsSubmittingCreate] = useState<boolean>(false);

  const requeteConteneurs = useConteneursByResidence(
    residenceId ? Number(residenceId) : undefined
  );
  const { data: conteneurs, isLoading: isLoadingConteneurs } = requeteConteneurs;

  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());
  const [reveal, setReveal] = useState<AppareilIotCreeResponse | null>(null);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (requeteAppareils.isLoadingError) {
    return (
      <div>
        <div className="admin-appareils-iot__header">
          <h1 className="admin-appareils-iot__title">Appareils IoT</h1>
        </div>
        <EtatErreur message="Impossible de charger les appareils." onReessayer={() => reessayer(requeteAppareils)} />
      </div>
    );
  }

  const requetesRattachement = [requeteCamions, requeteResidences, requeteConteneurs];

  const resetForm = (): void => {
    setIdentifiantMateriel("");
    setTypeAppareil("CAPTEUR_BENNE");
    setRattachement("CONTENEUR");
    setResidenceId("");
    setConteneurId("");
    setCamionId("");
  };

  const handleCreateSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setCreateError("");

    if (!identifiantMateriel.trim()) {
      setCreateError("L'identifiant matériel est obligatoire.");
      return;
    }
    if (rattachement === "CONTENEUR" && !conteneurId) {
      setCreateError("Veuillez sélectionner un conteneur.");
      return;
    }
    if (rattachement === "CAMION" && !camionId) {
      setCreateError("Veuillez sélectionner un camion.");
      return;
    }

    setIsSubmittingCreate(true);
    try {
      const cree = await createAppareilIot({
        identifiantMateriel: identifiantMateriel.trim(),
        typeAppareil,
        conteneurId: rattachement === "CONTENEUR" ? Number(conteneurId) : undefined,
        camionId: rattachement === "CAMION" ? Number(camionId) : undefined,
      });
      setReveal(cree);
      resetForm();
      setCreateOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["appareils-iot"] });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setCreateError(backendMessage ?? "Erreur lors de la création de l'appareil.");
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleDesactiver = async (id: number): Promise<void> => {
    const materiel = appareils?.find(a => a.id === id)?.identifiantMateriel;
    const accord = await confirmer({
      titre: `Désactiver l'appareil ${materiel} ?`,
      message: "Sa clé API sera refusée : ses envois ne seront plus acceptés. L'application ne permet pas de le réactiver ensuite.",
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    setPendingIds(prev => new Set(prev).add(id));
    try {
      await desactiverAppareilIot(id);
      toast.success("Appareil désactivé.");
      await queryClient.invalidateQueries({ queryKey: ["appareils-iot"] });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur désactivation appareil IoT", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "La désactivation de l'appareil a échoué, réessayez."));
    } finally {
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleRegenererCle = async (id: number): Promise<void> => {
    const materiel = appareils?.find(a => a.id === id)?.identifiantMateriel;
    const accord = await confirmer({
      titre: `Régénérer la clé de ${materiel} ?`,
      message: "L'ancienne clé cessera immédiatement de fonctionner. L'appareil devra être reconfiguré avec la nouvelle, affichée une seule fois.",
      libelleAction: "Régénérer la clé",
    });
    if (!accord) return;
    setPendingIds(prev => new Set(prev).add(id));
    try {
      const cree = await regenererCleAppareilIot(id);
      setReveal(cree);
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur régénération clé appareil IoT", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "La régénération de la clé a échoué, réessayez."));
    } finally {
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const appareilsListe = [...(appareils ?? [])].sort((a, b) => b.id - a.id);

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="admin-appareils-iot__header">
        <div>
          <h1 className="admin-appareils-iot__title">Appareils IoT</h1>
          <p className="admin-appareils-iot__subtitle">
            {appareilsListe.length} appareil{appareilsListe.length > 1 ? "s" : ""} enregistré
            {appareilsListe.length > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {/* ── Encart clé API (révélation unique) ── */}
      {reveal && <CleApiReveal cree={reveal} onClose={() => setReveal(null)} />}

      {/* ── Création unitaire + import CSV, côte à côte ── */}
      <div className="admin-appareils-iot__actions-row">
        <div className="admin-appareils-iot__create">
          <button className="admin-appareils-iot__create-toggle" onClick={() => setCreateOpen(o => !o)} aria-expanded={createOpen}>
            Créer un appareil
          </button>

          {createOpen && (
            <div className="admin-appareils-iot__create-body">
              <form onSubmit={handleCreateSubmit}>
                {createError && <div className="admin-appareils-iot__error">{createError}</div>}
                {requetesRattachement.some(q => q.isLoadingError) && (
                  <EtatErreur
                    message="Impossible de charger les listes de rattachement."
                    onReessayer={() => reessayer(...requetesRattachement)}
                  />
                )}

                <div className="admin-appareils-iot__grid">
                  <Input
                    label="Identifiant matériel"
                    type="text"
                    value={identifiantMateriel}
                    onChange={(e) => setIdentifiantMateriel(e.target.value)}
                    placeholder="Ex. CAPT-RESID12-001"
                  />

                  <Select
                    label="Type d'appareil"
                    options={[
                      { value: "CAPTEUR_BENNE", label: "Capteur de benne" },
                      { value: "LECTEUR_RFID", label: "Lecteur RFID" },
                    ]}
                    value={typeAppareil}
                    onChange={(e) => setTypeAppareil(e.target.value as TypeAppareilIot)}
                  />

                  <Select
                    label="Rattachement"
                    options={[
                      { value: "CONTENEUR", label: "Conteneur" },
                      { value: "CAMION", label: "Camion" },
                    ]}
                    value={rattachement}
                    onChange={(e) => {
                      setRattachement(e.target.value as Rattachement);
                      setResidenceId("");
                      setConteneurId("");
                      setCamionId("");
                    }}
                  />

                  {rattachement === "CONTENEUR" && (
                    <>
                      <Select
                        label="Résidence"
                        placeholder="Sélectionner..."
                        options={(residences ?? []).map(r => ({ value: String(r.id), label: r.nom }))}
                        value={residenceId}
                        onChange={(e) => {
                          setResidenceId(e.target.value);
                          setConteneurId("");
                        }}
                        disabled={isLoadingResidences}
                      />

                      <Select
                        label="Conteneur"
                        placeholder={residenceId ? "Sélectionner..." : "Choisir une résidence d'abord"}
                        options={(conteneurs ?? []).map(c => ({ value: String(c.id), label: c.code }))}
                        value={conteneurId}
                        onChange={(e) => setConteneurId(e.target.value)}
                        disabled={!residenceId || isLoadingConteneurs}
                      />
                    </>
                  )}

                  {rattachement === "CAMION" && (
                    <Select
                      label="Camion"
                      placeholder="Sélectionner..."
                      options={(camions ?? []).map(c => ({ value: String(c.id), label: c.immatriculation }))}
                      value={camionId}
                      onChange={(e) => setCamionId(e.target.value)}
                      disabled={isLoadingCamions}
                    />
                  )}
                </div>

                <button className="admin-appareils-iot__submit" type="submit" disabled={isSubmittingCreate}>
                  {isSubmittingCreate ? "Création..." : "Créer l'appareil"}
                </button>
              </form>
            </div>
          )}
        </div>

        <div className="admin-appareils-iot__create">
          <button className="admin-appareils-iot__create-toggle" onClick={() => setImportOpen(o => !o)} aria-expanded={importOpen}>
            Importer un fichier CSV
          </button>

          {importOpen && (
            <div className="admin-appareils-iot__create-body">
              <ImportCsvPanel onImported={() => queryClient.invalidateQueries({ queryKey: ["appareils-iot"] })} />
            </div>
          )}
        </div>
      </div>

      {/* ── Liste ── */}
      {appareilsListe.length === 0 ? (
        <div className="admin-appareils-iot__list-empty">Aucun appareil enregistré.</div>
      ) : (
        <div className="admin-appareils-iot__list">
          {appareilsListe.map(a => (
            <AppareilRow
              key={a.id}
              appareil={a}
              isPending={pendingIds.has(a.id)}
              onDesactiver={handleDesactiver}
              onRegenererCle={handleRegenererCle}
            />
          ))}
        </div>
      )}
    </div>
  );
}
