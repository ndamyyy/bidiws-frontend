// ============================================================
// BIDIWS — Lecture du contenu d'un jeton JWT
// Fichier : src/utils/jeton.ts
// ============================================================
//
// Lecture seule : la signature n'est pas vérifiée, c'est le rôle du
// backend. On ne s'en sert que pour savoir pour QUI le jeton partirait.

export const lireChargeJeton = (jwt: string): Record<string, unknown> | null => {
  try {
    const charge: unknown = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof charge === "object" && charge !== null ? (charge as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** Identifiant de l'utilisateur : le backend le place dans `sub`
 * (JwtService.generateToken) et s'en sert pour authentifier. */
export const lireSujetJeton = (jwt: string | null): number | null => {
  const sujet = jwt ? lireChargeJeton(jwt)?.sub : undefined;
  const id = typeof sujet === "string" ? Number(sujet) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
