// ============================================================
// BIDIWS — Le jour en un écran : à surveiller, puis les tournées
// Fichier : src/components/pilotage/TableauDeBordDuJour.tsx
// ============================================================
//
// Partagé par les tableaux de bord syndic et admin. « Rien à signaler »
// n'est affiché que si toutes les sources accessibles ont répondu.

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { getSignalementsByStatut } from "../../api/signalements.api";
import type { SuiviDuJour } from "../../hooks/useSuiviDuJour";
import { avancement, pointsASurveiller, trierSuivis } from "../../utils/surveillance";
import { peutLireSignalements } from "../../utils/droits";
import { reessayer } from "../../utils/reessayer";
import { Badge } from "../ui/Badge/Badge";
import { Button } from "../ui/Button/Button";
import { EmptyState } from "../ui/EmptyState/EmptyState";
import { ErrorState } from "../ui/ErrorState/ErrorState";
import { LastChecked } from "../ui/LastChecked/LastChecked";
import { List, ListRow } from "../ui/List/List";
import { LoadingState } from "../ui/LoadingState/LoadingState";
import { MetricStrip } from "../ui/MetricStrip/MetricStrip";
import { UnavailableState } from "../ui/UnavailableState/UnavailableState";
import { TableauTournees } from "./TableauTournees";
import type { Role } from "../../types";
import "./pilotage.css";

/** Au-delà, la liste se déplie à la demande : les critiques sont en tête. */
const POINTS_VISIBLES = 8;

interface Props {
  role: Role | undefined;
  suivi: SuiviDuJour;
  routes: { tournees: string; signalements?: string };
}

export function TableauDeBordDuJour({ role, suivi, routes }: Props) {
  const navigate = useNavigate();
  const litSignalements = peutLireSignalements(role);
  const requeteSignalements = useQuery({
    queryKey: ["signalements", "OUVERT"],
    queryFn: () => getSignalementsByStatut("OUVERT"),
    enabled: litSignalements,
  });

  const suit = suivi.perimetre !== "indisponible";
  const tourneesConnues = suit && !suivi.chargement && !suivi.echec;
  const complet = tourneesConnues && !suivi.incomplet;
  const arrets = suivi.suivis.flatMap((s) => s.arrets ?? []);
  const total = avancement(arrets);

  const points = pointsASurveiller(tourneesConnues ? suivi.suivis : [], requeteSignalements.data);
  const [toutAffiche, setToutAffiche] = useState(false);
  const affiches = toutAffiche ? points : points.slice(0, POINTS_VISIBLES);
  const critiques = points.filter((p) => p.gravite === "critique").length;
  const enChargement = suivi.chargement || requeteSignalements.isLoading;
  const toutVerifie =
    !enChargement && (!suit || complet) && !requeteSignalements.isLoadingError && (suit || litSignalements);
  const portee = suivi.perimetre === "residences"
    ? "les arrêts du jour sur vos résidences" : "les tournées du jour";
  const sources = [suit && portee, litSignalements && "les signalements ouverts"]
    .filter(Boolean).join(" et ");

  return (
    <>
      <MetricStrip
        label="Chiffres du jour"
        metrics={[
          { label: "Tournées du jour", value: tourneesConnues && !suivi.incomplet ? suivi.suivis.length : undefined },
          { label: "En cours", value: complet ? suivi.suivis.filter((s) => s.tournee.statut === "EN_COURS").length : undefined },
          { label: "Arrêts confirmés", value: complet ? `${total.confirmes}/${total.total}` : undefined },
          { label: "Incidents", value: complet ? total.incidents : undefined },
          ...(litSignalements
            ? [{
                label: "Signalements ouverts",
                value: requeteSignalements.data?.length,
              }]
            : []),
        ]}
      />

      <section className="pilotage__section" aria-labelledby="a-surveiller">
        <h2 className="pilotage__titre" id="a-surveiller">À surveiller</h2>

        {(suivi.echec || suivi.incomplet) && (
          <ErrorState
            message="Surveillance incomplète : une partie des tournées n'a pas pu être chargée."
            onRetry={suivi.reessayer}
          />
        )}
        {requeteSignalements.isLoadingError && (
          <ErrorState
            message="Surveillance incomplète : les signalements n'ont pas pu être chargés."
            onRetry={() => reessayer(requeteSignalements)}
          />
        )}
        {enChargement && <LoadingState label="Vérification en cours…" />}

        {points.length > 0 && (
          <List label="Points à surveiller">
            {affiches.map((p) => {
              const route = routes[p.cible];
              return (
                <ListRow
                  key={p.cle}
                  title={p.titre}
                  leading={
                    <Badge variant={p.gravite === "critique" ? "danger" : "warning"}>
                      {p.gravite === "critique" ? "Critique" : "À voir"}
                    </Badge>
                  }
                  trailing={route && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Ouvrir : ${p.titre}, ${p.detail}`}
                      onClick={() => navigate(route)}
                    >
                      Ouvrir
                    </Button>
                  )}
                >
                  {p.detail}
                </ListRow>
              );
            })}
          </List>
        )}
        {points.length > POINTS_VISIBLES && (
          <Button variant="ghost" aria-expanded={toutAffiche} onClick={() => setToutAffiche((v) => !v)}>
            {toutAffiche
              ? "Réduire la liste"
              : `Afficher les ${points.length} points (${critiques} critique${critiques > 1 ? "s" : ""})`}
          </Button>
        )}

        {points.length === 0 && toutVerifie && (
          <EmptyState title="Rien à signaler" description={`D'après ${sources}.`} />
        )}

        {!suit && (
          <UnavailableState
            title="Suivi des tournées indisponible pour votre rôle"
            reason="Le serveur n'autorise pas votre rôle à consulter les tournées : aucune anomalie de collecte ne peut être détectée ici."
          />
        )}
        {!litSignalements && (
          <UnavailableState
            title="Signalements indisponibles pour votre rôle"
            reason="Le serveur ne permet pas à votre rôle de les consulter."
          />
        )}
      </section>

      {suit && (
        <section className="pilotage__section" aria-labelledby="tournees-du-jour">
          <h2 className="pilotage__titre" id="tournees-du-jour">
            {suivi.perimetre === "residences" ? "Tournées du jour sur vos résidences" : "Tournées du jour"}
          </h2>
          {suivi.chargement ? (
            <LoadingState label="Chargement des tournées…" />
          ) : suivi.echec ? (
            <ErrorState message="Impossible de charger les tournées du jour." onRetry={suivi.reessayer} />
          ) : suivi.suivis.length === 0 ? (
            !suivi.incomplet && <EmptyState title="Aucune tournée aujourd'hui." />
          ) : (
            <TableauTournees suivis={trierSuivis(suivi.suivis)} />
          )}
          {tourneesConnues && <LastChecked at={suivi.verifieA} failed={suivi.actualisationEnEchec} />}
        </section>
      )}
    </>
  );
}
