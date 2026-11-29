import { describe, expect, it } from "vitest";
import { dateDuJourISO, formatDate, formatDateHeure, formatHeure, lireDate } from "./dates";

describe("formatHeure", () => {
  it("lit une heure seule, avec ou sans secondes", () => {
    expect(formatHeure("07:30")).toBe("07:30");
    expect(formatHeure("07:30:00")).toBe("07:30");
    expect(formatHeure("23:59:59.999999")).toBe("23:59");
  });

  it("lit un LocalDateTime du backend, décimales comprises", () => {
    expect(formatHeure("2026-11-28T15:04:16.86285")).toBe("15:04");
    expect(formatHeure("2026-11-28T00:05:00")).toBe("00:05");
  });

  it("convertit en heure locale une valeur qui porte un fuseau", () => {
    // Les tests tournent à New York (UTC-5 en novembre).
    expect(formatHeure("2026-11-28T15:00:00Z")).toBe("10:00");
  });

  it.each([undefined, null, "", "abc", "25:00", "12:60", "2026-11-28", "2026-11-28T99:00:00"])(
    "affiche le repli pour %s",
    (valeur) => {
      expect(formatHeure(valeur)).toBe("—");
      expect(formatHeure(valeur, "Heure inconnue")).toBe("Heure inconnue");
    }
  );
});

describe("formatDate", () => {
  it("ne décale pas une date seule à l'ouest de Greenwich", () => {
    expect(new Date().getTimezoneOffset()).toBeGreaterThan(0);
    expect(formatDate("2026-11-28")).toBe("28/11/2026");
  });

  it("lit une date-heure", () => {
    expect(formatDate("2026-09-08T23:24:04.74521")).toBe("08/09/2026");
  });

  it.each([undefined, null, "", "abc", "07:30", "2026-02-31", "2026-13-01", "28/11/2026"])(
    "affiche le repli pour %s, jamais « Invalid Date » ni 1970",
    (valeur) => {
      expect(formatDate(valeur)).toBe("—");
      expect(lireDate(valeur)).toBeNull();
    }
  );
});

describe("formatDateHeure", () => {
  it("assemble la date et l'heure", () => {
    expect(formatDateHeure("2026-11-28T15:04:25.697846")).toBe("28/11/2026 à 15:04");
  });

  it("n'invente pas d'heure pour une date seule", () => {
    expect(formatDateHeure("2026-11-28")).toBe("28/11/2026");
  });

  it("affiche le repli pour une valeur absente", () => {
    expect(formatDateHeure(null, undefined, "Date inconnue")).toBe("Date inconnue");
  });
});

describe("dateDuJourISO", () => {
  it("donne le jour local, pas le jour UTC", () => {
    // 20 h à New York le 28 = déjà le 29 en UTC.
    expect(dateDuJourISO(new Date("2026-11-29T01:00:00Z"))).toBe("2026-11-28");
  });
});
