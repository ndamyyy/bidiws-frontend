// ============================================================
// BIDIWS — ResidencesPage
// Fichier : src/pages/syndic/ResidencesPage/ResidencesPage.tsx
// ============================================================
// Tableau avec recherche et filtres ; calendrier et conteneurs en
// panneaux, depuis le menu de la ligne.

import { useState } from "react";
import { useQueries } from "@tanstack/react-query";
import { useAuth } from "../../../hooks/useAuth";
import { useResidences } from "../../../hooks/useResidences";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { getGardiensByResidence } from "../../../api/residences.api";
import { getArretsByResidence } from "../../../api/arrets.api";
import { formatDateHeure } from "../../../utils/dates";
import { peutCreerResidence, peutGererConteneurs, peutListerResidences } from "../../../utils/droits";
import { contient } from "../../../utils/recherche";
import { reessayer } from "../../../utils/reessayer";
import { ActionMenu } from "../../../components/ui/ActionMenu/ActionMenu";
import { Badge } from "../../../components/ui/Badge/Badge";
import { Button } from "../../../components/ui/Button/Button";
import { DataTable } from "../../../components/ui/DataTable/DataTable";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { FilterBar } from "../../../components/ui/FilterBar/FilterBar";
import { Input } from "../../../components/ui/Input/Input";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { PageHeader } from "../../../components/ui/PageHeader/PageHeader";
import { Select } from "../../../components/ui/Select/Select";
import { UnavailableState } from "../../../components/ui/UnavailableState/UnavailableState";
import { ModaleNouvelleResidence, PanneauCalendrier, PanneauConteneurs } from "./PanneauxResidence";
import "./ResidencesPage.css";
import "../../../components/pilotage/pilotage.css";

const FILTRES = { recherche: "", ville: "", zone: "", suivi: "" };

type Panneau = { sorte: "calendrier" | "conteneurs"; id: number } | null;

/** Valeur d'une donnée chargée à part : inconnue n'est pas vide. */
type Chargee<T> = { etat: "chargement" | "echec" } | { etat: "ok"; valeur: T };

const lireRequete = <T, R>(
  requete: { data?: T; isLoadingError: boolean } | undefined,
  extraire: (donnee: T) => R
): Chargee<R> =>
  requete?.data !== undefined ? { etat: "ok", valeur: extraire(requete.data) }
  : requete?.isLoadingError ? { etat: "echec" }
  : { etat: "chargement" };

const afficher = <T,>(c: Chargee<T>, rendre: (valeur: T) => string) =>
  c.etat === "ok" ? rendre(c.valeur)
  : <span className="pilotage__calme">{c.etat === "echec" ? "Indisponible" : "Chargement…"}</span>;

export default function ResidencesPage() {
  const { utilisateur } = useAuth();
  const autorise = peutListerResidences(utilisateur?.role);

  if (!autorise) {
    return (
      <div className="pilotage">
        <PageHeader title="Résidences" />
        <UnavailableState
          title="Résidences indisponibles pour votre rôle"
          reason="Le serveur n'autorise pas votre rôle à consulter les résidences."
        />
      </div>
    );
  }
  return <ListeResidences />;
}

