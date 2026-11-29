// ============================================================
// BIDIWS — ActionMenu
// Fichier : src/components/ui/ActionMenu/ActionMenu.tsx
// ============================================================
//
// Actions secondaires d'une ligne ou d'un panneau, derrière un bouton
// « ⋮ ». Ne jamais y cacher l'action primaire. Les actions destructives
// vont en dernier, séparées, et restent confirmées par l'appelant.
//
// Clavier : Entrée / Espace / ↓ ouvrent sur la première entrée, ↑ sur la
// dernière ; ↑ ↓ Début Fin parcourent ; Échap referme et rend le focus ;
// Tab referme. S'ouvre vers le haut quand la place manque en dessous : en
// bas de page, la mise en page couperait la liste sans défilement possible.

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../Button/Button";
import { IconButton } from "../IconButton/IconButton";
import "./ActionMenu.css";

export interface ActionMenuItem {
  label: string;
  onSelect: () => void;
  tone?: "danger";
}

export interface ActionMenuProps {
  /** Nom du bouton : préciser la cible (« Actions pour AB-123-CD »). */
  label: string;
  items: ActionMenuItem[];
  /** Une action de la ligne est en cours. */
  busy?: boolean;
}

const POINTS = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" />
  </svg>
);

export function ActionMenu({ label, items, busy = false }: ActionMenuProps) {
  const [ouvert, setOuvert] = useState<"premier" | "dernier" | null>(null);
  const racineRef = useRef<HTMLDivElement>(null);
  const boutonRef = useRef<HTMLButtonElement>(null);
  const listeRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const entrees = (): HTMLButtonElement[] =>
    [...(racineRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];

  const fermer = (rendreLeFocus: boolean): void => {
    setOuvert(null);
    if (rendreLeFocus) boutonRef.current?.focus();
  };

  // Avant l'affichage, et avant la prise de focus.
  useLayoutEffect(() => {
    const liste = listeRef.current;
    const bouton = boutonRef.current;
    if (!ouvert || !liste || !bouton) return;
    const { top, bottom } = bouton.getBoundingClientRect();
    const hauteur = liste.offsetHeight + 8;
    liste.classList.toggle("ui-menu__list--haut", bottom + hauteur > window.innerHeight && top > hauteur);
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert) return;
    const liste = entrees();
    liste[ouvert === "premier" ? 0 : liste.length - 1]?.focus();

    const dehors = (e: PointerEvent): void => {
      if (!racineRef.current?.contains(e.target as Node)) setOuvert(null);
    };
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [ouvert]);

  const clavierBouton = (e: KeyboardEvent): void => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    setOuvert(e.key === "ArrowDown" ? "premier" : "dernier");
  };

  const clavierMenu = (e: KeyboardEvent): void => {
    const liste = entrees();
    const index = liste.indexOf(document.activeElement as HTMLButtonElement);
    const aller = (i: number): void => {
      e.preventDefault();
      liste[(i + liste.length) % liste.length]?.focus();
    };
    if (e.key === "ArrowDown") aller(index + 1);
    else if (e.key === "ArrowUp") aller(index - 1);
    else if (e.key === "Home") aller(0);
    else if (e.key === "End") aller(liste.length - 1);
    else if (e.key === "Escape") {
      // Ne pas fermer aussi la fenêtre qui contient le menu.
      e.preventDefault();
      e.stopPropagation();
      fermer(true);
    } else if (e.key === "Tab") fermer(true);
  };

  const choisir = (item: ActionMenuItem): void => {
    // Le focus revient au bouton AVANT l'action : une fenêtre ouverte par
    // elle le retrouvera à sa fermeture.
    fermer(true);
    item.onSelect();
  };

  const ordonnees = [...items.filter((i) => i.tone !== "danger"), ...items.filter((i) => i.tone === "danger")];

  return (
    <div className="ui-menu" ref={racineRef}>
      <IconButton
        ref={boutonRef}
        label={label}
        size="sm"
        icon={POINTS}
        loading={busy}
        aria-haspopup="menu"
        aria-expanded={ouvert !== null}
        aria-controls={ouvert ? menuId : undefined}
        onClick={() => setOuvert((o) => (o ? null : "premier"))}
        onKeyDown={clavierBouton}
      />
      {ouvert && (
        <div ref={listeRef} className="ui-menu__list" role="menu" id={menuId} aria-label={label} onKeyDown={clavierMenu}>
          {ordonnees.map((item, i) => (
            <div
              key={item.label}
              role="none"
              className={item.tone === "danger" && i > 0 && ordonnees[i - 1].tone !== "danger" ? "ui-menu__separate" : undefined}
            >
              <Button
                variant={item.tone === "danger" ? "danger" : "ghost"}
                fullWidth
                role="menuitem"
                tabIndex={-1}
                onClick={() => choisir(item)}
              >
                {item.label}
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
