// ============================================================
// BIDIWS — AdminCamionsPage
// Fichier : src/pages/admin/AdminCamionsPage/AdminCamionsPage.tsx
// Liste + création + édition + désactivation des camions. villeId est
// obligatoire (CamionRequestDto, @NotNull) — pas de select "optionnel"
// comme envisagé au départ.
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useCamions } from "../../../hooks/useCamions";
import { useVilles } from "../../../hooks/useVilles";
import { createCamion, updateCamion, desactiverCamion, type CamionRequest } from "../../../api/camions.api";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { useToast } from "../../../hooks/useToast";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import type { ApiError, Camion } from "../../../types";
import { useConfirm } from "../../../hooks/useConfirm";
import { ActifBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import "./AdminCamionsPage.css";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// FORMULAIRE (partagé création + édition)
// ─────────────────────────────────────────

interface CamionFormValues {
  immatriculation : string;
  modele          : string;
  typeBenne       : string;
  capaciteTonnes  : string;
  villeId         : string;
  gpsActif        : boolean;
  capteurBenne    : boolean;
}

const emptyValues: CamionFormValues = {
  immatriculation: "",
  modele: "",
  typeBenne: "",
  capaciteTonnes: "",
  villeId: "",
  gpsActif: false,
  capteurBenne: false,
};

const valuesFromCamion = (c: Camion): CamionFormValues => ({
  immatriculation: c.immatriculation,
  modele: c.modele ?? "",
  typeBenne: c.typeBenne ?? "",
  capaciteTonnes: c.capaciteTonnes != null ? String(c.capaciteTonnes) : "",
  villeId: c.villeId !== undefined ? String(c.villeId) : "",
  gpsActif: c.gpsActif,
  capteurBenne: c.capteurBenne,
});

const CamionForm = ({
  initialValues,
  onSubmit,
  onCancel,
  submitLabel,
}: {
  initialValues : CamionFormValues;
  onSubmit      : (data: CamionRequest) => Promise<void>;
  onCancel      : () => void;
  submitLabel   : string;
}) => {
  const { data: villes, isLoading: isLoadingVilles } = useVilles();

  const [values, setValues] = useState<CamionFormValues>(initialValues);
  const [error, setError] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setError("");

    if (!values.immatriculation.trim()) {
      setError("L'immatriculation est obligatoire.");
      return;
    }
    if (!values.villeId) {
      setError("La ville est obligatoire.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit({
        immatriculation: values.immatriculation.trim(),
        modele: values.modele.trim() || undefined,
        typeBenne: values.typeBenne.trim() || undefined,
        capaciteTonnes: values.capaciteTonnes ? Number(values.capaciteTonnes) : undefined,
        gpsActif: values.gpsActif,
        capteurBenne: values.capteurBenne,
        villeId: Number(values.villeId),
      });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setError(backendMessage ?? "Erreur lors de l'enregistrement du camion.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="admin-camions__form" onSubmit={handleSubmit}>
      {error && <div className="admin-camions__error">{error}</div>}

      <div className="admin-camions__grid">
        <Input
          label="Immatriculation"
          type="text"
          value={values.immatriculation}
          onChange={(e) => setValues(v => ({ ...v, immatriculation: e.target.value }))}
          placeholder="AB-123-CD"
        />

        <Input
          label="Modèle (optionnel)"
          type="text"
          value={values.modele}
          onChange={(e) => setValues(v => ({ ...v, modele: e.target.value }))}
        />

        <Input
          label="Type de benne (optionnel)"
          type="text"
          value={values.typeBenne}
          onChange={(e) => setValues(v => ({ ...v, typeBenne: e.target.value }))}
        />

        <Input
          label="Capacité (tonnes, optionnel)"
          type="number"
          min="0"
          step="0.1"
          value={values.capaciteTonnes}
          onChange={(e) => setValues(v => ({ ...v, capaciteTonnes: e.target.value }))}
        />

        <Select
          label="Ville"
          placeholder="Sélectionner..."
          options={(villes ?? []).map(v => ({ value: String(v.id), label: v.nom }))}
          value={values.villeId}
          onChange={(e) => setValues(v => ({ ...v, villeId: e.target.value }))}
          disabled={isLoadingVilles}
        />

        <div className="admin-camions__field admin-camions__field--checkboxes">
          <label className="admin-camions__checkbox-label">
            <input
              type="checkbox"
              checked={values.gpsActif}
              onChange={(e) => setValues(v => ({ ...v, gpsActif: e.target.checked }))}
            />
            GPS actif
          </label>
          <label className="admin-camions__checkbox-label">
            <input
              type="checkbox"
              checked={values.capteurBenne}
              onChange={(e) => setValues(v => ({ ...v, capteurBenne: e.target.checked }))}
            />
            Capteur de benne
          </label>
        </div>
      </div>

      <div className="admin-camions__form-actions">
        <button type="button" className="admin-camions__cancel" onClick={onCancel}>
          Annuler
        </button>
        <button className="admin-camions__submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "Enregistrement..." : submitLabel}
        </button>
      </div>
    </form>
  );
};

// ─────────────────────────────────────────
// LIGNE CAMION
// ─────────────────────────────────────────

const CamionRow = ({
  camion,
  isEditing,
  isPending,
  onToggleEdit,
  onSubmitEdit,
  onDesactiver,
}: {
  camion       : Camion;
  isEditing    : boolean;
  isPending    : boolean;
  onToggleEdit : () => void;
  onSubmitEdit : (data: CamionRequest) => Promise<void>;
  onDesactiver : (id: number) => void;
}) => {
  return (
    <div className="admin-camion-row">
      <div className="admin-camion-row__header">
        <div className="admin-camion-row__info">
          <div className="admin-camion-row__immat">{camion.immatriculation}</div>
          <div className="admin-camion-row__meta">
            {camion.modele ?? "—"}{camion.typeBenne ? ` · ${camion.typeBenne}` : ""}
            {camion.capaciteTonnes != null ? ` · ${camion.capaciteTonnes} t` : ""}
            {camion.villeNom ? ` · ${camion.villeNom}` : ""}
          </div>
          <div className="admin-camion-row__badges">
            {camion.gpsActif && <span className="admin-camion-row__badge">GPS</span>}
            {camion.capteurBenne && <span className="admin-camion-row__badge">Capteur</span>}
          </div>
        </div>

        <div className="admin-camion-row__right">
          <ActifBadge actif={camion.actif} />
          <button className="admin-camion-row__action" onClick={onToggleEdit}>
            {isEditing ? "Fermer" : "Modifier"}
          </button>
          {camion.actif && (
            <button
              className="admin-camion-row__action admin-camion-row__action--desactiver"
              onClick={() => onDesactiver(camion.id)}
              disabled={isPending}
            >
              {isPending ? "…" : "Désactiver"}
            </button>
          )}
        </div>
      </div>

      {isEditing && (
        <CamionForm
          initialValues={valuesFromCamion(camion)}
          onSubmit={onSubmitEdit}
          onCancel={onToggleEdit}
          submitLabel="Enregistrer les modifications"
        />
      )}
    </div>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function AdminCamionsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const requeteCamions = useCamions();
  const { data: camions, isLoading } = requeteCamions;

  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());

  if (isLoading) {
    return <LoadingSpinner />;
  }

  if (requeteCamions.isLoadingError) {
    return (
      <div>
        <div className="admin-camions__header">
          <h1 className="admin-camions__title">Camions</h1>
        </div>
        <EtatErreur message="Impossible de charger les camions." onReessayer={() => reessayer(requeteCamions)} />
      </div>
    );
  }

  const camionsListe = [...(camions ?? [])].sort((a, b) => b.id - a.id);

  const handleCreate = async (data: CamionRequest): Promise<void> => {
    await createCamion(data);
    toast.success("Camion créé.");
    setCreateOpen(false);
    await queryClient.invalidateQueries({ queryKey: ["camions"] });
  };

  const handleUpdate = async (id: number, data: CamionRequest): Promise<void> => {
    await updateCamion(id, data);
    toast.success("Camion mis à jour.");
    setEditingId(null);
    await queryClient.invalidateQueries({ queryKey: ["camions"] });
  };

  const handleDesactiver = async (id: number): Promise<void> => {
    const immat = camions?.find(c => c.id === id)?.immatriculation;
    const accord = await confirmer({
      titre: `Désactiver le camion ${immat} ?`,
      message: "L'application ne permet pas de le réactiver ensuite.",
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    setPendingIds(prev => new Set(prev).add(id));
    try {
      await desactiverCamion(id);
      toast.success("Camion désactivé.");
      await queryClient.invalidateQueries({ queryKey: ["camions"] });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur désactivation camion", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "La désactivation du camion a échoué, réessayez."));
    } finally {
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="admin-camions__header">
        <div>
          <h1 className="admin-camions__title">Camions</h1>
          <p className="admin-camions__subtitle">
            {camionsListe.length} camion{camionsListe.length > 1 ? "s" : ""} enregistré{camionsListe.length > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {/* ── Création (accordéon) ── */}
      <div className="admin-camions__create">
        <button className="admin-camions__create-toggle" onClick={() => setCreateOpen(o => !o)} aria-expanded={createOpen}>
          {createOpen ? "Fermer" : "Ajouter un camion"}
        </button>
        {createOpen && (
          <div className="admin-camions__create-body">
            <CamionForm
              initialValues={emptyValues}
              onSubmit={handleCreate}
              onCancel={() => setCreateOpen(false)}
              submitLabel="Créer le camion"
            />
          </div>
        )}
      </div>

      {/* ── Liste ── */}
      {camionsListe.length === 0 ? (
        <div className="admin-camions__list-empty">Aucun camion enregistré.</div>
      ) : (
        <div className="admin-camions__list">
          {camionsListe.map(c => (
            <CamionRow
              key={c.id}
              camion={c}
              isEditing={editingId === c.id}
              isPending={pendingIds.has(c.id)}
              onToggleEdit={() => setEditingId(id => (id === c.id ? null : c.id))}
              onSubmitEdit={(data) => handleUpdate(c.id, data)}
              onDesactiver={handleDesactiver}
            />
          ))}
        </div>
      )}
    </div>
  );
}
