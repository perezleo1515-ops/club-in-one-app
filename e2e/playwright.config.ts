// Browser tests: the whole app in Chrome, signed in as made-up people, against Firebase's local test sign-in and
// database (never the real ones). Run with `npm run test:e2e`, which starts those local services first.
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "**/*.e2e.ts",
  // Every test shares one local database, which each test empties first, so they run one at a time.
  workers: 1,
  // One retry, so a slow test sign-in window doesn't fail a run. A test that only passes on its retry is still
  // reported as "flaky", so it isn't hidden.
  retries: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  use: {
    // 127.0.0.1 rather than "localhost", which some computers look up as a different (IPv6) address.
    baseURL: "http://127.0.0.1:5175",
    channel: "chrome", // the Chrome already on this computer, so no browser download is needed
    viewport: { width: 390, height: 844 }, // phone-sized, like most people using the app
    actionTimeout: 15_000, // a stuck click fails with its own message instead of using up the whole test
    navigationTimeout: 30_000, // a page that never finishes loading fails instead of hanging the run
  },
  webServer: {
    command: "npx vite --mode emulator --host 127.0.0.1 --port 5175 --strictPort",
    url: "http://127.0.0.1:5175",
    // Start the app from the project folder, not this one, or it has no pages to serve.
    cwd: new URL("..", import.meta.url).pathname,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
