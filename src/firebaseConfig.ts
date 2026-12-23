import type { FirebaseApp, FirebaseOptions } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

/**
 * The Firebase project's web settings, read from .env.local (see .env.example and the README).
 * These identify the project; they are not passwords. The database rules in firestore.rules are what
 * protect the data. Returns null when they aren't set, so the app falls back to this browser's storage.
 */
export function readFirebaseConfig(): FirebaseOptions | null {
  const env = import.meta.env;
  const config: FirebaseOptions = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID,
  };
  return config.apiKey && config.projectId && config.appId ? config : null;
}

/**
 * In emulator mode (npm run test:e2e, see .env.emulator), points sign-in and the database at Firebase's local test
 * services on this computer instead of the real project. Must run before anything else uses them.
 */
export function connectLocalTestServicesIfAsked(app: FirebaseApp) {
  if (import.meta.env.VITE_USE_EMULATORS !== "true") {
    return;
  }
  // Plain http is fine here: these only ever run on this computer.
  connectAuthEmulator(getAuth(app), "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(getFirestore(app), "127.0.0.1", 8080);
}
