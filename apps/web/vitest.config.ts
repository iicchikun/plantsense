import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig keeps JSX for Next; tests compile it themselves
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "jsdom",
    // jsdom + user-event interactions slow down a lot when turbo runs builds in parallel
    testTimeout: 15_000,
    setupFiles: ["./test/setup.ts"],
    env: { NEXT_PUBLIC_API_URL: "http://api.test" },
  },
});
