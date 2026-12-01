// ============================================================
// BIDIWS — Layout
// Fichier : src/components/layout/Layout/Layout.tsx
// ============================================================

import { Suspense, useCallback, useRef, useState, type MouseEvent } from "react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../SideBar/SideBar";
import TopBar from "../TopBar/TopBar";
import { ErrorBoundary } from "../../ErrorBoundary/ErrorBoundary";
import { LoadingState } from "../../ui/LoadingState/LoadingState";
import "./Layout.css";
import { estLargeurMobile, useEstMobile } from "../../../hooks/useEstMobile";
import { useTiroirModal } from "../../../hooks/useTiroirModal";

const ID_CONTENU = "contenu-principal";

// ─────────────────────────────────────────
// COMPOSANT
// Sidebar ouverte par défaut en desktop (repliable via le bouton menu
// de la TopBar, redimensionne le contenu) ; fermée par défaut en
// dessous de 768px, où elle devient un tiroir en overlay ouvert via le
// même bouton et refermé au clic sur le fond ou au choix d'une page.
// ─────────────────────────────────────────

export default function Layout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(() => !estLargeurMobile());

  // En mobile, le menu ouvert recouvre la page : il retient le focus et
  // le reste devient inerte (hors de portée du clavier et des lecteurs
  // d'écran).
  const estMobile = useEstMobile();
  const menuModal = estMobile && sidebarOpen;
  const menuRef = useRef<HTMLElement>(null);
  const boutonMenuRef = useRef<HTMLButtonElement>(null);
  const contenuRef = useRef<HTMLElement>(null);
  const fermerMenu = useCallback(() => setSidebarOpen(false), []);
  useTiroirModal({ modal: menuModal, ouvert: sidebarOpen, panneauRef: menuRef, retourRef: boutonMenuRef, onClose: fermerMenu });

  // Le lien ne doit pas modifier l'adresse : avec HashRouter,
  // « #contenu-principal » serait lu comme une route et renverrait à la
  // connexion.
  const allerAuContenu = (e: MouseEvent): void => {
    e.preventDefault();
    contenuRef.current?.focus();
  };

  // Referme le tiroir au changement de page, mobile uniquement — sur
  // desktop la sidebar est un choix persistant de l'utilisateur, pas
  // un overlay à escamoter. Ajustement d'état pendant le rendu plutôt
  // qu'un effet, pour éviter un rendu en cascade (pattern recommandé
  // React quand l'état dépend d'une prop).
  const [prevPathname, setPrevPathname] = useState(location.pathname);
  if (location.pathname !== prevPathname) {
    setPrevPathname(location.pathname);
    if (estLargeurMobile()) {
      setSidebarOpen(false);
    }
  }

  return (
    <div className={`layout ${!sidebarOpen ? "layout--sidebar-closed" : ""}`}>
      {/* ── Premier élément au clavier : passer le menu et la barre ── */}
      <a className="lien-evitement" href={`#${ID_CONTENU}`} onClick={allerAuContenu} inert={menuModal}>
        Aller au contenu principal
      </a>

      {/* ── Sidebar fixe à gauche (tiroir en mobile, repliable en desktop) ── */}
      <Sidebar ref={menuRef} isOpen={sidebarOpen} modal={menuModal} onClose={fermerMenu} />

      {/* ── Contenu principal ── */}
      <div className="layout__main" inert={menuModal}>

        {/* ── TopBar fixe en haut ── */}
        <TopBar menuButtonRef={boutonMenuRef} onMenuClick={() => setSidebarOpen(o => !o)} isSidebarOpen={sidebarOpen} />

        {/* ── Pages (Outlet = la page active) ── */}
        <main className="layout__content" id={ID_CONTENU} ref={contenuRef} tabIndex={-1}>
          <ErrorBoundary>
            {/* La clé remonte la page à chaque changement d'adresse. */}
            <Suspense key={location.pathname} fallback={<LoadingState layout="page" />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>

      </div>

    </div>
  );
}
