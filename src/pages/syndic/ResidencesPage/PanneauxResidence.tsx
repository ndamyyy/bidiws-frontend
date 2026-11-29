// ============================================================
// BIDIWS — Résidences : panneaux calendrier, conteneurs, création
// Fichier : src/pages/syndic/ResidencesPage/PanneauxResidence.tsx
// ============================================================
// Un panneau = une action primaire (son formulaire d'ajout), proposée
// seulement si le backend l'autorise au rôle.

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../hooks/useAuth";
import { useVilles } from "../../../hooks/useVilles";
import { useZones } from "../../../hooks/useZones";
import { useCalendrierCollecte, useTypesCollecte } from "../../../hooks/useCalendrierCollecte";
import { useConteneursByResidence } from "../../../hooks/useConteneurs";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { createResidence } from "../../../api/residences.api";
import { createCalendrier, desactiverCalendrier } from "../../../api/calendrier-collecte.api";
import { createConteneur, desactiverConteneur } from "../../../api/conteneurs.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { formatHeure } from "../../../utils/dates";
import { peutGererConteneurs, peutModifierCalendrier } from "../../../utils/droits";
import { reessayer } from "../../../utils/reessayer";
import { Button } from "../../../components/ui/Button/Button";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { Input } from "../../../components/ui/Input/Input";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { Select } from "../../../components/ui/Select/Select";
import type { Residence } from "../../../types";

const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
// 1 = lundi … 7 = dimanche (DayOfWeek.getValue() côté backend).
const nomDuJour = (jour: number): string => JOURS[jour - 1] ?? `Jour ${jour}`;

/** Suivi des désactivations en cours, ligne par ligne. */
function useEnCours() {
  const [ids, setIds] = useState<ReadonlySet<number>>(new Set());
  const marquer = (id: number, actif: boolean): void =>
    setIds((avant) => {
      const apres = new Set(avant);
      if (actif) apres.add(id);
      else apres.delete(id);
      return apres;
    });
  return { ids, marquer };
}

// ─────────────────────────────────────────
// CALENDRIER
// ─────────────────────────────────────────

