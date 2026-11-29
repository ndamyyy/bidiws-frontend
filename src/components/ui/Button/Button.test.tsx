import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./Button";
import { IconButton } from "../IconButton/IconButton";

const icone = <svg data-testid="icone" />;

describe("Button", () => {
  it("ne soumet un formulaire que si on le demande", async () => {
    const soumettre = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={soumettre}>
        <Button>Aide</Button>
        <Button type="submit">Envoyer</Button>
      </form>
    );

    await userEvent.click(screen.getByRole("button", { name: "Aide" }));
    expect(soumettre).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(soumettre).toHaveBeenCalledTimes(1);
  });

  it("en chargement, garde son nom, s'annonce occupé et bloque le double envoi", async () => {
    const cliquer = vi.fn();
    render(<Button loading icon={icone} onClick={cliquer}>Valider</Button>);

    // Le nom reste « Valider » : l'indicateur n'y ajoute rien.
    const bouton = screen.getByRole("button", { name: "Valider" });
    await userEvent.click(bouton);

    expect(bouton.getAttribute("aria-busy")).toBe("true");
    expect((bouton as HTMLButtonElement).disabled).toBe(true);
    expect(cliquer).not.toHaveBeenCalled();
    expect(screen.queryByTestId("icone")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("ne pose pas aria-busy au repos, et ne laisse pas l'icône dans le nom", () => {
    render(<Button icon={<span>★</span>}>Démarrer</Button>);
    const bouton = screen.getByRole("button", { name: "Démarrer" });
    expect(bouton.hasAttribute("aria-busy")).toBe(false);
  });

  it("sans texte, porte le libellé fourni et un format carré", () => {
    render(<Button variant="danger" size="sm" icon={icone} aria-label="Signaler un incident" />);
    expect(screen.getByRole("button", { name: "Signaler un incident" }).className).toContain("ui-btn--icon-only");
  });
});

describe("IconButton", () => {
  it("expose son libellé comme nom et comme infobulle, avec ses états", () => {
    render(<IconButton label="Fermer le panneau" icon={icone} aria-expanded />);
    const bouton = screen.getByRole("button", { name: "Fermer le panneau" });
    expect(bouton.getAttribute("title")).toBe("Fermer le panneau");
    expect(bouton.getAttribute("aria-expanded")).toBe("true");
    expect(bouton.getAttribute("type")).toBe("button");
    expect(bouton.className).toContain("ui-btn--icon");
  });

  it("reprend le style destructif avec tone=danger", () => {
    render(<IconButton label="Retirer la photo" icon={icone} tone="danger" />);
    expect(screen.getByRole("button").className).toContain("ui-btn--danger");
  });
});

// Contrôles de typage, vérifiés par « tsc -b » : chaque ligne marquée
// doit être refusée, sinon la compilation échoue.
export const casRefusesAuTypage = () => (
  <>
    {/* @ts-expect-error — une icône seule exige un aria-label */}
    <Button variant="icon" icon={icone} />
    {/* @ts-expect-error — un bouton sans texte exige un nom, quelle que soit la variante */}
    <Button variant="danger" icon={icone} />
    {/* @ts-expect-error — la variante icon n'accepte pas de texte */}
    <Button variant="icon" icon={icone} aria-label="Fermer">Fermer</Button>
    {/* @ts-expect-error — IconButton exige un libellé */}
    <IconButton icon={icone} />
  </>
);
