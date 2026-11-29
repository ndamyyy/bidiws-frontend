// ============================================================
// BIDIWS — Arrêt mis en avant (chauffeur)
// Fichier : src/pages/chauffeur/ChauffeurTourneePage/ArretCourant.tsx
// ============================================================

import { useState, type FormEvent, type RefObject } from "react";
import { Button } from "../../../components/ui/Button/Button";
import { Input } from "../../../components/ui/Input/Input";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import { formatHeure } from "../../../utils/dates";
import type { Arret } from "../../../types";

interface ArretCourantProps {
  arret: Arret;
  /** « Prochain arrêt » ou « Arrêt choisi ». */
  repere: string;
  titreRef: RefObject<HTMLHeadingElement | null>;
  incidentOuvert: boolean;
  /** Validation en cours : on ne signale pas en même temps. */
  occupe: boolean;
  onOuvrirIncident: () => void;
  onFermerIncident: () => void;
  /** Résout un message d'erreur à afficher, ou null si c'est réglé. */
  onEnvoyerIncident: (description: string) => Promise<string | null>;
}

export function ArretCourant({
  arret, repere, titreRef, incidentOuvert, occupe,
  onOuvrirIncident, onFermerIncident, onEnvoyerIncident,
}: ArretCourantProps) {
  return (
    <section className="tournee-courant" aria-label={repere}>
      <p className="tournee-courant__repere">{repere}</p>
      <h2 className="tournee-courant__nom" ref={titreRef} tabIndex={-1}>{arret.residenceNom}</h2>
      {arret.residenceAdresse && <p className="tournee-courant__detail">{arret.residenceAdresse}</p>}
      <p className="tournee-courant__detail">
        {arret.nbConteneurs} conteneur{arret.nbConteneurs > 1 ? "s" : ""}
        {arret.typesConteneurs && ` · ${arret.typesConteneurs}`}
      </p>
      {arret.heureEstimee && (
        <p className="tournee-courant__detail">Passage estimé à {formatHeure(arret.heureEstimee)}</p>
      )}
      {arret.statut !== "EN_ATTENTE" && (
        <p className="tournee-courant__etat">
          <StatutBadge statut={arret.statut} />
          {arret.statut === "COLLECTE_PROBABLE" && <span>Passage détecté, à confirmer.</span>}
        </p>
      )}

      {incidentOuvert ? (
        <FormulaireIncident
          nomArret={arret.residenceNom}
          onAnnuler={onFermerIncident}
          onEnvoyer={onEnvoyerIncident}
        />
      ) : (
        <Button variant="secondary" fullWidth disabled={occupe} onClick={onOuvrirIncident}>
          Signaler un incident
        </Button>
      )}
    </section>
  );
}

// Tant que le formulaire est ouvert, « Envoyer » est la seule action
// principale de l'écran (la page retire alors son ActionBar).
function FormulaireIncident({
  nomArret, onAnnuler, onEnvoyer,
}: {
  nomArret: string;
  onAnnuler: () => void;
  onEnvoyer: (description: string) => Promise<string | null>;
}) {
  const [description, setDescription] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (!description.trim() || envoi) return;
    setEnvoi(true);
    setErreur("");
    const message = await onEnvoyer(description.trim());
    setEnvoi(false);
    if (message) setErreur(message);
  };

  return (
    <form className="tournee-courant__incident" onSubmit={soumettre}>
      <Input
        label="Que se passe-t-il à cet arrêt ?"
        hint={`Incident signalé pour ${nomArret}.`}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        autoFocus
      />
      {erreur && <p className="tournee-courant__erreur" role="alert">{erreur}</p>}
      <div className="tournee-courant__boutons">
        <Button variant="secondary" onClick={onAnnuler} disabled={envoi}>Annuler</Button>
        <Button type="submit" loading={envoi} disabled={!description.trim()}>
          Envoyer l'incident
        </Button>
      </div>
    </form>
  );
}
