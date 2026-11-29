// ============================================================
// BIDIWS — AdminSignalementsPage
// Fichier : src/pages/admin/AdminSignalementsPage/AdminSignalementsPage.tsx
// Liste complète + changement de statut — AdminDashboardPage n'affiche
// que les 5 derniers en lecture seule, cette page est la vue de
// gestion complète (updateStatutSignalement, jamais câblé jusqu'ici).
// ============================================================

import { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useSignalementsByStatut } from "../../../hooks/useSignalements";
import { updateStatutSignalement } from "../../../api/signalements.api";
import { LoadingSpinner } from "../../../components/ui/LoadingSpinner/LoadingSpinner";
import { AnimatedCard } from "../../../components/ui/AnimatedCard/AnimatedCard";
import { FilterGroup } from "../../../components/ui/FilterGroup/FilterGroup";
import { Select } from "../../../components/ui/Select/Select";
import { useToast } from "../../../hooks/useToast";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import type { ApiError, Signalement, StatutSignalement } from "../../../types";
import { AFFICHAGE_STATUT } from "../../../utils/statuts";
import "./AdminSignalementsPage.css";
import { formatDateHeure } from "../../../utils/dates";
import { EtatErreur } from "../../../components/ui/EtatErreur/EtatErreur";
import { reessayer } from "../../../utils/reessayer";

// ─────────────────────────────────────────
// ICÔNE
// ─────────────────────────────────────────

