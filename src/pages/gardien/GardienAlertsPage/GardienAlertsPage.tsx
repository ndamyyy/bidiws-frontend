// ============================================================
// BIDIWS — GardienAlertsPage
// Fichier : src/pages/gardien/GardienAlertsPage/GardienAlertsPage.tsx
// Toutes les alertes du gardien (l'accueil n'en montre qu'un aperçu).
// ============================================================

import { CentreNotifications } from "../../../components/CentreNotifications/CentreNotifications";

export default function GardienAlertsPage() {
  return <CentreNotifications sorte="alerte" />;
}
