// Firebase app initialization (Phase B).
//
// All values come from Vite env vars (see `.env.example`). When
// `VITE_USE_EMULATORS=true` the client SDKs are pointed at the local emulator
// suite (Auth 9099, Firestore 8080, Functions 5001, Storage 9199).
// Callable functions live in region `asia-south1`, matching the backend.

import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';
import { getStorage, connectStorageEmulator } from 'firebase/storage';

export const FUNCTIONS_REGION = 'asia-south1';

export const USE_EMULATORS = String(import.meta.env.VITE_USE_EMULATORS || '').toLowerCase() === 'true';

// Mock mode is opt-in via the env switch; anything other than the literal
// "true" (including unset) means real Firebase-backed services.
export const USE_MOCK = String(import.meta.env.VITE_USE_MOCK || '').toLowerCase() === 'true';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'iti-attendance-system-dev.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'iti-attendance-system-dev',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'iti-attendance-system-dev.appspot.com',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '000000000000',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:000000000000:web:demo-app-id',
};

export const firebaseApp = initializeApp(firebaseConfig);

export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
export const functions = getFunctions(firebaseApp, FUNCTIONS_REGION);
export const storage = getStorage(firebaseApp);

if (USE_EMULATORS && !USE_MOCK) {
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectFunctionsEmulator(functions, 'localhost', 5001);
  connectStorageEmulator(storage, 'localhost', 9199);
}
