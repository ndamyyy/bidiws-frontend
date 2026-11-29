// ============================================================
// BIDIWS — AdminUsersPage
// Fichier : src/pages/admin/AdminUsersPage/AdminUsersPage.tsx
// Comptes : tableau filtrable, actions de chaque compte dans son menu.
// ============================================================

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAdminUtilisateurs } from "../../../hooks/useAdminUtilisateurs";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { activerUtilisateur, desactiverUtilisateur } from "../../../api/admin-utilisateurs.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { contient } from "../../../utils/recherche";
import { reessayer } from "../../../utils/reessayer";
import { ActionMenu, type ActionMenuItem } from "../../../components/ui/ActionMenu/ActionMenu";
import { Button } from "../../../components/ui/Button/Button";
import { DataTable } from "../../../components/ui/DataTable/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterBar } from "../../../components/ui/FilterBar/FilterBar";
import { Input } from "../../../components/ui/Input/Input";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { Select } from "../../../components/ui/Select/Select";
import { ActifBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { Utilisateur } from "../../../types";
import { ModaleMotDePasse, ModaleNouvelUtilisateur, ModaleResidence, ModaleRole } from "./ModalesUtilisateur";
import { ROLE_LABEL, ROLES } from "./roles";
import "./AdminUsersPage.css";
import "../../../components/pilotage/pilotage.css";

const FILTRES = { recherche: "", role: "", etat: "" };

type Fenetre =
  | { sorte: "creation" }
  | { sorte: "role" | "motDePasse" | "residence"; id: number }
  | null;

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const requete = useAdminUtilisateurs();
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("admin-utilisateurs", FILTRES);
  const [fenetre, setFenetre] = useState<Fenetre>(null);
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());

  const utilisateurs = [...(requete.data ?? [])]
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr") || a.prenom.localeCompare(b.prenom, "fr"));
  const visibles = utilisateurs.filter((u) =>
    contient([u.prenom, u.nom, u.email, u.telephone], filtres.recherche) &&
    (!filtres.role || u.role === filtres.role) &&
    (!filtres.etat || (filtres.etat === "actif") === u.actif));
  const cible = fenetre && fenetre.sorte !== "creation"
    ? utilisateurs.find((u) => u.id === fenetre.id)
    : undefined;

  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["admin-utilisateurs"] });
  const fermer = () => setFenetre(null);

  const basculer = async (u: Utilisateur): Promise<void> => {
    // Seule la désactivation est sensible ; la réactivation est directe.
    if (u.actif) {
      const accord = await confirmer({
        titre: `Désactiver ${u.prenom} ${u.nom} ?`,
        message: "Cette personne ne pourra plus utiliser l'application. Vous pourrez réactiver son compte.",
        libelleAction: "Désactiver",
      });
      if (!accord) return;
    }
    setEnCours((avant) => new Set(avant).add(u.id));
    try {
      if (u.actif) await desactiverUtilisateur(u.id);
      else await activerUtilisateur(u.id);
      toast.success(u.actif ? "Compte désactivé." : "Compte réactivé.");
      await rafraichir();
    } catch (err) {
      console.error("BIDIWS — Erreur changement statut utilisateur", err);
      toast.error(extractErrorMessage(err, "Le changement de statut a échoué, réessayez."));
    } finally {
      setEnCours((avant) => {
        const apres = new Set(avant);
        apres.delete(u.id);
        return apres;
      });
    }
  };

  const actionsDe = (u: Utilisateur): ActionMenuItem[] => [
    { label: "Changer le rôle", onSelect: () => setFenetre({ sorte: "role", id: u.id }) },
    { label: "Réinitialiser le mot de passe", onSelect: () => setFenetre({ sorte: "motDePasse", id: u.id }) },
    ...(u.role === "HABITANT"
      ? [{ label: "Changer la résidence", onSelect: () => setFenetre({ sorte: "residence", id: u.id }) }]
      : []),
    u.actif
      ? { label: "Désactiver", tone: "danger", onSelect: () => void basculer(u) }
      : { label: "Réactiver", onSelect: () => void basculer(u) },
  ];

  return (
    <div className="pilotage">
      <PageHeader
        title="Utilisateurs"
        actions={<Button onClick={() => setFenetre({ sorte: "creation" })}>Ajouter un utilisateur</Button>}
      />

      {requete.isLoading ? (
        <LoadingState layout="page" label="Chargement des utilisateurs…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger les utilisateurs." onRetry={() => reessayer(requete)} />
      ) : utilisateurs.length === 0 ? (
        <EmptyState title="Aucun utilisateur enregistré." />
      ) : (
        <>
          <FilterBar shown={visibles.length} total={utilisateurs.length} active={actifs} onReset={reinitialiser}>
            <Input label="Rechercher" type="search" placeholder="Nom, email, téléphone"
              value={filtres.recherche} onChange={(e) => filtrer({ recherche: e.target.value })} />
            <Select label="Rôle" placeholder="Tous"
              options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
              value={filtres.role} onChange={(e) => filtrer({ role: e.target.value })} />
            <Select label="État" placeholder="Tous"
              options={[{ value: "actif", label: "Actifs" }, { value: "inactif", label: "Inactifs" }]}
              value={filtres.etat} onChange={(e) => filtrer({ etat: e.target.value })} />
          </FilterBar>

          {visibles.length === 0 ? (
            <EmptyState title="Aucun utilisateur ne correspond à ces filtres." />
          ) : (
            <DataTable
              label="Utilisateurs"
              rows={visibles}
              rowKey={(u) => u.id}
              columns={[
                {
                  key: "personne",
                  header: "Personne",
                  cell: (u) => (
                    <>
                      {u.prenom} {u.nom}
                      <span className="pilotage__second utilisateurs__email">{u.email}</span>
                    </>
                  ),
                },
                { key: "role", header: "Rôle", cell: (u) => ROLE_LABEL[u.role] ?? u.role },
                { key: "etat", header: "État", cell: (u) => <ActifBadge actif={u.actif} /> },
              ]}
              actions={(u) => (
                <ActionMenu
                  label={`Actions pour ${u.prenom} ${u.nom}`}
                  busy={enCours.has(u.id)}
                  items={actionsDe(u)}
                />
              )}
            />
          )}
        </>
      )}

      {fenetre?.sorte === "creation" && (
        <ModaleNouvelUtilisateur
          onClose={fermer}
          onTermine={async (villeEchouee) => {
            if (villeEchouee) {
              toast.error("Compte créé, mais sa ville n'a pas été enregistrée : définissez-la avec « Changer le rôle ».");
            } else {
              toast.success("Compte créé.");
            }
            fermer();
            await rafraichir();
          }}
        />
      )}
      {cible && fenetre?.sorte === "role" && (
        <ModaleRole
          utilisateur={cible}
          onClose={fermer}
          onPartiel={rafraichir}
          onEnregistre={async () => {
            toast.success("Compte mis à jour.");
            fermer();
            await rafraichir();
          }}
        />
      )}
      {cible && fenetre?.sorte === "motDePasse" && <ModaleMotDePasse utilisateur={cible} onClose={fermer} />}
      {cible && fenetre?.sorte === "residence" && (
        <ModaleResidence
          utilisateur={cible}
          onClose={fermer}
          onEnregistre={() => {
            toast.success("Résidence mise à jour.");
            fermer();
          }}
        />
      )}
    </div>
  );
}
