// ============================================================
// BIDIWS — Focus clavier dans un panneau modal
// Fichier : src/utils/focus.ts
// ============================================================
//
// Partagé par Modal et le menu mobile.

const FOCALISABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
  'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Un élément masqué (input de fichier en display:none) ne peut pas
// recevoir le focus et casserait le cycle du Tab.
export const elementsFocalisables = (racine: HTMLElement): HTMLElement[] =>
  [...racine.querySelectorAll<HTMLElement>(FOCALISABLES)].filter(
    (el) => el.style.display !== "none" && !el.closest("[hidden]")
  );

/** À appeler sur la touche Tab : le focus boucle à l'intérieur de `racine`. */
export const retenirFocus = (e: KeyboardEvent, racine: HTMLElement): void => {
  const elements = elementsFocalisables(racine);
  if (elements.length === 0) {
    e.preventDefault();
    racine.focus();
    return;
  }
  const premier = elements[0];
  const dernier = elements[elements.length - 1];
  const actif = document.activeElement;
  const dehors = !racine.contains(actif) || actif === racine;

  if (e.shiftKey && (dehors || actif === premier)) {
    e.preventDefault();
    dernier.focus();
  } else if (!e.shiftKey && (dehors || actif === dernier)) {
    e.preventDefault();
    premier.focus();
  }
};
