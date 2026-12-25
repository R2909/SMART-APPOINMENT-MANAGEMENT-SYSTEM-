import path from "node:path";

import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/**/*.test.tsx"],
    // Issue #44: the default worker count spawned forks for every test file on
    // an 8-core/8GB machine (~34s startup each), starving the run to 48
    // minutes and timing out three tests with no assertion failures. Cap the
    // pool and give integration/DOM tests realistic timeouts without weakening
    // isolation (several suites stub process.env and module singletons).
    pool: "forks",
    // 2 workers keeps the gate reliable on loaded laptops and 2-core CI
    // runners (review low finding); 42 files still run in about a minute.
    maxWorkers: 2,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      include: ["lib/**/*.ts"],
      exclude: [
        "lib/i18n/**",
        "lib/data/**",
        "lib/domain/types.ts",
        "lib/supabase/**",
        "lib/repositories/supabase/**",
      ],
      thresholds: {
        // Critical correctness paths are gated. The Supabase adapter is covered
        // by pgTAP against a real database, not by jsdom unit tests.
        "lib/services/booking.ts": { lines: 75 },
        "lib/services/availability.ts": { lines: 85 },
        "lib/events/**": { lines: 90 },
        "lib/notifications/**": { lines: 85 },
        "lib/ai/**": { lines: 70 },
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "."),
      // Server-only modules are imported by services; tests run in Node/jsdom.
      "server-only": path.resolve(__dirname, "tests/mocks/server-only.ts"),
    },
  },
});
