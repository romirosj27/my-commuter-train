import type { Backend } from './types';
import { createFirebaseBackend } from './firebase';
import { createLocalBackend } from './local';

// These identify the Firebase project and are not secrets. Access is controlled by
// firestore.rules and the Cloud Function. Without them the app runs in demo mode.
const options = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const backend: Backend =
  options.apiKey && options.projectId
    ? createFirebaseBackend(options, process.env.EXPO_PUBLIC_EMULATOR_HOST)
    : createLocalBackend();
