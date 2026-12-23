import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  build: {
    // The Firestore SDK alone is about 560 kB (150 kB once compressed), and the app needs all of it for live
    // updates. The default 500 kB warning can't be fixed without dropping those, so allow the Firebase file's size.
    // (Sign-in is split into its own file below so this one stays under the limit.)
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // Firebase is most of the app's size and changes rarely, so keep it in its own files that browsers can
        // cache: one for sign-in, one for the database and everything else.
        manualChunks: (id) => {
          if (id.includes("node_modules/@firebase/auth") || id.includes("node_modules/firebase/auth")) {
            return "firebase-auth";
          }
          return id.includes("node_modules/@firebase/") || id.includes("node_modules/firebase/")
            ? "firebase"
            : undefined;
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    // The database rule tests need the Firestore emulator; they run with `npm run test:rules`. The mutation check
    // keeps a temporary copy of the app in .stryker-tmp while it runs.
    exclude: [...configDefaults.exclude, "rules/**", ".stryker-tmp/**"],
  },
});
