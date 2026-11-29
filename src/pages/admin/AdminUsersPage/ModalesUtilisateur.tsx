// ============================================================
// BIDIWS — Fenêtres de la page Utilisateurs
// Fichier : src/pages/admin/AdminUsersPage/ModalesUtilisateur.tsx
// Une fenêtre par tâche : créer, changer le rôle, réinitialiser le mot de
// passe, changer la résidence d'un habitant.
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useVilles } from "../../../hooks/useVilles";
import { useResidences, useResidencesHabitant } from "../../../hooks/useResidences";
import {
  createUtilisateurAdmin,
  changerVilleUtilisateur,
  changerRoleUtilisateur,
  resetMotDePasseUtilisateur,
} from "../../../api/admin-utilisateurs.api";
import { changerResidenceHabitant } from "../../../api/residence-habitants.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { reessayer } from "../../../utils/reessayer";
import { Button } from "../../../components/ui/Button/Button";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { Input } from "../../../components/ui/Input/Input";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { Select } from "../../../components/ui/Select/Select";
import type { Role, Utilisateur } from "../../../types";
import { ROLE_LABEL, ROLES } from "./roles";

const OPTIONS_ROLE = ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }));

const nomDe = (u: Utilisateur): string => `${u.prenom} ${u.nom}`;

function Erreur({ message }: { message: string }) {
  return message ? <p className="pilotage-form__erreur" role="alert">{message}</p> : null;
}

