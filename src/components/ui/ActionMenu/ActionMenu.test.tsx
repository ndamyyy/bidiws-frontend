import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ActionMenu } from "./ActionMenu";
import { Modal } from "../Modal/Modal";

const bouton = () => screen.getByRole("button", { name: "Actions pour X" });
const focus = () => document.activeElement?.textContent;

const monter = (onSelect = vi.fn()) => {
  render(
    <ActionMenu
      label="Actions pour X"
      items={[
        { label: "Désactiver", tone: "danger", onSelect },
        { label: "Modifier", onSelect },
        { label: "Voir", onSelect },
      ]}
    />
  );
  return onSelect;
};

describe("ActionMenu au clavier", () => {
  it("s'ouvre sur la première entrée et place l'action destructive en dernier", async () => {
    monter();
    bouton().focus();
    await userEvent.keyboard("{Enter}");

    expect(screen.getAllByRole("menuitem").map((e) => e.textContent)).toEqual(["Modifier", "Voir", "Désactiver"]);
    expect(focus()).toBe("Modifier");
  });

  it("se parcourt avec les flèches, Début et Fin", async () => {
    monter();
    bouton().focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(focus()).toBe("Désactiver");
    await userEvent.keyboard("{ArrowDown}");
    expect(focus()).toBe("Modifier");
    await userEvent.keyboard("{End}");
    expect(focus()).toBe("Désactiver");
    await userEvent.keyboard("{Home}");
    expect(focus()).toBe("Modifier");
  });

  it("se ferme avec Échap et rend le focus à son bouton, sans rien exécuter", async () => {
    const onSelect = monter();
    await userEvent.click(bouton());
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(bouton());
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("s'ouvre vers le haut quand la place manque en dessous", async () => {
    monter();
    // jsdom ne met rien en page : on place le bouton en bas de la fenêtre.
    const bas = window.innerHeight - 10;
    vi.spyOn(bouton(), "getBoundingClientRect").mockReturnValue({ top: bas - 44, bottom: bas } as DOMRect);
    const hauteur = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(160);

    await userEvent.click(bouton());

    expect(screen.getByRole("menu").classList.contains("ui-menu__list--haut")).toBe(true);
    hauteur.mockRestore();
  });

  it("n'exécute qu'une fois l'entrée choisie", async () => {
    const onSelect = monter();
    await userEvent.click(bouton());
    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("fenêtres empilées", () => {
  it("Échap ne ferme que la fenêtre du dessus", async () => {
    const fermerDessous = vi.fn();
    const fermerDessus = vi.fn();
    const ecran = (confirmation: boolean) => (
      <Modal title="Panneau" onClose={fermerDessous}>
        {confirmation && <Modal title="Confirmation" onClose={fermerDessus}>texte</Modal>}
      </Modal>
    );
    // Comme dans l'application : la seconde s'ouvre après la première.
    const { rerender } = render(ecran(false));
    rerender(ecran(true));

    await userEvent.keyboard("{Escape}");
    expect(fermerDessus).toHaveBeenCalledTimes(1);
    expect(fermerDessous).not.toHaveBeenCalled();

    rerender(ecran(false));
    await userEvent.keyboard("{Escape}");
    expect(fermerDessous).toHaveBeenCalledTimes(1);
  });
});
