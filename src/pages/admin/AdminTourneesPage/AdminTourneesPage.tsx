// ============================================================
// BIDIWS — AdminTourneesPage
// Fichier : src/pages/admin/AdminTourneesPage/AdminTourneesPage.tsx
// Planification d'une journée : tableau, création en fenêtre, arrêts et
// annulation depuis le menu de la ligne.
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useTournees } from "../../../hooks/useTournees";
import { useCamions } from "../../../hooks/useCamions";
import { useAdminUtilisateurs } from "../../../hooks/useAdminUtilisateurs";
import { useTypesCollecte } from "../../../hooks/useCalendrierCollecte";
import { useZones } from "../../../hooks/useZones";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { createTournee, annulerTournee } from "../../../api/tournee.api";
import { getArretsByTournee } from "../../../api/arrets.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { dateDuJourISO, formatDate } from "../../../utils/dates";
import { avancement } from "../../../utils/surveillance";
import { AFFICHAGE_STATUT } from "../../../utils/statuts";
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
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { Arret, Tournee } from "../../../types";
import { PanneauArretsTournee } from "./PanneauArretsTournee";
import "../../../components/pilotage/pilotage.css";

const STATUTS: Tournee["statut"][] = ["PLANIFIEE", "EN_COURS", "TERMINEE", "ANNULEE"];

/** date vide : aujourd'hui — une date mémorisée « du jour » vieillirait. */
const FILTRES = { date: "", statut: "" };

const resumeArrets = (requete: { data?: Arret[]; isLoadingError: boolean } | undefined) => {
  if (!requete?.data) {
    return <span className="pilotage__calme">{requete?.isLoadingError ? "Indisponible" : "Chargement…"}</span>;
  }
  const a = avancement(requete.data);
  return a.total === 0 ? "Aucun arrêt" : `${a.confirmes} sur ${a.total} confirmés`;
};

export default function AdminTourneesPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("admin-tournees", FILTRES);
  const date = filtres.date || dateDuJourISO();
  const requete = useTournees({ date });
  const tournees = requete.data ?? [];
  const visibles = tournees.filter((t) => !filtres.statut || t.statut === filtres.statut);

  const arrets = useQueries({
    queries: tournees.map((t) => ({
      queryKey: ["arrets", "tournee", t.id],
      queryFn: () => getArretsByTournee(t.id),
    })),
  });
  const arretsDe = (id: number) => arrets[tournees.findIndex((t) => t.id === id)];

  const [creation, setCreation] = useState(false);
  const [panneauId, setPanneauId] = useState<number | null>(null);
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());
  const ouverte = tournees.find((t) => t.id === panneauId);
  const jour = formatDate(date, undefined, "(date inconnue)");

  const apresCreation = async (tournee: Tournee): Promise<void> => {
    toast.success(`Tournée n° ${tournee.id} créée (${formatDate(tournee.dateTournee)}).`);
    setCreation(false);
    await queryClient.invalidateQueries({ queryKey: ["tournees"] });
    // La tournée créée doit apparaître : on affiche son jour, sans filtre qui la cacherait.
    filtrer({
      date: tournee.dateTournee === dateDuJourISO() ? "" : tournee.dateTournee,
      statut: filtres.statut === tournee.statut ? filtres.statut : "",
    });
  };

  const annuler = async (t: Tournee): Promise<void> => {
    const accord = await confirmer({
      titre: "Annuler cette tournée ?",
      message: `${t.typeCollecteLibelle} du ${formatDate(t.dateTournee, undefined, "(date inconnue)")}, ${t.chauffeurPrenom} ${t.chauffeurNom}. Elle ne pourra plus être démarrée.`,
      libelleAction: "Annuler la tournée",
      libelleRetour: "Retour",
    });
    if (!accord) return;
    setEnCours((avant) => new Set(avant).add(t.id));
    try {
      await annulerTournee(t.id);
      toast.success("Tournée annulée.");
      await queryClient.invalidateQueries({ queryKey: ["tournees"] });
    } catch (err) {
      console.error("BIDIWS — Erreur annulation tournée", err);
      toast.error(extractErrorMessage(err, "L'annulation de la tournée a échoué, réessayez."));
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(t.id);
        return apres;
      });
    }
  };

  return (
    <div className="pilotage">
      <PageHeader
        title="Planification des tournées"
        subtitle={`Journée du ${jour}`}
        actions={<Button onClick={() => setCreation(true)}>Créer une tournée</Button>}
      />

      <FilterBar shown={visibles.length} total={tournees.length} active={actifs} onReset={reinitialiser}>
        <Input label="Date" type="date" value={date}
          onChange={(e) => filtrer({ date: e.target.value === dateDuJourISO() ? "" : e.target.value })} />
        <Select label="Statut" placeholder="Tous"
          options={STATUTS.map((s) => ({ value: s, label: AFFICHAGE_STATUT[s].libelle }))}
          value={filtres.statut} onChange={(e) => filtrer({ statut: e.target.value })} />
      </FilterBar>

      {requete.isLoading ? (
        <LoadingState layout="page" label="Chargement des tournées…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger les tournées." onRetry={() => reessayer(requete)} />
      ) : tournees.length === 0 ? (
        <EmptyState title={`Aucune tournée le ${jour}.`} />
      ) : (
        <>
          {arrets.some((q) => q.isLoadingError) && (
            <ErrorState
              message="Les arrêts de certaines tournées n'ont pas pu être chargés."
              onRetry={() => reessayer(...arrets)}
            />
          )}
          {visibles.length === 0 ? (
            <EmptyState title="Aucune tournée avec ce statut ce jour-là." />
          ) : (
            <DataTable
              label="Tournées"
              rows={visibles}
              rowKey={(t) => t.id}
              columns={[
                {
                  key: "tournee",
                  header: "Tournée",
                  cell: (t) => (
                    <>
                      {t.typeCollecteLibelle}
                      <span className="pilotage__second">{t.zoneNom ?? "Sans zone"}</span>
                    </>
                  ),
                },
                {
                  key: "equipe",
                  header: "Équipe",
                  cell: (t) => (
                    <>
                      {t.chauffeurPrenom} {t.chauffeurNom}
                      <span className="pilotage__second">{t.camionImmatriculation}</span>
                    </>
                  ),
                },
                { key: "arrets", header: "Arrêts", cell: (t) => resumeArrets(arretsDe(t.id)) },
                { key: "statut", header: "Statut", cell: (t) => <StatutBadge statut={t.statut} /> },
              ]}
              actions={(t) => (
                <ActionMenu
                  label={`Actions pour la tournée n° ${t.id}, ${t.typeCollecteLibelle}, ${t.camionImmatriculation}`}
                  busy={enCours.has(t.id)}
                  items={[
                    { label: "Gérer les arrêts", onSelect: () => setPanneauId(t.id) },
                    ...(t.statut === "PLANIFIEE"
                      ? [{ label: "Annuler la tournée", tone: "danger" as const, onSelect: () => void annuler(t) }]
                      : []),
                  ]}
                />
              )}
            />
          )}
        </>
      )}

      {creation && <ModaleTournee onCree={apresCreation} onClose={() => setCreation(false)} />}
      {ouverte && <PanneauArretsTournee tournee={ouverte} onClose={() => setPanneauId(null)} />}
    </div>
  );
}

