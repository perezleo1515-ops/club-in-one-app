// Tests for firestore.rules. They need the Firestore emulator, so they run with `npm run test:rules`, not `npm test`.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["rules/**/*.test.ts"],
    environment: "node",
    testTimeout: 15_000,
  },
});
