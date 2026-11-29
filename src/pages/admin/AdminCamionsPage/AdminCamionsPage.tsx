// ============================================================
// BIDIWS — AdminCamionsPage
// Fichier : src/pages/admin/AdminCamionsPage/AdminCamionsPage.tsx
// Parc de camions : tableau, création et modification en fenêtre,
// désactivation depuis le menu de la ligne. villeId est obligatoire
// (CamionRequestDto, @NotNull).
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCamions } from "../../../hooks/useCamions";
import { useVilles } from "../../../hooks/useVilles";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { createCamion, updateCamion, desactiverCamion, type CamionRequest } from "../../../api/camions.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { contient } from "../../../utils/recherche";
import { reessayer } from "../../../utils/reessayer";
import { ActionMenu } from "../../../components/ui/ActionMenu/ActionMenu";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { Checkbox } from "../../../components/ui/Checkbox/Checkbox";
import { DataTable } from "../../../components/ui/DataTable/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterBar } from "../../../components/ui/FilterBar/FilterBar";
import { Input } from "../../../components/ui/Input/Input";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { Select } from "../../../components/ui/Select/Select";
import { ActifBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { Camion } from "../../../types";
import "../../../components/pilotage/pilotage.css";

// ─────────────────────────────────────────
// FORMULAIRE (création et modification)
// ─────────────────────────────────────────

const valeursDe = (c?: Camion) => ({
  immatriculation: c?.immatriculation ?? "",
  modele: c?.modele ?? "",
  typeBenne: c?.typeBenne ?? "",
  capaciteTonnes: c?.capaciteTonnes != null ? String(c.capaciteTonnes) : "",
  villeId: c?.villeId !== undefined ? String(c.villeId) : "",
  gpsActif: c?.gpsActif ?? false,
  capteurBenne: c?.capteurBenne ?? false,
});

function ModaleCamion({
  camion, onEnregistrer, onClose,
}: {
  camion?: Camion;
  onEnregistrer: (data: CamionRequest) => Promise<void>;
  onClose: () => void;
}) {
  const requeteVilles = useVilles();
  const [valeurs, setValeurs] = useState(() => valeursDe(camion));
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const changer = <K extends keyof typeof valeurs>(cle: K, valeur: (typeof valeurs)[K]) =>
    setValeurs((avant) => ({ ...avant, [cle]: valeur }));

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!valeurs.immatriculation.trim()) {
      setErreur("L'immatriculation est obligatoire.");
      return;
    }
    if (!valeurs.villeId) {
      setErreur("La ville est obligatoire.");
      return;
    }
    setEnvoi(true);
    try {
      await onEnregistrer({
        immatriculation: valeurs.immatriculation.trim(),
        modele: valeurs.modele.trim() || undefined,
        typeBenne: valeurs.typeBenne.trim() || undefined,
        capaciteTonnes: valeurs.capaciteTonnes ? Number(valeurs.capaciteTonnes) : undefined,
        gpsActif: valeurs.gpsActif,
        capteurBenne: valeurs.capteurBenne,
        villeId: Number(valeurs.villeId),
      });
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de l'enregistrement du camion."));
      setEnvoi(false);
    }
  };

  return (
    <Modal onClose={onClose} title={camion ? `Modifier ${camion.immatriculation}` : "Ajouter un camion"} maxWidth={600}>
      <form className="pilotage-form" onSubmit={soumettre} noValidate>
        {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
        {requeteVilles.isLoadingError && (
          <ErrorState message="Impossible de charger les villes." onRetry={() => reessayer(requeteVilles)} />
        )}
        <div className="pilotage-form__grille">
          <Input label="Immatriculation" required placeholder="AB-123-CD"
            value={valeurs.immatriculation} onChange={(e) => changer("immatriculation", e.target.value)} />
          <Select label="Ville" required placeholder="Sélectionner..."
            options={(requeteVilles.data ?? []).map((v) => ({ value: String(v.id), label: v.nom }))}
            value={valeurs.villeId} disabled={requeteVilles.isLoading}
            onChange={(e) => changer("villeId", e.target.value)} />
          <Input label="Modèle (optionnel)" value={valeurs.modele}
            onChange={(e) => changer("modele", e.target.value)} />
          <Input label="Type de benne (optionnel)" value={valeurs.typeBenne}
            onChange={(e) => changer("typeBenne", e.target.value)} />
          <Input label="Capacité (tonnes, optionnel)" type="number" min="0" step="0.1"
            value={valeurs.capaciteTonnes} onChange={(e) => changer("capaciteTonnes", e.target.value)} />
        </div>
        <Checkbox label="GPS actif" checked={valeurs.gpsActif}
          onChange={(e) => changer("gpsActif", e.target.checked)} />
        <Checkbox label="Capteur de benne" checked={valeurs.capteurBenne}
          onChange={(e) => changer("capteurBenne", e.target.checked)} />
        <div className="pilotage-form__boutons">
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={envoi}>{camion ? "Enregistrer les modifications" : "Créer le camion"}</Button>
        </div>
      </form>
    </Modal>
  );
}

