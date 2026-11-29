// ============================================================
// BIDIWS — AdminAffectationsPage
// Fichier : src/pages/admin/AdminAffectationsPage/AdminAffectationsPage.tsx
// Affectations chauffeur-camion actives : une requête par camion (pas de
// liste globale côté backend).
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useCamions } from "../../../hooks/useCamions";
import { useAdminUtilisateurs } from "../../../hooks/useAdminUtilisateurs";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { getAffectationsByCamion, affecterChauffeurCamion, terminerAffectation } from "../../../api/chauffeur-camions.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { dateDuJourISO, formatDate } from "../../../utils/dates";
import { contient } from "../../../utils/recherche";
import { reessayer } from "../../../utils/reessayer";
import { ActionMenu } from "../../../components/ui/ActionMenu/ActionMenu";
import { Button } from "../../../components/ui/Button/Button";
import { DataTable } from "../../../components/ui/DataTable/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterBar } from "../../../components/ui/FilterBar/FilterBar";
import { Input } from "../../../components/ui/Input/Input";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { Select } from "../../../components/ui/Select/Select";
import type { ChauffeurCamion } from "../../../types";
import "../../../components/pilotage/pilotage.css";

const FILTRES = { recherche: "" };
const cleDe = (a: ChauffeurCamion): string => `${a.chauffeurId}-${a.camionId}`;

export default function AdminAffectationsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const requeteCamions = useCamions();
  const requeteUtilisateurs = useAdminUtilisateurs();
  const camions = requeteCamions.data ?? [];
  const chauffeurs = (requeteUtilisateurs.data ?? []).filter((u) => u.role === "CHAUFFEUR" && u.actif);

  const requetes = useQueries({
    queries: camions.map((c) => ({
      queryKey: ["chauffeur-camions", "camion", c.id],
      queryFn: () => getAffectationsByCamion(c.id),
    })),
  });

  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("admin-affectations", FILTRES);
  const [creation, setCreation] = useState(false);
  const [enCours, setEnCours] = useState<ReadonlySet<string>>(new Set());

  const affectations = requetes.flatMap((q) => q.data ?? []).filter((a) => !a.dateFin);
  const visibles = affectations.filter((a) =>
    contient([a.chauffeurPrenom, a.chauffeurNom, a.camionImmatriculation], filtres.recherche));
  const chargement = requeteCamions.isLoading || requeteUtilisateurs.isLoading || requetes.some((q) => q.isLoading);
  const incomplet = requetes.some((q) => q.isLoadingError);

  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["chauffeur-camions"] });

  const terminer = async (a: ChauffeurCamion): Promise<void> => {
    const accord = await confirmer({
      titre: "Terminer cette affectation ?",
      message: `${a.chauffeurPrenom} ${a.chauffeurNom} ne sera plus affecté au camion ${a.camionImmatriculation} ; la date de fin enregistrée sera aujourd'hui.`,
      libelleAction: "Terminer l'affectation",
    });
    if (!accord) return;
    setEnCours((avant) => new Set(avant).add(cleDe(a)));
    try {
      await terminerAffectation(a.chauffeurId, a.camionId);
      toast.success("Affectation terminée.");
      await rafraichir();
    } catch (err) {
      console.error("BIDIWS — Erreur fin d'affectation", err);
      toast.error(extractErrorMessage(err, "La fin d'affectation a échoué, réessayez."));
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(cleDe(a));
        return apres;
      });
    }
  };

  const enEchec = requeteCamions.isLoadingError || requeteUtilisateurs.isLoadingError;

  return (
    <div className="pilotage">
      <PageHeader
        title="Affectations"
        subtitle="Chauffeurs affectés à un camion"
        actions={!chargement && !enEchec && <Button onClick={() => setCreation(true)}>Affecter un chauffeur</Button>}
      />

      {chargement ? (
        <LoadingState layout="page" label="Chargement des affectations…" />
      ) : enEchec ? (
        <ErrorState
          message="Impossible de charger les camions ou les chauffeurs."
          onRetry={() => reessayer(requeteCamions, requeteUtilisateurs)}
        />
      ) : (
        <>
          {incomplet && (
            <ErrorState
              message="Certaines affectations n'ont pas pu être chargées : la liste est incomplète."
              onRetry={() => reessayer(...requetes)}
            />
          )}
          {affectations.length === 0 ? (
            !incomplet && <EmptyState title="Aucune affectation active." />
          ) : (
            <>
              <FilterBar shown={visibles.length} total={affectations.length} active={actifs} onReset={reinitialiser}>
                <Input label="Rechercher" type="search" placeholder="Chauffeur ou immatriculation"
                  value={filtres.recherche} onChange={(e) => filtrer({ recherche: e.target.value })} />
              </FilterBar>
              {visibles.length === 0 ? (
                <EmptyState title="Aucune affectation ne correspond à cette recherche." />
              ) : (
                <DataTable
                  label="Affectations actives"
                  rows={visibles}
                  rowKey={cleDe}
                  columns={[
                    { key: "chauffeur", header: "Chauffeur", cell: (a) => `${a.chauffeurPrenom} ${a.chauffeurNom}` },
                    { key: "camion", header: "Camion", cell: (a) => a.camionImmatriculation },
                    { key: "depuis", header: "Depuis le", cell: (a) => formatDate(a.dateDebut, undefined, "Date inconnue") },
                  ]}
                  actions={(a) => (
                    <ActionMenu
                      label={`Actions pour ${a.chauffeurPrenom} ${a.chauffeurNom} et ${a.camionImmatriculation}`}
                      busy={enCours.has(cleDe(a))}
                      items={[{ label: "Terminer l'affectation", tone: "danger", onSelect: () => void terminer(a) }]}
                    />
                  )}
                />
              )}
            </>
          )}
        </>
      )}

      {creation && (
        <ModaleAffectation
          chauffeurs={chauffeurs.map((u) => ({ value: String(u.id), label: `${u.prenom} ${u.nom}` }))}
          camions={camions.map((c) => ({ value: String(c.id), label: c.immatriculation }))}
          onCree={async () => {
            toast.success("Chauffeur affecté au camion.");
            setCreation(false);
            await rafraichir();
          }}
          onClose={() => setCreation(false)}
        />
      )}
    </div>
  );
}

