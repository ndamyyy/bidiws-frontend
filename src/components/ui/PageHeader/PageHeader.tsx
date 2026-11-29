// ============================================================
// BIDIWS — PageHeader
// Fichier : src/components/ui/PageHeader/PageHeader.tsx
// ============================================================
//
// En-tête unique d'une page : le seul <h1>, une précision facultative
// (contexte, date, nombre) et les actions de la page.
//
// L'en-tête est une zone : au plus une action `primary` dans `actions`.
// Les autres sont `secondary` ou `ghost`. Une action destructive n'a pas
// sa place ici.
//
// Attention lors de la migration : la TopBar affiche aujourd'hui son
// propre titre. Une page qui adopte PageHeader ne doit pas garder un
// second titre identique au-dessus.

import type { ReactNode } from "react";
import "./PageHeader.css";

export interface PageHeaderProps {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="ui-page-header">
      <div className="ui-page-header__text">
        <h1 className="ui-page-header__title">{title}</h1>
        {subtitle && <p className="ui-page-header__subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="ui-page-header__actions">{actions}</div>}
    </header>
  );
}