// ─────────────────────────────────────────
// PAGE
// ─────────────────────────────────────────

const FILTRES = { recherche: "", etat: "" };

export default function AdminCamionsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const requete = useCamions();
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("admin-camions", FILTRES);
  /** "nouveau", l'identifiant du camion modifié, ou rien. */
  const [fenetre, setFenetre] = useState<"nouveau" | number | null>(null);
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());

  const camions = [...(requete.data ?? [])].sort((a, b) => b.id - a.id);
  const visibles = camions.filter((c) =>
    contient([c.immatriculation, c.modele, c.typeBenne, c.villeNom], filtres.recherche) &&
    (filtres.etat === "" || (filtres.etat === "actif") === c.actif));
  const modifie = camions.find((c) => c.id === fenetre);

  const enregistrer = async (data: CamionRequest): Promise<void> => {
    if (modifie) await updateCamion(modifie.id, data);
    else await createCamion(data);
    toast.success(modifie ? "Camion mis à jour." : "Camion créé.");
    setFenetre(null);
    await queryClient.invalidateQueries({ queryKey: ["camions"] });
  };

  const desactiver = async (camion: Camion): Promise<void> => {
    const accord = await confirmer({
      titre: `Désactiver le camion ${camion.immatriculation} ?`,
      message: "L'application ne permet pas de le réactiver ensuite.",
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    setEnCours((avant) => new Set(avant).add(camion.id));
    try {
      await desactiverCamion(camion.id);
      toast.success("Camion désactivé.");
      await queryClient.invalidateQueries({ queryKey: ["camions"] });
    } catch (err) {
      console.error("BIDIWS — Erreur désactivation camion", err);
      toast.error(extractErrorMessage(err, "La désactivation du camion a échoué, réessayez."));
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(camion.id);
        return apres;
      });
    }
  };

  return (
    <div className="pilotage">
      <PageHeader title="Camions" actions={<Button onClick={() => setFenetre("nouveau")}>Ajouter un camion</Button>} />

      {requete.isLoading ? (
        <LoadingState layout="page" label="Chargement des camions…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger les camions." onRetry={() => reessayer(requete)} />
      ) : camions.length === 0 ? (
        <EmptyState title="Aucun camion enregistré." />
      ) : (
        <>
          <FilterBar shown={visibles.length} total={camions.length} active={actifs} onReset={reinitialiser}>
            <Input label="Rechercher" type="search" placeholder="Immatriculation, modèle, ville"
              value={filtres.recherche} onChange={(e) => filtrer({ recherche: e.target.value })} />
            <Select label="État" placeholder="Tous"
              options={[{ value: "actif", label: "Actifs" }, { value: "inactif", label: "Inactifs" }]}
              value={filtres.etat} onChange={(e) => filtrer({ etat: e.target.value })} />
          </FilterBar>

          {visibles.length === 0 ? (
            <EmptyState title="Aucun camion ne correspond à ces filtres." />
          ) : (
            <DataTable
              label="Camions"
              rows={visibles}
              rowKey={(c) => c.id}
              columns={[
                {
                  key: "immatriculation",
                  header: "Immatriculation",
                  cell: (c) => (
                    <>
                      {c.immatriculation}
                      <span className="pilotage__second">
                        {[c.modele, c.typeBenne, c.capaciteTonnes != null && `${c.capaciteTonnes} t`]
                          .filter(Boolean).join(" · ") || "Modèle non renseigné"}
                      </span>
                    </>
                  ),
                },
                { key: "ville", header: "Ville", cell: (c) => c.villeNom ?? "Non renseignée" },
                {
                  key: "equipement",
                  header: "Équipement",
                  cell: (c) => !c.gpsActif && !c.capteurBenne ? <span className="pilotage__calme">Aucun</span> : (
                    <span className="pilotage__badges">
                      {c.gpsActif && <Badge variant="info">GPS</Badge>}
                      {c.capteurBenne && <Badge variant="info">Capteur</Badge>}
                    </span>
                  ),
                },
                { key: "etat", header: "État", cell: (c) => <ActifBadge actif={c.actif} /> },
              ]}
              actions={(c) => (
                <ActionMenu
                  label={`Actions pour ${c.immatriculation}`}
                  busy={enCours.has(c.id)}
                  items={[
                    { label: "Modifier", onSelect: () => setFenetre(c.id) },
                    ...(c.actif
                      ? [{ label: "Désactiver", tone: "danger" as const, onSelect: () => void desactiver(c) }]
                      : []),
                  ]}
                />
              )}
            />
          )}
        </>
      )}

      {fenetre !== null && (fenetre === "nouveau" || modifie) && (
        <ModaleCamion camion={modifie} onEnregistrer={enregistrer} onClose={() => setFenetre(null)} />
      )}
    </div>
  );
}
