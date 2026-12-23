import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";

// Newer Node versions ship their own localStorage, which shadows jsdom's. Older
// versions refuse to start with the opt-out flag, so pass it only when known.
const nodeHasWebStorage = process.allowedNodeEnvironmentFlags.has("--experimental-webstorage");

export default defineConfig({
  plugins: [react(), tsconfigPaths()],
  test: {
    environment: "jsdom",
    globals: true,
    execArgv: nodeHasWebStorage ? ["--no-experimental-webstorage"] : [],
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.{ts,tsx}"],
    css: true,
    coverage: {
      provider: "v8",
      reporter: ["text"],
      include: [
        "app/**/*.{ts,tsx,js,mjs,cjs}", "hooks/**/*.{ts,tsx,js,mjs,cjs}",
        "lib/**/*.{ts,tsx,js,mjs,cjs}", "convex/**/*.{ts,tsx,js,mjs,cjs}",
        "netlify/**/*.{ts,tsx,js,mjs,cjs}", "proxy.ts",
      ],
      thresholds: {
        lines: 70,
        branches: 70,
        functions: 70,
        statements: 70,
      },
      exclude: [
        "**/node_modules/**",
        "**/.next/**",
        "**/dist/**",
        "**/coverage/**",
        "**/convex/_generated/**",
        "**/*.d.ts",
        "**/vitest.config.ts",
        "**/next-env.d.ts",
        "**/scripts/**",
      ],
    },
  },
});
