// ============================================================
// BIDIWS — HistoriquePassages (gardien et habitant)
// Fichier : src/components/HistoriquePassages/HistoriquePassages.tsx
// ============================================================

import { Disclosure } from "../ui/Disclosure/Disclosure";
import { List, ListRow } from "../ui/List/List";
import { StatutBadge } from "../ui/StatutBadge/StatutBadge";
import { formatDate, formatHeure } from "../../utils/dates";
import { MODE_DETECTION_LABEL, type Passage } from "../../utils/passages";
import type { Arret } from "../../types";
import "./HistoriquePassages.css";

const jourLisible = (jour: string): string => {
  const texte = formatDate(jour, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
};

export function HistoriquePassages({ dates, sansDate }: { dates: Passage[]; sansDate: Arret[] }) {
  return (
    <>
      {dates.length > 0 ? (
        <List label="Passages datés">
          {dates.map(({ arret, jour, tournee }) => (
            <ListRow key={arret.id} title={jourLisible(jour)} trailing={<StatutBadge statut={arret.statut} />}>
              {[
                tournee?.typeCollecteLibelle,
                arret.heureCollecte && `collecté à ${formatHeure(arret.heureCollecte)}`,
                arret.modeDetection && (MODE_DETECTION_LABEL[arret.modeDetection] ?? arret.modeDetection),
              ].filter(Boolean).join(" · ")}
            </ListRow>
          ))}
        </List>
      ) : (
        <p className="historique__note">Aucun passage daté pour le moment.</p>
      )}

      {sansDate.length > 0 && (
        <Disclosure summary={`${sansDate.length} arrêt${sansDate.length > 1 ? "s" : ""} sans date communiquée`}>
          <p className="historique__note">
            La date de ces arrêts n'est pas disponible : on ne peut pas dire quand ils ont eu lieu ou auront lieu.
          </p>
          <List label="Arrêts sans date">
            {sansDate.map((arret) => (
              <ListRow key={arret.id} title="Date non communiquée" trailing={<StatutBadge statut={arret.statut} />} />
            ))}
          </List>
        </Disclosure>
      )}
    </>
  );
}
