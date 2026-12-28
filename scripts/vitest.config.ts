import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vitest/config";
import rootConfig from "../vitest.config";

/**
 * Root Vitest config plus the tests of the repository scripts (`scripts/**`).
 * `pnpm test` uses this file; arrays such as `include` are concatenated by mergeConfig.
 */
export default mergeConfig(
  rootConfig,
  defineConfig({
    root: fileURLToPath(new URL("..", import.meta.url)),
    test: {
      include: ["scripts/**/*.test.ts"],
    },
  }),
);
