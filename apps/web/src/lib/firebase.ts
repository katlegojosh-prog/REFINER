import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore";

/**
 * Config comes from the environment, never from a committed file. With no
 * config the app runs the local demo adapter instead of pretending to reach
 * Firebase and failing at the first write.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "",
};

export const firebaseConfigured = Boolean(
  config.apiKey && config.projectId && config.appId,
);

export const useEmulators = import.meta.env.VITE_FIREBASE_EMULATORS === "true";

type Firebase = { app: FirebaseApp; auth: Auth; db: Firestore };

let cached: Firebase | null = null;

/**
 * Initialize once. Called from the auth screen, so nothing touches Firebase
 * during a local-demo render.
 */
export function getFirebase(): Firebase {
  if (cached) return cached;
  if (!firebaseConfigured) {
    throw new Error(
      "Firebase is not configured. Set VITE_FIREBASE_* in apps/web/.env.local.",
    );
  }

  const app = initializeApp(config);
  const auth = getAuth(app);
  const db = getFirestore(app);

  if (useEmulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }

  cached = { app, auth, db };
  return cached;
}
