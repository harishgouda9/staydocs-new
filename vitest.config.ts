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
    // Render-heavy tests can take several seconds under the full suite's parallel
    // CPU contention (they pass well under this in isolation). 15s avoids spurious
    // per-test timeouts without masking a real hang.
    testTimeout: 15000,
    hookTimeout: 15000,
  },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
});