function ModaleAffectation({
  chauffeurs, camions, onCree, onClose,
}: {
  chauffeurs: { value: string; label: string }[];
  camions: { value: string; label: string }[];
  onCree: () => Promise<void>;
  onClose: () => void;
}) {
  const [chauffeurId, setChauffeurId] = useState("");
  const [camionId, setCamionId] = useState("");
  const [dateDebut, setDateDebut] = useState(() => dateDuJourISO());
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!chauffeurId || !camionId || !dateDebut) {
      setErreur("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    setEnvoi(true);
    try {
      await affecterChauffeurCamion({ chauffeurId: Number(chauffeurId), camionId: Number(camionId), dateDebut });
      await onCree();
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de l'affectation."));
      setEnvoi(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Affecter un chauffeur">
      {chauffeurs.length === 0 || camions.length === 0 ? (
        <EmptyState title="Il manque au moins un chauffeur actif ou un camion pour créer une affectation." />
      ) : (
        <form className="pilotage-form" onSubmit={soumettre} noValidate>
          {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
          <Select label="Chauffeur" required placeholder="Sélectionner..." options={chauffeurs}
            value={chauffeurId} onChange={(e) => setChauffeurId(e.target.value)} />
          <Select label="Camion" required placeholder="Sélectionner..." options={camions}
            value={camionId} onChange={(e) => setCamionId(e.target.value)} />
          <Input label="Date de début" type="date" required value={dateDebut}
            onChange={(e) => setDateDebut(e.target.value)} />
          <div className="pilotage-form__boutons">
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={envoi}>Affecter</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