function ListeResidences() {
  const { utilisateur } = useAuth();
  const requete = useResidences();
  const residences = requete.data ?? [];
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("residences", FILTRES);
  const [panneau, setPanneau] = useState<Panneau>(null);
  const [creation, setCreation] = useState(false);

  const gardiens = useQueries({
    queries: residences.map((r) => ({
      queryKey: ["residence-gardiens", "residence", r.id],
      queryFn: () => getGardiensByResidence(r.id),
    })),
  });
  const arrets = useQueries({
    queries: residences.map((r) => ({
      queryKey: ["arrets", "residence", r.id],
      queryFn: () => getArretsByResidence(r.id),
    })),
  });

  const lignes = residences.map((residence, i) => ({
    residence,
    gardien: lireRequete(gardiens[i], (liste) => liste.find((g) => g.principal) ?? liste[0]),
    // Seul un horodatage date une collecte : on prend le plus récent.
    derniereCollecte: lireRequete(arrets[i], (liste) =>
      liste.map((a) => a.heureCollecte ?? "").sort().pop() ?? ""),
  }));

  const visibles = lignes.filter(({ residence: r, gardien, derniereCollecte }) =>
    contient([r.nom, r.adresse, r.codePostal], filtres.recherche) &&
    (!filtres.ville || r.villeNom === filtres.ville) &&
    (!filtres.zone || r.zoneNom === filtres.zone) &&
    // On ne retient que ce qui est établi, jamais une donnée inconnue.
    (filtres.suivi === "sans-gardien" ? gardien.etat === "ok" && !gardien.valeur
     : filtres.suivi === "sans-collecte" ? derniereCollecte.etat === "ok" && !derniereCollecte.valeur
     : filtres.suivi === "inactives" ? r.actif === false
     : true));

  const valeurs = (lire: (r: (typeof residences)[number]) => string | undefined) =>
    [...new Set(residences.map(lire).filter((v): v is string => !!v))]
      .sort()
      .map((v) => ({ value: v, label: v }));

  const donneesEnEchec = [...gardiens, ...arrets].some((q) => q.isLoadingError);
  const ouverte = residences.find((r) => r.id === panneau?.id);

  return (
    <div className="pilotage">
      <PageHeader
        title="Résidences"
        actions={peutCreerResidence(utilisateur?.role) && (
          <Button onClick={() => setCreation(true)}>Ajouter une résidence</Button>
        )}
      />

      {requete.isLoading ? (
        <LoadingState layout="page" label="Chargement des résidences…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger les résidences." onRetry={() => reessayer(requete)} />
      ) : residences.length === 0 ? (
        <EmptyState title="Aucune résidence ne vous est rattachée." />
      ) : (
        <>
          {donneesEnEchec && (
            <ErrorState
              message="Certains gardiens ou passages n'ont pas pu être chargés : ils sont marqués « Indisponible » et exclus des filtres de suivi."
              onRetry={() => reessayer(...gardiens, ...arrets)}
            />
          )}

          <FilterBar shown={visibles.length} total={residences.length} active={actifs} onReset={reinitialiser}>
            <Input
              label="Rechercher"
              type="search"
              placeholder="Nom, adresse, code postal"
              value={filtres.recherche}
              onChange={(e) => filtrer({ recherche: e.target.value })}
            />
            <Select label="Ville" placeholder="Toutes" options={valeurs((r) => r.villeNom)}
              value={filtres.ville} onChange={(e) => filtrer({ ville: e.target.value })} />
            <Select label="Zone" placeholder="Toutes" options={valeurs((r) => r.zoneNom)}
              value={filtres.zone} onChange={(e) => filtrer({ zone: e.target.value })} />
            <Select
              label="À compléter"
              placeholder="Toutes"
              options={[
                { value: "sans-gardien", label: "Sans gardien" },
                { value: "sans-collecte", label: "Aucune collecte enregistrée" },
                { value: "inactives", label: "Résidences inactives" },
              ]}
              value={filtres.suivi}
              onChange={(e) => filtrer({ suivi: e.target.value })}
            />
          </FilterBar>

          {visibles.length === 0 ? (
            <EmptyState title="Aucune résidence ne correspond à ces filtres." />
          ) : (
            <DataTable
              label="Résidences"
              rows={visibles}
              rowKey={(l) => l.residence.id}
              columns={[
                {
                  key: "residence",
                  header: "Résidence",
                  cell: ({ residence: r }) => (
                    <>
                      {r.nom}
                      <span className="pilotage__second">{r.adresse}, {r.codePostal} {r.villeNom}</span>
                      {r.actif === false && <Badge variant="neutral">Inactive</Badge>}
                    </>
                  ),
                },
                { key: "zone", header: "Zone", cell: ({ residence: r }) => r.zoneNom ?? "Aucune" },
                {
                  key: "gardien",
                  header: "Gardien",
                  cell: ({ gardien }) => afficher(gardien, (g) =>
                    g ? `${g.gardienPrenom} ${g.gardienNom}` : "Aucun gardien"),
                },
                {
                  key: "collecte",
                  header: "Dernière collecte",
                  cell: ({ derniereCollecte }) => afficher(derniereCollecte, (v) =>
                    v ? formatDateHeure(v) : "Aucune enregistrée"),
                },
              ]}
              actions={({ residence: r }) => (
                <ActionMenu
                  label={`Actions pour ${r.nom}`}
                  items={[
                    { label: "Calendrier de collecte", onSelect: () => setPanneau({ sorte: "calendrier", id: r.id }) },
                    ...(peutGererConteneurs(utilisateur?.role)
                      ? [{ label: "Conteneurs", onSelect: () => setPanneau({ sorte: "conteneurs", id: r.id }) }]
                      : []),
                  ]}
                />
              )}
            />
          )}
        </>
      )}

      {creation && <ModaleNouvelleResidence onClose={() => setCreation(false)} />}
      {ouverte && panneau?.sorte === "calendrier" && (
        <PanneauCalendrier residence={ouverte} onClose={() => setPanneau(null)} />
      )}
      {ouverte && panneau?.sorte === "conteneurs" && (
        <PanneauConteneurs residence={ouverte} onClose={() => setPanneau(null)} />
      )}
    </div>
  );
}
