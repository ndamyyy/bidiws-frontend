import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FormField } from "./FormField";
import { Input } from "../Input/Input";
import { Select } from "../Select/Select";
import { EmptyState } from "../EmptyState/EmptyState";
import { ErrorState } from "../ErrorState/ErrorState";
import { LoadingState } from "../LoadingState/LoadingState";
import { PageHeader } from "../PageHeader/PageHeader";

const description = (element: HTMLElement): string =>
  (element.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? `(id introuvable : ${id})`)
    .join(" | ");

describe("FormField", () => {
  it("relie le libellé, l'aide et l'erreur au contrôle", () => {
    render(
      <FormField label="Description" hint="500 caractères au plus" error="Champ obligatoire" required>
        {(control) => <textarea {...control} />}
      </FormField>
    );

    const champ = screen.getByLabelText(/Description/);
    expect(champ.tagName).toBe("TEXTAREA");
    expect(champ.getAttribute("aria-invalid")).toBe("true");
    expect(champ.getAttribute("aria-required")).toBe("true");
    expect(description(champ)).toBe("500 caractères au plus | Champ obligatoire");
  });

  it("annonce une erreur qui apparaît après coup", () => {
    const rendu = (erreur?: string) => (
      <FormField label="Code" error={erreur}>{(control) => <input {...control} />}</FormField>
    );
    const { container, rerender } = render(rendu());
    const region = container.querySelector("[aria-live]");

    expect(screen.getByLabelText("Code").hasAttribute("aria-invalid")).toBe(false);
    rerender(rendu("Code déjà utilisé"));

    // La même région, présente avant l'erreur, reçoit le message.
    expect(container.querySelector("[aria-live]")).toBe(region);
    expect(region?.textContent).toBe("Code déjà utilisé");
  });
});

describe("Input et Select", () => {
  it("conservent les descriptions déjà posées et y ajoutent l'erreur", () => {
    render(
      <>
        <p id="externe">Format international</p>
        <Input label="Téléphone" aria-describedby="externe" error="Numéro incomplet" />
      </>
    );
    expect(description(screen.getByLabelText("Téléphone"))).toBe("Format international | Numéro incomplet");
  });

  it("transmettent la saisie et les attributs natifs", async () => {
    const saisir = vi.fn();
    const choisir = vi.fn();
    render(
      <>
        <Input label="Nom" required onChange={saisir} />
        <Select aria-label="Jour" options={[{ value: "1", label: "Lundi" }]} placeholder="Jour…" onChange={choisir} />
      </>
    );

    await userEvent.type(screen.getByLabelText("Nom"), "Ba");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Jour" }), "1");

    expect((screen.getByLabelText("Nom") as HTMLInputElement).required).toBe(true);
    expect(saisir).toHaveBeenCalledTimes(2);
    expect(choisir).toHaveBeenCalledTimes(1);
  });
});

describe("états de page", () => {
  it("LoadingState s'annonce une seule fois, avec son libellé", () => {
    render(<LoadingState label="Chargement des arrêts…" />);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("Chargement des arrêts…");
  });

  it("ErrorState alerte et propose de réessayer seulement si c'est possible", async () => {
    const reessayer = vi.fn();
    const { rerender } = render(<ErrorState message="Impossible de charger." onRetry={reessayer} />);
    expect(screen.getByRole("alert").textContent).toContain("Impossible de charger.");
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(reessayer).toHaveBeenCalledTimes(1);

    rerender(<ErrorState message="Accès refusé." />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("EmptyState n'est pas annoncé comme une erreur", () => {
    render(<EmptyState title="Aucune tournée" description="Rien n'est prévu aujourd'hui." />);
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Aucune tournée")).toBeTruthy();
  });

  it("PageHeader porte l'unique titre de niveau 1", () => {
    render(<PageHeader title="Tournées" subtitle="3 aujourd'hui" actions={<button>Créer</button>} />);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["Tournées"]);
    expect(screen.getByRole("button", { name: "Créer" })).toBeTruthy();
  });
});