// ─────────────────────────────────────────
// CRÉATION
// ─────────────────────────────────────────

function ModaleTournee({
  onCree, onClose,
}: {
  onCree: (tournee: Tournee) => Promise<void>;
  onClose: () => void;
}) {
  const requeteTypes = useTypesCollecte();
  const requeteCamions = useCamions();
  const requeteUtilisateurs = useAdminUtilisateurs();
  const requeteZones = useZones();
  const requetes = [requeteTypes, requeteCamions, requeteUtilisateurs, requeteZones];

  const types = requeteTypes.data ?? [];
  const camions = requeteCamions.data ?? [];
  const chauffeurs = (requeteUtilisateurs.data ?? []).filter((u) => u.role === "CHAUFFEUR");

  const [valeurs, setValeurs] = useState(() => ({
    dateTournee: dateDuJourISO(), typeCollecteId: "", camionId: "", chauffeurId: "", zoneId: "",
  }));
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const changer = (partiel: Partial<typeof valeurs>) => setValeurs((avant) => ({ ...avant, ...partiel }));

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    const { dateTournee, typeCollecteId, camionId, chauffeurId, zoneId } = valeurs;
    if (!dateTournee || !typeCollecteId || !camionId || !chauffeurId) {
      setErreur("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    setEnvoi(true);
    try {
      const tournee = await createTournee({
        dateTournee,
        typeCollecteId: Number(typeCollecteId),
        camionId: Number(camionId),
        chauffeurId: Number(chauffeurId),
        zoneId: zoneId ? Number(zoneId) : undefined,
      });
      await onCree(tournee);
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de la création de la tournée."));
      setEnvoi(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Créer une tournée" maxWidth={600}>
      {requetes.some((q) => q.isLoading) ? (
        <LoadingState label="Chargement du formulaire…" />
      ) : requetes.some((q) => q.isLoadingError) ? (
        <ErrorState message="Impossible de charger les données du formulaire." onRetry={() => reessayer(...requetes)} />
      ) : chauffeurs.length === 0 || camions.length === 0 || types.length === 0 ? (
        <EmptyState title="Il manque au moins un chauffeur, un camion ou un type de collecte pour créer une tournée." />
      ) : (
        <form className="pilotage-form" onSubmit={soumettre} noValidate>
          {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
          <div className="pilotage-form__grille">
            <Input label="Date" type="date" required value={valeurs.dateTournee}
              onChange={(e) => changer({ dateTournee: e.target.value })} />
            <Select label="Type de collecte" required placeholder="Sélectionner..."
              options={types.map((t) => ({ value: String(t.id), label: t.libelle }))}
              value={valeurs.typeCollecteId} onChange={(e) => changer({ typeCollecteId: e.target.value })} />
            <Select label="Camion" required placeholder="Sélectionner..."
              options={camions.map((c) => ({
                value: String(c.id),
                label: `${c.immatriculation}${c.modele ? ` — ${c.modele}` : ""}`,
              }))}
              value={valeurs.camionId} onChange={(e) => changer({ camionId: e.target.value })} />
            <Select label="Chauffeur" required placeholder="Sélectionner..."
              options={chauffeurs.map((u) => ({ value: String(u.id), label: `${u.prenom} ${u.nom}` }))}
              value={valeurs.chauffeurId} onChange={(e) => changer({ chauffeurId: e.target.value })} />
            <Select label="Zone (optionnel)" placeholder="Aucune"
              options={(requeteZones.data ?? []).map((z) => ({
                value: String(z.id),
                label: `${z.nom}${z.villeNom ? ` (${z.villeNom})` : ""}`,
              }))}
              value={valeurs.zoneId} onChange={(e) => changer({ zoneId: e.target.value })} />
          </div>
          <div className="pilotage-form__boutons">
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={envoi}>Créer la tournée</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
