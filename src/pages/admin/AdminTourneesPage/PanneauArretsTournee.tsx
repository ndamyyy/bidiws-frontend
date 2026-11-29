// ============================================================
// BIDIWS — Arrêts d'une tournée (panneau d'administration)
// Fichier : src/pages/admin/AdminTourneesPage/PanneauArretsTournee.tsx
// Liste, ajout manuel, et suggestions tirées du calendrier — jamais de
// création automatique sans validation explicite.
// ============================================================

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useArretsByTournee } from "../../../hooks/useArrets";
import { useResidences } from "../../../hooks/useResidences";
import { useToast } from "../../../hooks/useToast";
import { createArret } from "../../../api/arrets.api";
import { getResidencesADesservir } from "../../../api/calendrier-collecte.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { reessayer } from "../../../utils/reessayer";
import { Button } from "../../../components/ui/Button/Button";
import { Checkbox } from "../../../components/ui/Checkbox/Checkbox";
import { EmptyState } from "../../../components/ui/EmptyState/EmptyState";
import { ErrorState } from "../../../components/ui/ErrorState/ErrorState";
import { Input } from "../../../components/ui/Input/Input";
import { List, ListRow } from "../../../components/ui/List/List";
import { LoadingState } from "../../../components/ui/LoadingState/LoadingState";
import { Modal } from "../../../components/ui/Modal/Modal";
import { Select } from "../../../components/ui/Select/Select";
import { StatutBadge } from "../../../components/ui/StatutBadge/StatutBadge";
import type { ResidenceADesservir, Tournee } from "../../../types";

const bacs = (n: number): string => `${n} bac${n > 1 ? "s" : ""}`;
const arretsCrees = (n: number): string => `${n} arrêt${n > 1 ? "s" : ""}`;

// ─────────────────────────────────────────
// PANNEAU
// ─────────────────────────────────────────

