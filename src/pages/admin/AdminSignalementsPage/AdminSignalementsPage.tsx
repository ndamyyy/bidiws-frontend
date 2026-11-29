// ============================================================
// BIDIWS — AdminSignalementsPage
// Fichier : src/pages/admin/AdminSignalementsPage/AdminSignalementsPage.tsx
// File de traitement : le statut est un paramètre obligatoire de la
// requête (pas de liste « tous statuts » côté backend). Le plus ancien
// d'abord : c'est lui qui attend depuis le plus longtemps.
// ============================================================

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSignalementsByStatut } from "../../../hooks/useSignalements";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { updateStatutSignalement } from "../../../api/signalements.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { AFFICHAGE_STATUT } from "../../../utils/statuts";
import { formatDateHeure } from "../../../utils/dates";
import { contient } from "../../../utils/recherche";
import { reessayer } from "../../../utils/reessayer";
import { ActionMenu } from "../../../components/ui/ActionMenu/ActionMenu";
import { DataTable } from "../../../components/ui/DataTable/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterBar } from "../../../components/ui/FilterBar/FilterBar";
import { FilterGroup } from "../../../components/ui/FilterGroup/FilterGroup";
import { Input } from "../../../components/ui/Input/Input";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { Signalement, StatutSignalement } from "../../../types";
import "./AdminSignalementsPage.css";
import "../../../components/pilotage/pilotage.css";

const TYPE_LABEL: Record<string, string> = {
  BAC_PLEIN: "Bac plein",
  DEPOT_SAUVAGE: "Dépôt sauvage",
  BAC_ENDOMMAGE: "Bac endommagé",
  BAC_NON_RENTRE: "Bac non rentré",
  AUTRE: "Autre",
};

const STATUTS: StatutSignalement[] = ["OUVERT", "EN_TRAITEMENT", "RESOLU", "CLOS"];

const ACTIONS: Record<StatutSignalement, string> = {
  OUVERT: "Rouvrir",
  EN_TRAITEMENT: "Passer en traitement",
  RESOLU: "Marquer résolu",
  CLOS: "Clore",
};

const typeDe = (s: Signalement): string => TYPE_LABEL[s.type] ?? s.type;
const auteurDe = (s: Signalement): string =>
  [s.auteurPrenom, s.auteurNom].filter(Boolean).join(" ") || "Auteur inconnu";
const residenceDe = (s: Signalement): string => s.residenceNom ?? "Résidence non précisée";

// Statut ouvert par défaut : le plus actionnable.
const FILTRES = { statut: "OUVERT", recherche: "" };

export default function AdminSignalementsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("admin-signalements", FILTRES);
  const statut = STATUTS.find((s) => s === filtres.statut) ?? "OUVERT";
  const requete = useSignalementsByStatut(statut);
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());
  const [detailId, setDetailId] = useState<number | null>(null);

  const signalements = [...(requete.data ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const visibles = signalements.filter((s) =>
    contient([typeDe(s), residenceDe(s), auteurDe(s), s.description], filtres.recherche));
  const detail = signalements.find((s) => s.id === detailId);

  const changerStatut = async (id: number, nouveau: StatutSignalement): Promise<void> => {
    setEnCours((avant) => new Set(avant).add(id));
    try {
      await updateStatutSignalement(id, nouveau);
      toast.success("Statut du signalement mis à jour.");
      await queryClient.invalidateQueries({ queryKey: ["signalements"] });
    } catch (err) {
      console.error("BIDIWS — Erreur changement statut signalement", err);
      toast.error(extractErrorMessage(err, "Le changement de statut a échoué, réessayez."));
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(id);
        return apres;
      });
    }
  };

  const menu = (s: Signalement) => (
    <ActionMenu
      label={`Actions : ${typeDe(s)}, ${residenceDe(s)} (n° ${s.id})`}
      busy={enCours.has(s.id)}
      items={[
        { label: "Voir le détail", onSelect: () => setDetailId(s.id) },
        ...STATUTS.filter((x) => x !== s.statut).map((x) => ({
          label: ACTIONS[x],
          onSelect: () => void changerStatut(s.id, x),
        })),
      ]}
    />
  );

  return (
    <div className="pilotage">
      <PageHeader title="Signalements" subtitle="Du plus ancien au plus récent" />

      <FilterBar
        shown={visibles.length}
        total={signalements.length}
        active={actifs}
        onReset={reinitialiser}
      >
        <FilterGroup<StatutSignalement>
          options={STATUTS.map((s) => ({ value: s, label: AFFICHAGE_STATUT[s].libelle }))}
          value={statut}
          onChange={(s) => filtrer({ statut: s })}
        />
        <Input label="Rechercher" type="search" placeholder="Résidence, auteur, description"
          value={filtres.recherche} onChange={(e) => filtrer({ recherche: e.target.value })} />
      </FilterBar>

      {requete.isLoading ? (
        <LoadingState layout="page" label="Chargement des signalements…" />
      ) : requete.isLoadingError ? (
        <ErrorState
          message={extractErrorMessage(requete.error, "Impossible de charger les signalements.")}
          onRetry={() => reessayer(requete)}
        />
      ) : signalements.length === 0 ? (
        <EmptyState title={`Aucun signalement avec le statut « ${AFFICHAGE_STATUT[statut].libelle} ».`} />
      ) : visibles.length === 0 ? (
        <EmptyState title="Aucun signalement ne correspond à cette recherche." />
      ) : (
        <DataTable
          label="Signalements"
          rows={visibles}
          rowKey={(s) => s.id}
          columns={[
            {
              key: "signalement",
              header: "Signalement",
              cell: (s) => (
                <>
                  {typeDe(s)}
                  {s.description && <span className="pilotage__second signalements__extrait">{s.description}</span>}
                </>
              ),
            },
            {
              key: "residence",
              header: "Résidence",
              cell: (s) => (
                <>
                  {residenceDe(s)}
                  <span className="pilotage__second">{auteurDe(s)}</span>
                </>
              ),
            },
            {
              key: "date",
              header: "Reçu le",
              cell: (s) => formatDateHeure(s.createdAt, undefined, "Date inconnue"),
            },
            { key: "statut", header: "Statut", cell: (s) => <StatutBadge statut={s.statut} /> },
          ]}
          actions={menu}
        />
      )}

      {detail && (
        <Modal onClose={() => setDetailId(null)} title={`${typeDe(detail)} — ${residenceDe(detail)}`} maxWidth={600}>
          <div className="pilotage-form">
            <p className="pilotage-form__note">
              {auteurDe(detail)} · {formatDateHeure(detail.createdAt, undefined, "Date inconnue")}
            </p>
            <p className="signalements__description">{detail.description || "Aucune description."}</p>
            {detail.photoUrl && (
              <img className="signalements__photo" src={detail.photoUrl} alt="Photo jointe au signalement" />
            )}
            <div><StatutBadge statut={detail.statut} /></div>
          </div>
        </Modal>
      )}
    </div>
  );
}
