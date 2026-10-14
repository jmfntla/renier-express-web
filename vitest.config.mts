import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    include: ["tests/unit/**/*.test.{ts,tsx}"],
    environment: "node",
    clearMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts", "src/features/**/*.ts"],
      exclude: ["src/**/*.tsx"],
      reporter: ["text", "json", "json-summary", "html"],
      thresholds: {
        "src/lib/**": { branches: 90 },
        "src/features/**": { branches: 90 },
        "src/features/bookings/booking-draft.ts": { branches: 100 },
      },
    },
  },
});