export function PanneauArretsTournee({ tournee, onClose }: { tournee: Tournee; onClose: () => void }) {
  const requete = useArretsByTournee(tournee.id);
  const arrets = [...(requete.data ?? [])].sort((a, b) => a.ordre - b.ordre);
  const [suggestions, setSuggestions] = useState(false);
  // On vient d'abord lire les arrêts : pas de focus (ni de clavier mobile)
  // sur le formulaire à l'ouverture.
  const debutRef = useRef<HTMLDivElement>(null);

  return (
    <>
      <Modal onClose={onClose} title={`Arrêts — ${tournee.typeCollecteLibelle} · ${tournee.camionImmatriculation}`} maxWidth={640}
        focusInitial={debutRef}>
        <div className="pilotage-form" ref={debutRef} tabIndex={-1}>
          {requete.isLoading ? (
            <LoadingState label="Chargement des arrêts…" />
          ) : requete.isLoadingError ? (
            <ErrorState message="Impossible de charger les arrêts." onRetry={() => reessayer(requete)} />
          ) : arrets.length === 0 ? (
            <EmptyState title="Aucun arrêt sur cette tournée." />
          ) : (
            <List label="Arrêts de la tournée">
              {arrets.map((a) => (
                <ListRow
                  key={a.id}
                  leading={a.ordre}
                  title={a.residenceNom}
                  trailing={<StatutBadge statut={a.statut} />}
                >
                  {bacs(a.nbConteneurs)}
                </ListRow>
              ))}
            </List>
          )}

          {/* Sans la liste des arrêts, ni l'ordre ni les doublons ne sont vérifiables. */}
          {tournee.statut !== "ANNULEE" && requete.data && (
            <>
              <h3 className="pilotage__titre">Ajouter un arrêt</h3>
              <FormulaireArret tourneeId={tournee.id} ordreSuggere={arrets.length + 1} />
              <div>
                <Button variant="secondary" onClick={() => setSuggestions(true)} disabled={!tournee.zoneId}>
                  Suggérer depuis le calendrier
                </Button>
                {!tournee.zoneId && (
                  <p className="pilotage-form__note">
                    Cette tournée n'a pas de zone : les suggestions du calendrier sont indisponibles.
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* À côté du panneau, pas dedans : elle couvre tout l'écran. */}
      {suggestions && (
        <ModaleSuggestions
          tournee={tournee}
          ordreDepart={arrets.length + 1}
          residencesDesservies={new Set(arrets.map((a) => a.residenceId))}
          onClose={() => setSuggestions(false)}
        />
      )}
    </>
  );
}

// ─────────────────────────────────────────
// AJOUT MANUEL
// ─────────────────────────────────────────

function FormulaireArret({ tourneeId, ordreSuggere }: { tourneeId: number; ordreSuggere: number }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const requeteResidences = useResidences();
  const [residenceId, setResidenceId] = useState("");
  // Vide : on suit la proposition, qui avance à chaque arrêt ajouté.
  const [ordreSaisi, setOrdreSaisi] = useState<string | null>(null);
  const [nbConteneurs, setNbConteneurs] = useState("1");
  const [typesConteneurs, setTypesConteneurs] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const ordre = ordreSaisi ?? String(ordreSuggere);

  const soumettre = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    setErreur("");
    if (!residenceId || !ordre || !nbConteneurs) {
      setErreur("Veuillez remplir tous les champs obligatoires.");
      return;
    }
    setEnvoi(true);
    try {
      await createArret({
        tourneeId,
        residenceId: Number(residenceId),
        ordre: Number(ordre),
        nbConteneurs: Number(nbConteneurs),
        typesConteneurs: typesConteneurs || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["arrets", "tournee", tourneeId] });
      toast.success("Arrêt ajouté.");
      setResidenceId("");
      setOrdreSaisi(null);
      setNbConteneurs("1");
      setTypesConteneurs("");
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de l'ajout de l'arrêt."));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <form className="pilotage-form" onSubmit={soumettre} noValidate>
      {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
      {requeteResidences.isLoadingError && (
        <ErrorState message="Impossible de charger les résidences." onRetry={() => reessayer(requeteResidences)} />
      )}
      <div className="pilotage-form__grille">
        <Select label="Résidence" required placeholder="Sélectionner..."
          options={(requeteResidences.data ?? []).map((r) => ({ value: String(r.id), label: r.nom }))}
          value={residenceId} disabled={requeteResidences.isLoading}
          onChange={(e) => setResidenceId(e.target.value)} />
        <Input label="Ordre" type="number" min={1} required value={ordre}
          onChange={(e) => setOrdreSaisi(e.target.value)} />
        <Input label="Nombre de bacs" type="number" min={1} required value={nbConteneurs}
          onChange={(e) => setNbConteneurs(e.target.value)} />
        <Input label="Types de bacs (optionnel)" value={typesConteneurs}
          onChange={(e) => setTypesConteneurs(e.target.value)} />
      </div>
      <div className="pilotage-form__boutons">
        <Button type="submit" loading={envoi}>Ajouter l'arrêt</Button>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────
// SUGGESTIONS DU CALENDRIER
// GET /calendriers-collecte/residences-a-desservir (lecture seule),
// puis une liste à cocher avant toute création.
// ─────────────────────────────────────────

function ModaleSuggestions({
  tournee, ordreDepart, residencesDesservies, onClose,
}: {
  tournee: Tournee;
  ordreDepart: number;
  residencesDesservies: Set<number>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [reponse, setReponse] = useState<ResidenceADesservir[] | null>(null);
  const [ecartees, setEcartees] = useState<ReadonlySet<number>>(new Set());
  const [chargement, setChargement] = useState(true);
  const [erreurRecherche, setErreurRecherche] = useState("");
  const [erreurCreation, setErreurCreation] = useState("");
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    let abandonne = false;
    (async () => {
      try {
        const resultat = await getResidencesADesservir(
          tournee.zoneId as number, tournee.dateTournee, tournee.typeCollecteId);
        if (!abandonne) setReponse(resultat);
      } catch (err) {
        if (!abandonne) {
          setErreurRecherche(extractErrorMessage(err, "Erreur lors de la recherche des résidences à desservir."));
        }
      } finally {
        if (!abandonne) setChargement(false);
      }
    })();
    return () => { abandonne = true; };
  }, [tournee.zoneId, tournee.dateTournee, tournee.typeCollecteId]);

  // Filtrées à l'affichage : une résidence déjà desservie — y compris créée
  // par une tentative partiellement réussie — n'est jamais reproposée.
  const suggestions = reponse?.filter((r) => !residencesDesservies.has(r.id));
  const aCreer = suggestions?.filter((r) => !ecartees.has(r.id)) ?? [];

  const basculer = (id: number): void =>
    setEcartees((avant) => {
      const apres = new Set(avant);
      if (apres.has(id)) apres.delete(id);
      else apres.add(id);
      return apres;
    });

  const creer = async (): Promise<void> => {
    if (aCreer.length === 0) return;
    setEnvoi(true);
    setErreurCreation("");
    const cle = { queryKey: ["arrets", "tournee", tournee.id] };
    try {
      await Promise.all(aCreer.map((r, i) =>
        createArret({
          tourneeId: tournee.id,
          residenceId: r.id,
          ordre: ordreDepart + i,
          nbConteneurs: r.nbConteneurs ?? 1,
        })));
      await queryClient.invalidateQueries(cle);
      toast.success(`${arretsCrees(aCreer.length)} créé${aCreer.length > 1 ? "s" : ""} depuis le calendrier.`);
      onClose();
    } catch (err) {
      // Un POST par résidence, sans transaction côté backend : une partie a
      // pu réussir. On recharge pour montrer ce qui existe réellement.
      await queryClient.invalidateQueries(cle);
      setErreurCreation(extractErrorMessage(err, "Erreur lors de la création des arrêts."));
      setEnvoi(false);
    }
  };

  return (
    <Modal
      onClose={onClose}
      title="Suggestions du calendrier"
      maxWidth={560}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={envoi}>Annuler</Button>
          <Button onClick={() => void creer()} loading={envoi} disabled={aCreer.length === 0}>
            Créer {arretsCrees(aCreer.length)}
          </Button>
        </>
      }
    >
      <div className="pilotage-form">
        {erreurCreation && <p className="pilotage-form__erreur" role="alert">{erreurCreation}</p>}
        {chargement ? (
          <LoadingState label="Recherche des résidences à desservir…" />
        ) : erreurRecherche ? (
          <ErrorState message={erreurRecherche} />
        ) : suggestions?.length === 0 ? (
          <EmptyState title="Aucune autre résidence à desservir pour cette date et cette zone, d'après le calendrier." />
        ) : (
          suggestions?.map((r) => (
            <Checkbox
              key={r.id}
              checked={!ecartees.has(r.id)}
              onChange={() => basculer(r.id)}
              label={
                <>
                  {r.nom}
                  <span className="pilotage__second">
                    {r.adresse}, {r.codePostal} · {bacs(r.nbConteneurs ?? 1)}
                  </span>
                </>
              }
            />
          ))
        )}
      </div>
    </Modal>
  );
}
