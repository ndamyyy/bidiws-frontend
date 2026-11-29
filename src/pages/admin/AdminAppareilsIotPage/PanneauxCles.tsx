// ============================================================
// BIDIWS — Clés API des appareils IoT
// Fichier : src/pages/admin/AdminAppareilsIotPage/PanneauxCles.tsx
// Une clé n'est communiquée qu'une fois par le serveur. Ces panneaux
// restent dans la page (pas de fenêtre fermable d'un Échap) :
//   - CleApiReveal : une clé à la fois, à copier ;
//   - PanneauImport : les clés d'un import ne sont jamais affichées,
//     seulement téléchargées dans un fichier.
// ============================================================

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useConfirm } from "../../../hooks/useConfirm";
import { importerAppareilsIotCsv } from "../../../api/appareils-iot.api";
import { extractErrorMessage } from "../../../utils/extractErrorMessage";
import { Button } from "../../../components/ui/Button/Button";
import { DataTable } from "../../../components/ui/DataTable/DataTable";
import type { AppareilIotCreeResponse, AppareilIotImportResultat } from "../../../types";

const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? "s" : ""}`;

// ─────────────────────────────────────────
// RÉVÉLATION UNIQUE
// ─────────────────────────────────────────

export function CleApiReveal({ cree, onClose }: { cree: AppareilIotCreeResponse; onClose: () => void }) {
  const [copie, setCopie] = useState(false);
  const [copieEchouee, setCopieEchouee] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const cleRef = useRef<HTMLElement>(null);

  useEffect(() => {
    sectionRef.current?.focus();
  }, []);

  const copier = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(cree.cleApi);
      setCopie(true);
      setCopieEchouee(false);
    } catch {
      // Copie refusée par le navigateur : on sélectionne la clé plutôt que
      // de laisser croire que la copie a réussi.
      setCopieEchouee(true);
      if (cleRef.current) {
        const plage = document.createRange();
        plage.selectNodeContents(cleRef.current);
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(plage);
      }
    }
  };

  return (
    <section className="appareils__panneau appareils__panneau--cle pilotage-form" ref={sectionRef}
      tabIndex={-1} aria-label="Clé API générée">
      <h2 className="pilotage__titre">Clé API générée pour « {cree.identifiantMateriel} »</h2>
      <p className="pilotage-form__note">
        Cette clé ne sera plus jamais affichée. Copiez-la maintenant et transmettez-la pour la configurer
        sur l'appareil.
      </p>
      <code className="appareils__cle" ref={cleRef}>{cree.cleApi}</code>
      {copieEchouee && (
        <p className="pilotage-form__erreur" role="alert">
          Copie automatique impossible : la clé est sélectionnée ci-dessus, copiez-la avec Ctrl+C.
        </p>
      )}
      <p className="sr-only" role="status">{copie ? "Clé API copiée" : ""}</p>
      <div className="pilotage-form__boutons">
        <Button variant="secondary" onClick={onClose}>J'ai copié la clé, fermer</Button>
        <Button onClick={() => void copier()}>{copie ? "Copiée ✓" : "Copier la clé"}</Button>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────
// IMPORT CSV
// Une ligne par appareil : identifiantMateriel,typeAppareil,conteneurId,camionId
// ─────────────────────────────────────────

export function PanneauImport({ onImporte, onClose }: { onImporte: () => void; onClose: () => void }) {
  const confirmer = useConfirm();
  const champRef = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [resultat, setResultat] = useState<AppareilIotImportResultat | null>(null);
  const [telechargees, setTelechargees] = useState(false);

  const importer = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const fichier = e.target.files?.[0];
    e.target.value = ""; // permet de resélectionner le même fichier après un échec
    if (!fichier) return;
    setErreur("");
    setResultat(null);
    setEnvoi(true);
    try {
      setResultat(await importerAppareilsIotCsv(fichier));
      setTelechargees(false);
      onImporte();
    } catch (err) {
      setErreur(extractErrorMessage(err, "Erreur lors de l'import du fichier."));
    } finally {
      setEnvoi(false);
    }
  };

  // Rien ne reste dans le DOM : lien temporaire, URL révoquée aussitôt.
  const telecharger = (): void => {
    if (!resultat || resultat.crees.length === 0) return;
    const lignes = ["identifiantMateriel,cleApi",
      ...resultat.crees.map((c) => `${c.identifiantMateriel},${c.cleApi}`)];
    const url = URL.createObjectURL(new Blob([lignes.join("\n")], { type: "text/csv;charset=utf-8;" }));
    const lien = document.createElement("a");
    lien.href = url;
    lien.download = `appareils-iot-cles-${Date.now()}.csv`;
    document.body.appendChild(lien);
    lien.click();
    lien.remove();
    URL.revokeObjectURL(url);
    setTelechargees(true);
  };

  const fermer = async (): Promise<void> => {
    if (resultat && resultat.crees.length > 0 && !telechargees) {
      const accord = await confirmer({
        titre: "Fermer sans télécharger les clés ?",
        message: "Les clés de ces appareils ne pourront plus être récupérées : il faudrait les régénérer une par une.",
        libelleAction: "Fermer sans les clés",
        libelleRetour: "Retour",
      });
      if (!accord) return;
    }
    onClose();
  };

  return (
    <section className="appareils__panneau pilotage-form" aria-label="Import CSV">
      <h2 className="pilotage__titre">Importer un fichier CSV</h2>
      <p className="pilotage-form__note">
        Une ligne par appareil, en-tête obligatoire : identifiantMateriel,typeAppareil,conteneurId,camionId
        (conteneurId ou camionId laissé vide selon le rattachement).
      </p>
      {erreur && <p className="pilotage-form__erreur" role="alert">{erreur}</p>}
      <input ref={champRef} type="file" accept=".csv,text/csv" hidden aria-label="Fichier CSV"
        onChange={(e) => void importer(e)} />

      {resultat && (
        <>
          <p role="status">
            {pluriel(resultat.crees.length, "appareil")} créé{resultat.crees.length > 1 ? "s" : ""}
            {resultat.echecs.length > 0 && ` · ${pluriel(resultat.echecs.length, "échec")}`}
          </p>
          {resultat.crees.length > 0 && (
            <p className="pilotage-form__note">
              {telechargees
                ? "Fichier des clés téléchargé. Vérifiez qu'il est bien enregistré avant de fermer."
                : "Les clés ne seront plus disponibles après la fermeture de ce résumé : téléchargez-les maintenant."}
            </p>
          )}
          {resultat.echecs.length > 0 && (
            <DataTable
              label="Lignes en échec"
              rows={resultat.echecs.map((echec, i) => ({ ...echec, cle: i }))}
              rowKey={(l) => l.cle}
              columns={[
                { key: "ligne", header: "Ligne", cell: (l) => `Ligne ${l.ligne}` },
                { key: "id", header: "Identifiant", cell: (l) => l.identifiantMateriel || "(identifiant manquant)" },
                { key: "raison", header: "Raison", cell: (l) => l.raison },
              ]}
            />
          )}
        </>
      )}

      <div className="pilotage-form__boutons">
        <Button variant="secondary" onClick={() => void fermer()} disabled={envoi}>
          {resultat ? "Fermer le résumé" : "Fermer l'import"}
        </Button>
        {!resultat ? (
          <Button onClick={() => champRef.current?.click()} loading={envoi}>Choisir un fichier CSV</Button>
        ) : resultat.crees.length > 0 ? (
          <Button onClick={telecharger}>Télécharger les clés ({resultat.crees.length})</Button>
        ) : (
          <Button onClick={() => champRef.current?.click()} loading={envoi}>Choisir un autre fichier</Button>
        )}
      </div>
    </section>
  );
}
