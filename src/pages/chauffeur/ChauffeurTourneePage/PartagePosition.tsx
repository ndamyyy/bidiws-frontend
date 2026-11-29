// ============================================================
// BIDIWS — Partage de position (affichage)
// Fichier : src/pages/chauffeur/ChauffeurTourneePage/PartagePosition.tsx
// ============================================================
//
// Affichage seul : le suivi vit dans useSuiviGps, appelé par la page. Ce
// bloc ne dit « partagée » que lorsqu'un envoi a été accepté.

import { useId } from "react";
import { Switch } from "../../../components/ui/Switch/Switch";
import { heureLocale } from "../../../utils/dates";
import type { StatutTournee } from "../../../types";

interface PartagePositionProps {
  statut: StatutTournee;
  active: boolean;
  dernierPartage: Date | null;
  erreur: string;
  onChange: (active: boolean) => void;
}

export function PartagePosition({ statut, active, dernierPartage, erreur, onChange }: PartagePositionProps) {
  const descriptionId = useId();
  const cloturee = statut === "TERMINEE" || statut === "ANNULEE";
  const enCours = statut === "EN_COURS";

  const description =
    cloturee                  ? "Arrêté — la tournée n'est plus en cours"
    : !active                 ? "Désactivé — validation manuelle uniquement"
    : statut === "PLANIFIEE"  ? "Démarrera avec la tournée"
    : dernierPartage          ? `Actif — position partagée à ${heureLocale(dernierPartage)}`
    :                           "En attente d'une position partagée…";

  return (
    <section className="tournee-gps" aria-label="Partage de position">
      <div className="tournee-gps__ligne">
        <div>
          <h2 className="tournee-gps__titre">Partage de position</h2>
          <p className="tournee-gps__etat" id={descriptionId} role="status">{description}</p>
        </div>
        <Switch
          label="Suivi GPS automatique"
          describedBy={descriptionId}
          checked={active && !cloturee}
          disabled={cloturee}
          onChange={onChange}
        />
      </div>
      {enCours && erreur && <p className="tournee-gps__erreur" role="alert">{erreur}</p>}
      {!cloturee && (
        <p className="tournee-gps__limite">
          Gardez cet écran ouvert : le partage s'arrête si vous le quittez, et peut
          s'interrompre si le téléphone se verrouille ou si l'application passe en arrière-plan.
        </p>
      )}
    </section>
  );
}
