// Firebase is initialised in `src/firebase/firebaseConfig.js` (imported by
// the service layer), reading config from Vite env vars (see `.env.example`)
// and connecting to the local emulators when VITE_USE_EMULATORS=true.
// This provider is kept as the app-level mount point for future Firebase
// concerns (e.g. Analytics, performance monitoring).
export const FirebaseProvider = ({ children }) => {
  return children;
};
