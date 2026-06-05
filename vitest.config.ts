import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  // Automatic JSX runtime so component tests (and the components they import,
  // which use Next's runtime-less JSX) transform without React in scope. Vite 8
  // (Rolldown/Oxc) otherwise honours tsconfig's `jsx: preserve` and bails.
  oxc: { jsx: { runtime: "automatic", importSource: "react" } },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
    include: ["__tests__/**/*.test.{ts,tsx}"],
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
});