export function PanneauCalendrier({ residence, onClose }: { residence: Residence; onClose: () => void }) {
  const { utilisateur } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const modifiable = peutModifierCalendrier(utilisateur?.role);
  const requete = useCalendrierCollecte(residence.id);
  const requeteTypes = useTypesCollecte();
  const enCours = useEnCours();

  const [typeCollecteId, setTypeCollecteId] = useState("");
  const [jourSemaine, setJourSemaine] = useState("");
  const [heureEstimee, setHeureEstimee] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const rafraichir = () =>
    queryClient.invalidateQueries({ queryKey: ["calendriers-collecte", "residence", residence.id] });
  const actifs = (requete.data ?? []).filter((c) => c.actif);

  const ajouter = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!typeCollecteId || !jourSemaine) {
      setErreur("Veuillez choisir un type de collecte et un jour.");
      return;
    }
    setEnvoi(true);
    try {
      await createCalendrier({
        residenceId: residence.id,
        typeCollecteId: Number(typeCollecteId),
        jourSemaine: Number(jourSemaine),
        heureEstimee: heureEstimee || undefined,
      });
      toast.success("Passage ajouté au calendrier.");
      await rafraichir();
      setTypeCollecteId("");
      setJourSemaine("");
      setHeureEstimee("");
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de l'ajout au calendrier."));
    } finally {
      setEnvoi(false);
    }
  };

  const desactiver = async (id: number): Promise<void> => {
    const passage = requete.data?.find((c) => c.id === id);
    const accord = await confirmer({
      titre: "Désactiver ce passage ?",
      message: `${passage?.typeCollecteLibelle}, ${nomDuJour(passage?.jourSemaine ?? 0)} : il disparaîtra du calendrier. Pour le rétablir, il faudra l'ajouter de nouveau.`,
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    enCours.marquer(id, true);
    try {
      await desactiverCalendrier(id);
      toast.success("Passage désactivé.");
      await rafraichir();
    } catch (err) {
      console.error("BIDIWS — Erreur désactivation calendrier", err);
      toast.error(extractErrorMessage(err, "La désactivation du passage a échoué, réessayez."));
    } finally {
      enCours.marquer(id, false);
    }
  };

  return (
    <Modal onClose={onClose} title={`Calendrier — ${residence.nom}`} maxWidth={600}>
      {requete.isLoading ? (
        <LoadingState label="Chargement du calendrier…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger le calendrier." onRetry={() => reessayer(requete)} />
      ) : actifs.length === 0 ? (
        <EmptyState title="Aucun passage programmé." />
      ) : (
        <List label="Passages programmés">
          {actifs.map((c) => (
            <ListRow
              key={c.id}
              title={`${nomDuJour(c.jourSemaine)} · ${c.typeCollecteLibelle}`}
              trailing={modifiable && (
                <Button
                  variant="danger"
                  size="sm"
                  loading={enCours.ids.has(c.id)}
                  aria-label={`Désactiver le passage ${c.typeCollecteLibelle} du ${nomDuJour(c.jourSemaine)}`}
                  onClick={() => void desactiver(c.id)}
                >
                  Désactiver
                </Button>
              )}
            >
              {c.heureEstimee ? `Vers ${formatHeure(c.heureEstimee)}` : "Heure non renseignée"}
            </ListRow>
          ))}
        </List>
      )}

      {modifiable ? (
        <form className="pilotage-form residences__ajout" onSubmit={ajouter}>
          <h3 className="residences__sous-titre">Ajouter un passage</h3>
          {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
          {requeteTypes.isLoadingError && (
            <ErrorState message="Impossible de charger les types de collecte." onRetry={() => reessayer(requeteTypes)} />
          )}
          <div className="pilotage-form__grille">
            <Select
              label="Type de collecte"
              placeholder="Sélectionner..."
              options={(requeteTypes.data ?? []).map((t) => ({ value: String(t.id), label: t.libelle }))}
              value={typeCollecteId}
              onChange={(e) => setTypeCollecteId(e.target.value)}
              disabled={requeteTypes.isLoading}
            />
            <Select
              label="Jour de collecte"
              placeholder="Sélectionner..."
              options={JOURS.map((nom, i) => ({ value: String(i + 1), label: nom }))}
              value={jourSemaine}
              onChange={(e) => setJourSemaine(e.target.value)}
            />
            <Input
              label="Heure estimée (optionnel)"
              type="time"
              value={heureEstimee}
              onChange={(e) => setHeureEstimee(e.target.value)}
            />
          </div>
          <div className="pilotage-form__boutons">
            <Button type="submit" loading={envoi}>Ajouter au calendrier</Button>
          </div>
        </form>
      ) : (
        <p className="pilotage-form__note">
          La modification du calendrier est réservée à la mairie et à l'administration.
        </p>
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────
// CONTENEURS
// ─────────────────────────────────────────

export function PanneauConteneurs({ residence, onClose }: { residence: Residence; onClose: () => void }) {
  const { utilisateur } = useAuth();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const modifiable = peutGererConteneurs(utilisateur?.role);
  const requete = useConteneursByResidence(residence.id);
  const enCours = useEnCours();

  const [code, setCode] = useState("");
  const [rfidTag, setRfidTag] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const rafraichir = () =>
    queryClient.invalidateQueries({ queryKey: ["conteneurs", "residence", residence.id] });
  const actifs = (requete.data ?? []).filter((c) => c.actif);

  const ajouter = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!code.trim()) {
      setErreur("Veuillez saisir un code.");
      return;
    }
    setEnvoi(true);
    try {
      await createConteneur({ code: code.trim(), residenceId: residence.id, rfidTag: rfidTag.trim() || undefined });
      toast.success("Conteneur ajouté.");
      await rafraichir();
      setCode("");
      setRfidTag("");
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de l'ajout du conteneur."));
    } finally {
      setEnvoi(false);
    }
  };

  const desactiver = async (id: number): Promise<void> => {
    const nom = requete.data?.find((c) => c.id === id)?.code;
    const accord = await confirmer({
      titre: `Désactiver le conteneur ${nom} ?`,
      message: "L'application ne permet pas de le réactiver, et son code restera réservé dans cette résidence.",
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    enCours.marquer(id, true);
    try {
      await desactiverConteneur(id);
      toast.success("Conteneur désactivé.");
      await rafraichir();
    } catch (err) {
      console.error("BIDIWS — Erreur désactivation conteneur", err);
      toast.error(extractErrorMessage(err, "La désactivation du conteneur a échoué, réessayez."));
    } finally {
      enCours.marquer(id, false);
    }
  };

  return (
    <Modal onClose={onClose} title={`Conteneurs — ${residence.nom}`} maxWidth={600}>
      {requete.isLoading ? (
        <LoadingState label="Chargement des conteneurs…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger les conteneurs." onRetry={() => reessayer(requete)} />
      ) : actifs.length === 0 ? (
        <EmptyState title="Aucun conteneur enregistré." />
      ) : (
        <List label="Conteneurs actifs">
          {actifs.map((c) => (
            <ListRow
              key={c.id}
              title={c.code}
              trailing={modifiable && (
                <Button
                  variant="danger"
                  size="sm"
                  loading={enCours.ids.has(c.id)}
                  aria-label={`Désactiver le conteneur ${c.code}`}
                  onClick={() => void desactiver(c.id)}
                >
                  Désactiver
                </Button>
              )}
            >
              {c.rfidTag && `RFID ${c.rfidTag}`}
            </ListRow>
          ))}
        </List>
      )}

      {modifiable && (
        <form className="pilotage-form residences__ajout" onSubmit={ajouter}>
          <h3 className="residences__sous-titre">Ajouter un conteneur</h3>
          {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
          <div className="pilotage-form__grille">
            <Input label="Code du conteneur" value={code} onChange={(e) => setCode(e.target.value)} />
            <Input label="Tag RFID (optionnel)" value={rfidTag} onChange={(e) => setRfidTag(e.target.value)} />
          </div>
          <div className="pilotage-form__boutons">
            <Button type="submit" loading={envoi}>Ajouter le conteneur</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

// ─────────────────────────────────────────
// NOUVELLE RÉSIDENCE
// ─────────────────────────────────────────

const VIDE = {
  nom: "", adresse: "", complement: "", codePostal: "", villeId: "", zoneId: "",
  latitude: "", longitude: "", rayonDetection: "",
};

export function ModaleNouvelleResidence({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const requeteVilles = useVilles();
  const requeteZones = useZones();
  const [champs, setChamps] = useState(VIDE);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const saisir = (cle: keyof typeof VIDE) => (e: { target: { value: string } }) =>
    setChamps((avant) => ({ ...avant, [cle]: e.target.value }));

  const creer = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    const { nom, adresse, complement, codePostal, villeId, zoneId, latitude, longitude, rayonDetection } = champs;
    if (!nom || !adresse || !codePostal || !villeId) {
      setErreur("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    setEnvoi(true);
    try {
      await createResidence({
        nom,
        adresse,
        complement: complement || undefined,
        codePostal,
        villeId: Number(villeId),
        zoneId: zoneId ? Number(zoneId) : undefined,
        latitude: latitude ? Number(latitude) : undefined,
        longitude: longitude ? Number(longitude) : undefined,
        rayonDetection: rayonDetection ? Number(rayonDetection) : 50,
      });
      toast.success("Résidence créée.");
      await queryClient.invalidateQueries({ queryKey: ["residences"] });
      onClose();
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de la création de la résidence."));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Ajouter une résidence" maxWidth={640}>
      <form className="pilotage-form" onSubmit={creer} noValidate>
        {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
        {(requeteVilles.isLoadingError || requeteZones.isLoadingError) && (
          <ErrorState
            message="Impossible de charger les villes ou les zones."
            onRetry={() => reessayer(requeteVilles, requeteZones)}
          />
        )}
        <Input label="Nom" required value={champs.nom} onChange={saisir("nom")} />
        <Input label="Adresse" required value={champs.adresse} onChange={saisir("adresse")} />
        <Input label="Complément (optionnel)" value={champs.complement} onChange={saisir("complement")} />
        <div className="pilotage-form__grille">
          <Input label="Code postal" required value={champs.codePostal} onChange={saisir("codePostal")} />
          <Select
            label="Ville"
            required
            placeholder="Sélectionner..."
            options={(requeteVilles.data ?? []).map((v) => ({ value: String(v.id), label: v.nom }))}
            value={champs.villeId}
            onChange={saisir("villeId")}
            disabled={requeteVilles.isLoading}
          />
          <Select
            label="Zone (optionnel)"
            placeholder="Aucune"
            options={(requeteZones.data ?? []).map((z) => ({
              value: String(z.id),
              label: `${z.nom}${z.villeNom ? ` (${z.villeNom})` : ""}`,
            }))}
            value={champs.zoneId}
            onChange={saisir("zoneId")}
            disabled={requeteZones.isLoading}
          />
          <Input
            label="Rayon de détection (m)"
            type="number"
            placeholder="50"
            value={champs.rayonDetection}
            onChange={saisir("rayonDetection")}
          />
          <Input label="Latitude (optionnel)" type="number" step="any" value={champs.latitude} onChange={saisir("latitude")} />
          <Input label="Longitude (optionnel)" type="number" step="any" value={champs.longitude} onChange={saisir("longitude")} />
        </div>
        <div className="pilotage-form__boutons">
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={envoi}>Créer la résidence</Button>
        </div>
      </form>
    </Modal>
  );
}
