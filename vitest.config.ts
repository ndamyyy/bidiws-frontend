import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.ts";

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      environmentOptions: { jsdom: { url: "http://localhost/" } },
      // Les CSS sont ignorés par défaut ; les jetons, eux, sont testés.
      css: { include: [/src[\\/]styles[\\/]/] },
      include: ["src/**/*.test.{ts,tsx}"],
      setupFiles: ["./src/test/setup.ts"],
      // À l'ouest de Greenwich : une date seule lue en UTC y reculerait
      // d'un jour, ce que les tests de dates doivent détecter.
      env: { TZ: "America/New_York" },
    },
  })
);
