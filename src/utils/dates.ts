// ============================================================
// BIDIWS — Formatage des dates et heures
// Fichier : src/utils/dates.ts
// ============================================================
//
// Formats envoyés par le backend :
//   LocalDate      "2026-11-28"
//   LocalTime      "07:30" ou "07:30:00"
//   LocalDateTime  "2026-11-28T15:04:16.86285"   (sans fuseau)
//
// new Date() ne convient à aucun : "07:30" donne une date invalide,
// "2026-11-28" est lu en UTC (la veille à l'ouest de Greenwich) et les
// décimales au-delà de la milliseconde ne sont pas garanties. Les
// valeurs sans fuseau sont donc découpées ici et lues en heure locale.

/** Repli par défaut pour une valeur absente ou illisible. */
export const VALEUR_ABSENTE = "—";

type Valeur = string | null | undefined;

const HEURE = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_HEURE =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:?\d{2})?$/i;

const surDeuxChiffres = (n: number): string => String(n).padStart(2, "0");

/** "HH:mm" en heure locale, pour un instant produit par l'application. */
export const heureLocale = (date: Date): string =>
  `${surDeuxChiffres(date.getHours())}:${surDeuxChiffres(date.getMinutes())}`;

const heureValide = (h: number, min: number, s: number): boolean => h < 24 && min < 60 && s < 60;

// null si la date n'existe pas (31 février) : Date la décalerait en silence.
const construireDate = (a: number, m: number, j: number, h = 0, min = 0, s = 0): Date | null => {
  if (!heureValide(h, min, s)) return null;
  const date = new Date(2000, 0, 1, h, min, s);
  date.setFullYear(a, m - 1, j);
  return date.getFullYear() === a && date.getMonth() === m - 1 && date.getDate() === j ? date : null;
};

/** Lit une date ou une date-heure ISO. Une heure seule n'est pas une date. */
export function lireDate(valeur: Valeur): Date | null {
  if (!valeur) return null;

  const date = DATE.exec(valeur);
  if (date) return construireDate(Number(date[1]), Number(date[2]), Number(date[3]));

  const dateHeure = DATE_HEURE.exec(valeur);
  if (!dateHeure) return null;
  const [, a, m, j, h, min, s = "0", decimales = "", fuseau] = dateHeure;
  const locale = construireDate(Number(a), Number(m), Number(j), Number(h), Number(min), Number(s));
  if (!locale || !fuseau) return locale;

  const millisecondes = decimales.padEnd(3, "0").slice(0, 3);
  const instant = new Date(`${a}-${m}-${j}T${h}:${min}:${surDeuxChiffres(Number(s))}.${millisecondes}${fuseau}`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

/** "HH:mm" à partir d'une heure seule ou d'une date-heure. */
export function formatHeure(valeur: Valeur, repli: string = VALEUR_ABSENTE): string {
  if (!valeur) return repli;

  const heure = HEURE.exec(valeur);
  if (heure) {
    const [, h, min, s = "0"] = heure;
    return heureValide(Number(h), Number(min), Number(s)) ? `${h}:${min}` : repli;
  }

  // Une date seule ne porte pas d'heure : ne pas afficher "00:00".
  if (!DATE_HEURE.test(valeur)) return repli;
  const date = lireDate(valeur);
  return date ? heureLocale(date) : repli;
}

const FORMAT_DATE_COURT: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" };

/** "samedi 28 novembre 2026". */
export const FORMAT_DATE_LONGUE: Intl.DateTimeFormatOptions = {
  weekday: "long", day: "numeric", month: "long", year: "numeric",
};

/** Date en français, "28/11/2026" par défaut. */
export function formatDate(
  valeur: Valeur,
  options: Intl.DateTimeFormatOptions = FORMAT_DATE_COURT,
  repli: string = VALEUR_ABSENTE
): string {
  const date = lireDate(valeur);
  return date ? date.toLocaleDateString("fr-FR", options) : repli;
}

/** "28/11/2026 à 15:04". Sans heure dans la valeur, la date seule. */
export function formatDateHeure(
  valeur: Valeur,
  optionsDate: Intl.DateTimeFormatOptions = FORMAT_DATE_COURT,
  repli: string = VALEUR_ABSENTE
): string {
  const jour = formatDate(valeur, optionsDate, "");
  if (!jour) return repli;
  const heure = formatHeure(valeur, "");
  return heure ? `${jour} à ${heure}` : jour;
}

/** "YYYY-MM-DD" en heure locale (toISOString() donnerait le jour UTC). */
export function dateDuJourISO(maintenant: Date = new Date()): string {
  return `${maintenant.getFullYear()}-${surDeuxChiffres(maintenant.getMonth() + 1)}-${surDeuxChiffres(maintenant.getDate())}`;
}
