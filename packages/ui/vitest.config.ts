import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    // jsdom + user-event interactions slow down a lot when turbo runs builds in parallel
    testTimeout: 15_000,
    setupFiles: ["./test/setup.ts"],
  },
});