const IconAlert = ({ color }: { color: string }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

// ─────────────────────────────────────────
// LIBELLÉS
// ─────────────────────────────────────────

const TYPE_SIGNALEMENT_LABEL: Record<string, string> = {
  BAC_PLEIN:      "Bac plein",
  DEPOT_SAUVAGE:  "Dépôt sauvage",
  BAC_ENDOMMAGE:  "Bac endommagé",
  BAC_NON_RENTRE: "Bac non rentré",
  AUTRE:          "Autre",
};

// Les 4 valeurs réelles de StatutSignalement (types/index.ts) — le
// contexte de cette tâche n'en citait que 3 (OUVERT/EN_TRAITEMENT/
// RESOLU), CLOS existe aussi et est inclus ici par cohérence avec le
// type réel plutôt qu'avec l'énoncé.
const STATUTS: StatutSignalement[] = ["OUVERT", "EN_TRAITEMENT", "RESOLU", "CLOS"];

const STATUT_STYLE: Record<StatutSignalement, { bg: string; color: string }> = {
  OUVERT:        { bg: "rgba(245,158,11,0.15)", color: "#f59e0b" },
  EN_TRAITEMENT: { bg: "rgba(33,150,243,0.15)", color: "#2196f3" },
  RESOLU:        { bg: "rgba(76,175,80,0.15)",  color: "#4caf50" },
  CLOS:          { bg: "rgba(107,132,163,0.12)",color: "#6b84a3" },
};

// ─────────────────────────────────────────
// CARTE SIGNALEMENT
// ─────────────────────────────────────────

const SignalementCard = ({
  signalement,
  index,
  isPending,
  isNew,
  onChangeStatut,
}: {
  signalement  : Signalement;
  index         : number;
  isPending    : boolean;
  isNew        : boolean;
  onChangeStatut: (id: number, statut: StatutSignalement) => void;
}) => {
  const style = STATUT_STYLE[signalement.statut] ?? STATUT_STYLE.OUVERT;
  const date = formatDateHeure(signalement.createdAt, { day: "numeric", month: "short", year: "numeric" }, "Date inconnue");

  return (
    <AnimatedCard
      className={`admin-signalement-card ${isNew ? "admin-signalement-card--new" : ""}`}
      delay={isNew ? 0 : index * 0.06}
      glow={isNew}
    >
      <div className="admin-signalement-card__top">
        <div className="admin-signalement-card__left">
          <div className="admin-signalement-card__icon" style={{ background: style.bg, border: `1px solid ${style.color}44` }}>
            <IconAlert color={style.color} />
          </div>
          <div>
            <div className="admin-signalement-card__type">
              {TYPE_SIGNALEMENT_LABEL[signalement.type] ?? signalement.type}
            </div>
            <div className="admin-signalement-card__meta">
              {signalement.residenceNom ?? "Résidence inconnue"}
              {(signalement.auteurPrenom || signalement.auteurNom) &&
                ` · ${signalement.auteurPrenom ?? ""} ${signalement.auteurNom ?? ""}`.trim()
              }
            </div>
          </div>
        </div>
      </div>

      {signalement.description && (
        <div className="admin-signalement-card__desc">{signalement.description}</div>
      )}

      {signalement.photoUrl && (
        <img className="admin-signalement-card__photo" src={signalement.photoUrl} alt="Photo du signalement" />
      )}

      <div className="admin-signalement-card__footer">
        <span className="admin-signalement-card__date">{date}</span>
        <Select
          className="admin-signalement-card__statut-select"
          aria-label={`Statut du signalement n° ${signalement.id}`}
          options={STATUTS.map(s => ({ value: s, label: AFFICHAGE_STATUT[s].libelle }))}
          value={signalement.statut}
          onChange={(e) => onChangeStatut(signalement.id, e.target.value as StatutSignalement)}
          disabled={isPending}
          style={{ color: style.color, borderColor: `${style.color}55` }}
        />
      </div>
    </AnimatedCard>
  );
};

// ─────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────

export default function AdminSignalementsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  // Un statut doit toujours être sélectionné — le backend n'a pas de
  // route "tous statuts confondus" (voir signalements.api.ts). OUVERT
  // par défaut : le statut le plus actionnable au chargement.
  const [filtreStatut, setFiltreStatut] = useState<StatutSignalement>("OUVERT");
  const [pendingIds, setPendingIds] = useState<Set<number>>(new Set());

  const requeteSignalements = useSignalementsByStatut(filtreStatut);
  const { data: signalements, isLoading, isLoadingError, error } = requeteSignalements;

  // Détection des signalements réellement nouveaux (id jamais vu avant),
  // pas juste "affiché pour la première fois" — un changement de filtre
  // ou un refetch classique ne doit pas déclencher l'animation d'arrivée.
  const seenIdsRef = useRef<Set<number> | null>(null);
  const currentIds = new Set((signalements ?? []).map(s => s.id));
  const newIds = seenIdsRef.current
    ? new Set([...currentIds].filter(id => !seenIdsRef.current!.has(id)))
    : new Set<number>();

  useEffect(() => {
    seenIdsRef.current = currentIds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signalements]);

  if (isLoading) {
    return <LoadingSpinner />;
  }

  const handleChangeStatut = async (id: number, statut: StatutSignalement): Promise<void> => {
    setPendingIds(prev => new Set(prev).add(id));
    try {
      await updateStatutSignalement(id, statut);
      toast.success("Statut du signalement mis à jour.");
      await queryClient.invalidateQueries({ queryKey: ["signalements"] });
    } catch (err) {
      const backendMessage = axios.isAxiosError<ApiError>(err) ? err.response?.data?.message : undefined;
      console.error("BIDIWS — Erreur changement statut signalement", backendMessage ?? err);
      toast.error(extractErrorMessage(err, "Le changement de statut a échoué, réessayez."));
    } finally {
      setPendingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const signalementsListe = [...(signalements ?? [])].sort((a, b) => b.id - a.id);
  const backendMessage = isLoadingError && axios.isAxiosError<ApiError>(error) ? error.response?.data?.message : undefined;

  return (
    <div>
      <div className="admin-signalements__header">
        <h1 className="admin-signalements__title">Signalements</h1>
        <p className="admin-signalements__subtitle">
          {isLoadingError
            ? "Nombre indisponible"
            : `${signalementsListe.length} signalement${signalementsListe.length > 1 ? "s" : ""} « ${AFFICHAGE_STATUT[filtreStatut].libelle} »`}
        </p>
      </div>

      <FilterGroup
        className="admin-signalements__filters"
        options={STATUTS.map(s => ({ value: s, label: AFFICHAGE_STATUT[s].libelle }))}
        value={filtreStatut}
        onChange={setFiltreStatut}
      />

      {isLoadingError ? (
        <EtatErreur
          message={backendMessage ?? "Impossible de charger les signalements."}
          onReessayer={() => reessayer(requeteSignalements)}
        />
      ) : signalementsListe.length === 0 ? (
        <div className="admin-signalements__empty">
          {`Aucun signalement avec le statut « ${AFFICHAGE_STATUT[filtreStatut].libelle} ».`}
        </div>
      ) : (
        <div className="admin-signalements__list">
          {signalementsListe.map((s, i) => (
            <SignalementCard
              key={s.id}
              signalement={s}
              index={i}
              isPending={pendingIds.has(s.id)}
              isNew={newIds.has(s.id)}
              onChangeStatut={handleChangeStatut}
            />
          ))}
        </div>
      )}
    </div>
  );
}