function ChoixVille({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const requete = useVilles();
  return (
    <>
      {requete.isLoadingError && (
        <ErrorState
          message="Impossible de charger les villes, nécessaires aux comptes Mairie."
          onRetry={() => reessayer(requete)}
        />
      )}
      <Select label="Ville" required placeholder="Sélectionner..."
        options={(requete.data ?? []).map((v) => ({ value: String(v.id), label: v.nom }))}
        value={valeur} disabled={requete.isLoading} onChange={(e) => onChange(e.target.value)} />
    </>
  );
}

// ─────────────────────────────────────────
// CRÉATION
// ─────────────────────────────────────────

export function ModaleNouvelUtilisateur({
  onTermine, onClose,
}: {
  /** villeEchouee : le compte existe, mais sans sa ville. */
  onTermine: (villeEchouee: boolean) => Promise<void>;
  onClose: () => void;
}) {
  const [valeurs, setValeurs] = useState({
    prenom: "", nom: "", email: "", motDePasse: "", telephone: "", role: "HABITANT" as Role, villeId: "",
  });
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const changer = (partiel: Partial<typeof valeurs>) => setValeurs((avant) => ({ ...avant, ...partiel }));

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    const { prenom, nom, email, motDePasse, telephone, role, villeId } = valeurs;
    if (!nom.trim() || !prenom.trim() || !email.trim()) {
      setErreur("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    if (motDePasse.length < 8) {
      setErreur("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (role === "MAIRIE" && !villeId) {
      setErreur("Une ville est obligatoire pour un compte Mairie.");
      return;
    }

    setEnvoi(true);
    let cree: Utilisateur;
    try {
      cree = await createUtilisateurAdmin({
        nom: nom.trim(),
        prenom: prenom.trim(),
        email: email.trim(),
        motDePasse,
        telephone: telephone.trim() || undefined,
        role,
      });
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de la création de l'utilisateur."));
      setEnvoi(false);
      return;
    }
    // Le compte existe désormais : un échec sur la ville ne doit pas
    // laisser croire que rien n'a été créé.
    let villeEchouee = false;
    if (role === "MAIRIE") {
      try {
        await changerVilleUtilisateur(cree.id, Number(villeId));
      } catch (err) {
        console.error("BIDIWS — Compte créé sans ville", err);
        villeEchouee = true;
      }
    }
    await onTermine(villeEchouee);
  };

  return (
    <Modal onClose={onClose} title="Ajouter un utilisateur" maxWidth={600}>
      <form className="pilotage-form" onSubmit={soumettre} noValidate>
        <Erreur message={erreur} />
        <div className="pilotage-form__grille">
          <Input label="Prénom" required value={valeurs.prenom} autoComplete="off"
            onChange={(e) => changer({ prenom: e.target.value })} />
          <Input label="Nom" required value={valeurs.nom} autoComplete="off"
            onChange={(e) => changer({ nom: e.target.value })} />
          <Input label="Email" type="email" required value={valeurs.email} autoComplete="off"
            onChange={(e) => changer({ email: e.target.value })} />
          <Input label="Mot de passe" type="password" required hint="8 caractères minimum"
            autoComplete="new-password" value={valeurs.motDePasse}
            onChange={(e) => changer({ motDePasse: e.target.value })} />
          <Input label="Téléphone (optionnel)" type="tel" value={valeurs.telephone} autoComplete="off"
            onChange={(e) => changer({ telephone: e.target.value })} />
          <Select label="Rôle" required options={OPTIONS_ROLE} value={valeurs.role}
            onChange={(e) => changer({ role: e.target.value as Role, villeId: "" })} />
          {valeurs.role === "MAIRIE" && (
            <ChoixVille valeur={valeurs.villeId} onChange={(villeId) => changer({ villeId })} />
          )}
        </div>
        <div className="pilotage-form__boutons">
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={envoi}>Créer l'utilisateur</Button>
        </div>
      </form>
    </Modal>
  );
}

// ─────────────────────────────────────────
// RÔLE (ET VILLE POUR LA MAIRIE)
// ─────────────────────────────────────────

export function ModaleRole({
  utilisateur, onEnregistre, onPartiel, onClose,
}: {
  utilisateur: Utilisateur;
  onEnregistre: () => Promise<void>;
  /** Le rôle a changé mais pas la ville : la liste doit le refléter. */
  onPartiel: () => Promise<void>;
  onClose: () => void;
}) {
  const [role, setRole] = useState<Role>(utilisateur.role);
  const [villeId, setVilleId] = useState(utilisateur.villeId !== undefined ? String(utilisateur.villeId) : "");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (role === "MAIRIE" && !villeId) {
      setErreur("Une ville est obligatoire pour un compte Mairie.");
      return;
    }
    setEnvoi(true);
    let roleChange = false;
    try {
      if (role !== utilisateur.role) {
        await changerRoleUtilisateur(utilisateur.id, role);
        roleChange = true;
      }
      if (role === "MAIRIE") {
        await changerVilleUtilisateur(utilisateur.id, Number(villeId));
      }
      await onEnregistre();
    } catch (err) {
      const message = extractErrorMessage(err, "Erreur lors de la modification.");
      setErreur(roleChange ? `Le rôle a été changé, mais pas la ville : ${message}` : message);
      setEnvoi(false);
      if (roleChange) await onPartiel();
    }
  };

  return (
    <Modal onClose={onClose} title={`Rôle de ${nomDe(utilisateur)}`}>
      <form className="pilotage-form" onSubmit={soumettre} noValidate>
        <Erreur message={erreur} />
        <Select label="Rôle" required options={OPTIONS_ROLE} value={role}
          onChange={(e) => setRole(e.target.value as Role)} />
        {role === "MAIRIE" && <ChoixVille valeur={villeId} onChange={setVilleId} />}
        <div className="pilotage-form__boutons">
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={envoi}>Enregistrer</Button>
        </div>
      </form>
    </Modal>
  );
}

// ─────────────────────────────────────────
// MOT DE PASSE
// ─────────────────────────────────────────

export function ModaleMotDePasse({ utilisateur, onClose }: { utilisateur: Utilisateur; onClose: () => void }) {
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  /** Affiché une seule fois : perdu à la fermeture de la fenêtre. */
  const [reinitialise, setReinitialise] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (motDePasse.length < 8) {
      setErreur("Le mot de passe doit contenir au moins 8 caractères.");
      return;
    }
    if (motDePasse !== confirmation) {
      setErreur("La confirmation ne correspond pas.");
      return;
    }
    setEnvoi(true);
    try {
      await resetMotDePasseUtilisateur(utilisateur.id, motDePasse);
      setReinitialise(motDePasse);
      setMotDePasse("");
      setConfirmation("");
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de la réinitialisation."));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Modal onClose={onClose} title={`Mot de passe de ${nomDe(utilisateur)}`}>
      {reinitialise ? (
        <div className="pilotage-form">
          <p role="status">
            Mot de passe réinitialisé. Communiquez-le à la personne maintenant : il ne sera plus affiché
            après la fermeture de cette fenêtre.
          </p>
          <code className="utilisateurs__secret">{reinitialise}</code>
          <div className="pilotage-form__boutons">
            <Button onClick={onClose}>J'ai transmis le mot de passe</Button>
          </div>
        </div>
      ) : (
        <form className="pilotage-form" onSubmit={soumettre} noValidate>
          <Erreur message={erreur} />
          <Input label="Nouveau mot de passe" type="password" required hint="8 caractères minimum"
            autoComplete="new-password" value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />
          <Input label="Confirmation" type="password" required autoComplete="new-password"
            value={confirmation} onChange={(e) => setConfirmation(e.target.value)} />
          <div className="pilotage-form__boutons">
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={envoi}>Réinitialiser le mot de passe</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────
// RÉSIDENCE D'UN HABITANT (déménagement)
// ─────────────────────────────────────────

export function ModaleResidence({
  utilisateur, onEnregistre, onClose,
}: {
  utilisateur: Utilisateur;
  onEnregistre: () => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const requeteResidences = useResidences();
  const requeteActuelle = useResidencesHabitant(utilisateur.id);
  const actuelle = requeteActuelle.data?.[0];
  /** null : pas encore touché, on montre la résidence actuelle. */
  const [saisie, setSaisie] = useState<string | null>(null);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const residenceId = saisie ?? (actuelle ? String(actuelle.residenceId) : "");

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!residenceId) {
      setErreur("Veuillez sélectionner une résidence.");
      return;
    }
    setEnvoi(true);
    try {
      await changerResidenceHabitant(Number(residenceId), utilisateur.id);
      await queryClient.invalidateQueries({ queryKey: ["residence-habitants"] });
      onEnregistre();
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors du changement de résidence."));
      setEnvoi(false);
    }
  };

  const enEchec = requeteResidences.isLoadingError || requeteActuelle.isLoadingError;

  return (
    <Modal onClose={onClose} title={`Résidence de ${nomDe(utilisateur)}`}>
      {requeteResidences.isLoading || requeteActuelle.isLoading ? (
        <LoadingState label="Chargement de la résidence actuelle…" />
      ) : enEchec ? (
        // Sans la résidence actuelle, on ne propose aucun changement.
        <ErrorState
          message="Impossible de charger les informations de résidence."
          onRetry={() => reessayer(requeteResidences, requeteActuelle)}
        />
      ) : (
        <form className="pilotage-form" onSubmit={soumettre} noValidate>
          <Erreur message={erreur} />
          {!actuelle && (
            <p className="pilotage-form__note">Cette personne n'est rattachée à aucune résidence actuellement.</p>
          )}
          <Select label="Résidence" required placeholder="Sélectionner..."
            options={(requeteResidences.data ?? []).map((r) => ({ value: String(r.id), label: r.nom }))}
            value={residenceId} onChange={(e) => setSaisie(e.target.value)} />
          <div className="pilotage-form__boutons">
            <Button variant="secondary" onClick={onClose}>Annuler</Button>
            <Button type="submit" loading={envoi}>{actuelle ? "Changer la résidence" : "Rattacher"}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
