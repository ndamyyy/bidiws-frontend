/** Points de rupture, en pixels, mobile d'abord. Miroir des jetons
 * --ds-bp-* de tokens/primitives.css (une variable CSS ne peut pas
 * servir dans une media query). */
export const BREAKPOINTS = {
  sm: 480,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;
