// ============================================================
// BIDIWS — AdminAffectationsPage
// Fichier : src/pages/admin/AdminAffectationsPage/AdminAffectationsPage.tsx
// Rattachement chauffeur↔camion de longue durée (ChauffeurCamion) —
// distinct de l'affectation ponctuelle d'une tournée (AdminTourneesPage).
// Pas de GET liste à plat côté backend : les affectations actives sont
// reconstituées en interrogeant chaque camion (useQueries), même
// pattern que ResidencesPage pour les gardiens/arrêts par résidence.
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useCamions } from "../../../hooks/useCamions";
import { useAdminUtilisateurs } from "../../../hooks/useAdminUtilisateurs";
import { getAffectationsByCamion, affecterChauffeurCamion, terminerAffectation } from "../../../api/chauffeur-camions.api";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { Input } from "../../../components/ui/Input/Input";
import { Select } from "../../../components/ui/Select/Select";
import { useToast } from "../../../hooks/useToast";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import type { ApiError, ChauffeurCamion } from "../../../types";
import { useConfirm } from "../../../hooks/useConfirm";
import "./AdminAffectationsPage.css";
import { dateDuJourISO, formatDate } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// DATE DU JOUR (YYYY-MM-DD)
// ─────────────────────────────────────────


// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function AdminAffectationsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();

  const requeteCamions = useCamions();
  const requeteUtilisateurs = useAdminUtilisateurs();
  const { data: camions, isLoading: isLoadingCamions } = requeteCamions;
  const { data: utilisateurs, isLoading: isLoadingUsers } = requeteUtilisateurs;
  const chauffeurs = (utilisateurs ?? []).filter(u => u.role === "CHAUFFEUR" && u.actif);

  const camionsListe = camions ?? [];

  // ── Affectations actives : une query par camion, agrégées ──
  const affectationsQueries = useQueries({
    queries: camionsListe.map(c => ({
      queryKey: ["chauffeur-camions", "camion", c.id],
      queryFn: () => getAffectationsByCamion(c.id),
      enabled: camionsListe.length > 0,
    })),
  });

  const isLoadingAffectations = affectationsQueries.some(q => q.isLoading);
  const isErrorAffectations = affectationsQueries.some(q => q.isLoadingError);

  const affectationsActives: ChauffeurCamion[] = affectationsQueries
    .flatMap(q => q.data ?? [])
    .filter(a => !a.dateFin);

  const [createOpen, setCreateOpen] = useState<boolean>(false);
  const [chauffeurId, setChauffeurId] = useState<string>("");
  const [camionId, setCamionId] = useState<string>("");
  const [dateDebut, setDateDebut] = useState<string>(() => dateDuJourISO());
  const [createError, setCreateError] = useState<string>("");
  const [isSubmittingCreate, setIsSubmittingCreate] = useState<boolean>(false);

  const [pendingKeys, setPendingKeys] = useState<Set<string>>(new Set());

  const isChargement = isLoadingCamions || isLoadingUsers;

  if (isChargement) {
    return <LoadingSpinner />;
  }

  if (requeteCamions.isLoadingError || requeteUtilisateurs.isLoadingError) {
    return (
      <div>
        <div className="admin-affectations__header">
          <h1 className="admin-affectations__title">Affectations chauffeur-camion</h1>
        </div>
        <EtatErreur
          message="Impossible de charger les camions ou les chauffeurs."
          onReessayer={() => reessayer(requeteCamions, requeteUtilisateurs)}
        />
      </div>
    );
  }

  const invalidateAll = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ["chauffeur-camions"] });
  };

  const handleCreateSubmit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setCreateError("");

    if (!chauffeurId || !camionId || !dateDebut) {
      setCreateError("Veuillez remplir tous les champs obligatoires.");
      return;
    }

    setIsSubmittingCreate(true);
    try {
      await affecterChauffeurCamion({
        chauffeurId: Number(chauffeurId),
        camionId: Number(camionId),
        dateDebut,
      });
      setChauffeurId("");
      setCamionId("");
      setDateDebut(dateDuJourISO());
      setCreateOpen(false);
      toast.success("Chauffeur affecté au camion.");
      await invalidateAll();
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      setCreateError(backendMessage ?? "Erreur lors de l'affectation.");
    } finally {
      setIsSubmittingCreate(false);
    }
  };

  const handleTerminer = async (a: ChauffeurCamion): Promise<void> => {
    const accord = await confirmer({
      titre: "Terminer cette affectation ?",
      message: `${a.chauffeurPrenom} ${a.chauffeurNom} ne sera plus affecté au camion ${a.camionImmatriculation} ; la date de fin enregistrée sera aujourd'hui.`,
      libelleAction: "Terminer l'affectation",
    });
    if (!accord) return;
    const key = `${a.chauffeurId}-${a.camionId}`;
    setPendingKeys(prev => new Set(prev).add(key));
    try {
      await terminerAffectation(a.chauffeurId, a.camionId);
      toast.success("Affectation terminée.");
      await invalidateAll();
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur fin d'affectation", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "La fin d'affectation a échoué, réessayez."));
    } finally {
      setPendingKeys(prev => {
        const next = new Set(prev);
        next.delete(key);
        return next;
      });
    }
  };

  return (
    <div>
      {/* ── En-tête ── */}
      <div className="admin-affectations__header">
        <div>
          <h1 className="admin-affectations__title">Affectations chauffeur-camion</h1>
          <p className="admin-affectations__subtitle">
            {isLoadingAffectations || isErrorAffectations
              ? "Nombre d'affectations indisponible"
              : `${affectationsActives.length} affectation${affectationsActives.length > 1 ? "s" : ""} active${affectationsActives.length > 1 ? "s" : ""}`}
          </p>
        </div>
      </div>

      {/* ── Création (accordéon) ── */}
      <div className="admin-affectations__create">
        <button className="admin-affectations__create-toggle" onClick={() => setCreateOpen(o => !o)} aria-expanded={createOpen}>
          {createOpen ? "Fermer" : "Affecter un chauffeur"}
        </button>

        {createOpen && (
          <div className="admin-affectations__create-body">
            {chauffeurs.length === 0 || camionsListe.length === 0 ? (
              <div className="admin-affectations__error">
                Il manque au moins un chauffeur actif ou un camion pour créer une affectation.
              </div>
            ) : (
              <form onSubmit={handleCreateSubmit}>
                {createError && <div className="admin-affectations__error">{createError}</div>}

                <div className="admin-affectations__grid">
                  <Select
                    label="Chauffeur"
                    placeholder="Sélectionner..."
                    options={chauffeurs.map(u => ({ value: String(u.id), label: `${u.prenom} ${u.nom}` }))}
                    value={chauffeurId}
                    onChange={(e) => setChauffeurId(e.target.value)}
                  />

                  <Select
                    label="Camion"
                    placeholder="Sélectionner..."
                    options={camionsListe.map(c => ({ value: String(c.id), label: c.immatriculation }))}
                    value={camionId}
                    onChange={(e) => setCamionId(e.target.value)}
                  />

                  <Input
                    label="Date de début"
                    type="date"
                    value={dateDebut}
                    onChange={(e) => setDateDebut(e.target.value)}
                  />
                </div>

                <button className="admin-affectations__submit" type="submit" disabled={isSubmittingCreate}>
                  {isSubmittingCreate ? "Affectation..." : "Affecter"}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {isErrorAffectations && (
        <EtatErreur
          message="Certaines affectations n'ont pas pu être chargées : la liste peut être incomplète."
          onReessayer={() => reessayer(...affectationsQueries)}
        />
      )}

      {/* ── Liste ── */}
      {isLoadingAffectations ? (
        <LoadingSpinner />
      ) : isErrorAffectations && affectationsActives.length === 0 ? null : affectationsActives.length === 0 ? (
        <div className="admin-affectations__list-empty">Aucune affectation active.</div>
      ) : (
        <div className="admin-affectations__list">
          {affectationsActives.map(a => {
            const key = `${a.chauffeurId}-${a.camionId}`;
            return (
              <div key={key} className="admin-affectation-row">
                <div className="admin-affectation-row__info">
                  <div className="admin-affectation-row__names">
                    {a.chauffeurPrenom} {a.chauffeurNom} <span className="admin-affectation-row__arrow">→</span> {a.camionImmatriculation}
                  </div>
                  <div className="admin-affectation-row__meta">Depuis le {formatDate(a.dateDebut, undefined, "(date inconnue)")}</div>
                </div>
                <button
                  className="admin-affectation-row__action"
                  onClick={() => handleTerminer(a)}
                  disabled={pendingKeys.has(key)}
                >
                  {pendingKeys.has(key) ? "…" : "Terminer"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
