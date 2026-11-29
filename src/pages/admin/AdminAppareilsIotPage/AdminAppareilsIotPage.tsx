// ============================================================
// BIDIWS — AdminAppareilsIotPage
// Fichier : src/pages/admin/AdminAppareilsIotPage/AdminAppareilsIotPage.tsx
// Capteurs de benne et lecteurs RFID : tableau, création, import CSV,
// désactivation et régénération de clé. Le rattachement (conteneur OU
// camion, exactement un) est indépendant du type d'appareil.
// ============================================================

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAppareilsIot } from "../../../hooks/useAppareilsIot";
import { useCamions } from "../../../hooks/useCamions";
import { useResidences } from "../../../hooks/useResidences";
import { useConteneursByResidence } from "../../../hooks/useConteneurs";
import { useFiltresPersistants } from "../../../hooks/useFiltresPersistants";
import { useToast } from "../../../hooks/useToast";
import { useConfirm } from "../../../hooks/useConfirm";
import { createAppareilIot, desactiverAppareilIot, regenererCleAppareilIot } from "../../../api/appareils-iot.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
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
import { ActifBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { AppareilIot, AppareilIotCreeResponse, TypeAppareilIot } from "../../../types";
import { CleApiReveal, PanneauImport } from "./PanneauxCles";
import "./AdminAppareilsIotPage.css";
import "../../../components/pilotage/pilotage.css";

const TYPE_LABEL: Record<TypeAppareilIot, string> = {
  CAPTEUR_BENNE: "Capteur de benne",
  LECTEUR_RFID: "Lecteur RFID",
};
const OPTIONS_TYPE = (Object.keys(TYPE_LABEL) as TypeAppareilIot[])
  .map((t) => ({ value: t, label: TYPE_LABEL[t] }));

const rattachementDe = (a: AppareilIot): string =>
  a.conteneurId ? `Conteneur ${a.conteneurCode}`
  : a.camionId ? `Camion ${a.camionImmatriculation}`
  : "Aucun rattachement";

const FILTRES = { recherche: "", type: "", etat: "" };
const CLE_EN_ATTENTE = "Fermez d'abord la clé affichée : elle ne pourrait plus être récupérée.";

export default function AdminAppareilsIotPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirmer = useConfirm();
  const requete = useAppareilsIot();
  const { filtres, filtrer, reinitialiser, actifs } = useFiltresPersistants("admin-appareils", FILTRES);

  const [creation, setCreation] = useState(false);
  const [importOuvert, setImportOuvert] = useState(false);
  const [cle, setCle] = useState<AppareilIotCreeResponse | null>(null);
  const [enCours, setEnCours] = useState<ReadonlySet<number>>(new Set());

  const appareils = [...(requete.data ?? [])].sort((a, b) => b.id - a.id);
  const visibles = appareils.filter((a) =>
    contient([a.identifiantMateriel, rattachementDe(a)], filtres.recherche) &&
    (!filtres.type || a.typeAppareil === filtres.type) &&
    (!filtres.etat || (filtres.etat === "actif") === a.actif));

  const rafraichir = () => queryClient.invalidateQueries({ queryKey: ["appareils-iot"] });

  const marquer = (id: number, actif: boolean): void =>
    setEnCours((avant) => {
      const apres = new Set(avant);
      if (actif) apres.add(id);
      else apres.delete(id);
      return apres;
    });

  const desactiver = async (a: AppareilIot): Promise<void> => {
    const accord = await confirmer({
      titre: `Désactiver l'appareil ${a.identifiantMateriel} ?`,
      message: "Sa clé API sera refusée : ses envois ne seront plus acceptés. L'application ne permet pas de le réactiver ensuite.",
      libelleAction: "Désactiver",
    });
    if (!accord) return;
    marquer(a.id, true);
    try {
      await desactiverAppareilIot(a.id);
      toast.success("Appareil désactivé.");
      await rafraichir();
    } catch (err) {
      console.error("BIDIWS — Erreur désactivation appareil IoT", err);
      toast.error(extractErrorMessage(err, "La désactivation de l'appareil a échoué, réessayez."));
    } finally {
      marquer(a.id, false);
    }
  };

  const regenerer = async (a: AppareilIot): Promise<void> => {
    if (cle) {
      toast.error(CLE_EN_ATTENTE);
      return;
    }
    const accord = await confirmer({
      titre: `Régénérer la clé de ${a.identifiantMateriel} ?`,
      message: "L'ancienne clé cessera immédiatement de fonctionner. L'appareil devra être reconfiguré avec la nouvelle, affichée une seule fois.",
      libelleAction: "Régénérer la clé",
    });
    if (!accord) return;
    marquer(a.id, true);
    try {
      setCle(await regenererCleAppareilIot(a.id));
    } catch (err) {
      console.error("BIDIWS — Erreur régénération clé appareil IoT", err);
      toast.error(extractErrorMessage(err, "La régénération de la clé a échoué, réessayez."));
    } finally {
      marquer(a.id, false);
    }
  };

  const pret = !requete.isLoading && !requete.isLoadingError;

  return (
    <div className="pilotage">
      <PageHeader
        title="Appareils IoT"
        actions={pret && (
          <>
            <Button variant="secondary" aria-expanded={importOuvert} disabled={importOuvert}
              onClick={() => setImportOuvert(true)}>
              Importer un fichier CSV
            </Button>
            <Button onClick={() => (cle ? toast.error(CLE_EN_ATTENTE) : setCreation(true))}>
              Créer un appareil
            </Button>
          </>
        )}
      />

      {cle && <CleApiReveal key={cle.cleApi} cree={cle} onClose={() => setCle(null)} />}
      {importOuvert && <PanneauImport onImporte={() => void rafraichir()} onClose={() => setImportOuvert(false)} />}

      {requete.isLoading ? (
        <LoadingState layout="page" label="Chargement des appareils…" />
      ) : requete.isLoadingError ? (
        <ErrorState message="Impossible de charger les appareils." onRetry={() => reessayer(requete)} />
      ) : appareils.length === 0 ? (
        <EmptyState title="Aucun appareil enregistré." />
      ) : (
        <>
          <FilterBar shown={visibles.length} total={appareils.length} active={actifs} onReset={reinitialiser}>
            <Input label="Rechercher" type="search" placeholder="Identifiant, conteneur, camion"
              value={filtres.recherche} onChange={(e) => filtrer({ recherche: e.target.value })} />
            <Select label="Type" placeholder="Tous" options={OPTIONS_TYPE}
              value={filtres.type} onChange={(e) => filtrer({ type: e.target.value })} />
            <Select label="État" placeholder="Tous"
              options={[{ value: "actif", label: "Actifs" }, { value: "inactif", label: "Inactifs" }]}
              value={filtres.etat} onChange={(e) => filtrer({ etat: e.target.value })} />
          </FilterBar>

          {visibles.length === 0 ? (
            <EmptyState title="Aucun appareil ne correspond à ces filtres." />
          ) : (
            <DataTable
              label="Appareils IoT"
              rows={visibles}
              rowKey={(a) => a.id}
              columns={[
                {
                  key: "appareil",
                  header: "Appareil",
                  cell: (a) => (
                    <>
                      {a.identifiantMateriel}
                      <span className="pilotage__second">{TYPE_LABEL[a.typeAppareil]}</span>
                    </>
                  ),
                },
                { key: "rattachement", header: "Rattachement", cell: rattachementDe },
                { key: "etat", header: "État", cell: (a) => <ActifBadge actif={a.actif} /> },
              ]}
              actions={(a) => (
                <ActionMenu
                  label={`Actions pour ${a.identifiantMateriel}`}
                  busy={enCours.has(a.id)}
                  items={[
                    { label: "Régénérer la clé", onSelect: () => void regenerer(a) },
                    ...(a.actif
                      ? [{ label: "Désactiver", tone: "danger" as const, onSelect: () => void desactiver(a) }]
                      : []),
                  ]}
                />
              )}
            />
          )}
        </>
      )}

      {creation && (
        <ModaleAppareil
          onClose={() => setCreation(false)}
          onCree={async (cree) => {
            setCle(cree);
            setCreation(false);
            await rafraichir();
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────
// CRÉATION
// ─────────────────────────────────────────

type Rattachement = "CONTENEUR" | "CAMION";

function ModaleAppareil({
  onCree, onClose,
}: {
  onCree: (cree: AppareilIotCreeResponse) => Promise<void>;
  onClose: () => void;
}) {
  const [identifiant, setIdentifiant] = useState("");
  const [typeAppareil, setTypeAppareil] = useState<TypeAppareilIot>("CAPTEUR_BENNE");
  const [rattachement, setRattachement] = useState<Rattachement>("CONTENEUR");
  const [residenceId, setResidenceId] = useState("");
  const [conteneurId, setConteneurId] = useState("");
  const [camionId, setCamionId] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  const requeteCamions = useCamions();
  const requeteResidences = useResidences();
  const requeteConteneurs = useConteneursByResidence(residenceId ? Number(residenceId) : undefined);
  const listes = [requeteCamions, requeteResidences, requeteConteneurs];

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!identifiant.trim()) {
      setErreur("L'identifiant matériel est obligatoire.");
      return;
    }
    if (rattachement === "CONTENEUR" && !conteneurId) {
      setErreur("Veuillez sélectionner un conteneur.");
      return;
    }
    if (rattachement === "CAMION" && !camionId) {
      setErreur("Veuillez sélectionner un camion.");
      return;
    }
    setEnvoi(true);
    try {
      const cree = await createAppareilIot({
        identifiantMateriel: identifiant.trim(),
        typeAppareil,
        conteneurId: rattachement === "CONTENEUR" ? Number(conteneurId) : undefined,
        camionId: rattachement === "CAMION" ? Number(camionId) : undefined,
      });
      await onCree(cree);
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de la création de l'appareil."));
      setEnvoi(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Créer un appareil" maxWidth={600}>
      <form className="pilotage-form" onSubmit={soumettre} noValidate>
        {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
        {listes.some((q) => q.isLoadingError) && (
          <ErrorState message="Impossible de charger les listes de rattachement." onRetry={() => reessayer(...listes)} />
        )}
        <div className="pilotage-form__grille">
          <Input label="Identifiant matériel" required placeholder="Ex. CAPT-RESID12-001"
            value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} />
          <Select label="Type d'appareil" required options={OPTIONS_TYPE} value={typeAppareil}
            onChange={(e) => setTypeAppareil(e.target.value as TypeAppareilIot)} />
          <Select label="Rattachement" required
            options={[{ value: "CONTENEUR", label: "Conteneur" }, { value: "CAMION", label: "Camion" }]}
            value={rattachement}
            onChange={(e) => {
              setRattachement(e.target.value as Rattachement);
              setResidenceId("");
              setConteneurId("");
              setCamionId("");
            }} />
          {rattachement === "CONTENEUR" ? (
            <>
              <Select label="Résidence" required placeholder="Sélectionner..."
                options={(requeteResidences.data ?? []).map((r) => ({ value: String(r.id), label: r.nom }))}
                value={residenceId} disabled={requeteResidences.isLoading}
                onChange={(e) => {
                  setResidenceId(e.target.value);
                  setConteneurId("");
                }} />
              <Select label="Conteneur" required
                placeholder={residenceId ? "Sélectionner..." : "Choisir une résidence d'abord"}
                options={(requeteConteneurs.data ?? []).map((c) => ({ value: String(c.id), label: c.code }))}
                value={conteneurId} disabled={!residenceId || requeteConteneurs.isLoading}
                onChange={(e) => setConteneurId(e.target.value)} />
            </>
          ) : (
            <Select label="Camion" required placeholder="Sélectionner..."
              options={(requeteCamions.data ?? []).map((c) => ({ value: String(c.id), label: c.immatriculation }))}
              value={camionId} disabled={requeteCamions.isLoading}
              onChange={(e) => setCamionId(e.target.value)} />
          )}
        </div>
        <div className="pilotage-form__boutons">
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={envoi}>Créer l'appareil</Button>
        </div>
      </form>
    </Modal>
  );
}
