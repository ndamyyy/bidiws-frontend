import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { definirCompteActif } from "../utils/compteActif";

afterEach(() => {
  cleanup();
  definirCompteActif(null);
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
});
