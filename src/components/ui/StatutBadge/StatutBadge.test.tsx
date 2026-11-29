import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { StatutBadge } from "./StatutBadge";
import type { Statut } from "../../../utils/statuts";

// Recopié des enums du backend (StatutTournee, StatutArret, StatutSignalement).
const ATTENDUS: [Statut, string][] = [
  ["PLANIFIEE", "Planifiée"],
  ["EN_COURS", "En cours"],
  ["TERMINEE", "Terminée"],
  ["ANNULEE", "Annulée"],
  ["EN_ATTENTE", "En attente"],
  ["EN_APPROCHE", "En approche"],
  ["COLLECTE_PROBABLE", "Probable"],
  ["COLLECTE_CONFIRMEE", "Confirmé"],
  ["INCIDENT", "Incident"],
  ["OUVERT", "Ouvert"],
  ["EN_TRAITEMENT", "En traitement"],
  ["RESOLU", "Résolu"],
  ["CLOS", "Clos"],
];

describe("StatutBadge", () => {
  it.each(ATTENDUS)("écrit en toutes lettres le statut %s", (statut, libelle) => {
    const { container } = render(<StatutBadge statut={statut} />);
    expect(container.textContent).toBe(libelle);
  });

  it("montre tel quel un statut inconnu, sans le faire passer pour un autre", () => {
    const inconnu = "SUSPENDUE" as Statut;
    const { container } = render(<StatutBadge statut={inconnu} />);
    const badge = container.querySelector("[data-statut]");
    expect(badge?.textContent).toBe("SUSPENDUE");
    expect(badge?.className).toContain("neutral");
  });
});
