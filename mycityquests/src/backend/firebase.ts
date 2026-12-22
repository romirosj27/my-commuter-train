import AsyncStorage from '@react-native-async-storage/async-storage';
import { type FirebaseOptions, initializeApp } from 'firebase/app';
import * as fbAuth from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getFirestore, onSnapshot, query, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { Platform } from 'react-native';
import type { Row } from '@/core/db';
import type { Backend } from './types';

const AUTH_MESSAGES: Record<string, string> = {
  'auth/email-already-in-use': 'That email already has an account. Sign in instead.',
  'auth/invalid-email': "That email address doesn't look right.",
  'auth/weak-password': 'Use at least 8 characters for your password.',
  'auth/password-does-not-meet-requirements': 'Use at least 8 characters for your password.',
  'auth/invalid-credential': "That email and password don't match.",
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/network-request-failed': "You're offline. Check your connection and try again.",
};
const friendly = (e: unknown) => {
  const { code = '', message = '' } = (e ?? {}) as { code?: string; message?: string };
  if (AUTH_MESSAGES[code]) return new Error(AUTH_MESSAGES[code]);
  // The server sends this code only for refusals written for people to read.
  if (code === 'functions/failed-precondition') return new Error(message);
  return new Error("That didn't go through. Check your connection and try again.");
};
const attempt = async <T,>(job: Promise<T>): Promise<T> => {
  try {
    return await job;
  } catch (e) {
    throw friendly(e);
  }
};

export function createFirebaseBackend(options: FirebaseOptions, emulatorHost?: string): Backend {
  const app = initializeApp(options);
  // getReactNativePersistence exists only in Firebase's React Native build.
  const rn = fbAuth as unknown as { getReactNativePersistence: (s: typeof AsyncStorage) => fbAuth.Persistence };
  const auth = Platform.OS === 'web'
    ? fbAuth.getAuth(app)
    : fbAuth.initializeAuth(app, { persistence: rn.getReactNativePersistence(AsyncStorage) });
  const db = getFirestore(app);
  const functions = getFunctions(app, 'europe-west2');
  if (emulatorHost) {
    fbAuth.connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, emulatorHost, 8080);
    connectFunctionsEmulator(functions, emulatorHost, 5001);
  }
  const api = httpsCallable<{ action: string; input: object }, unknown>(functions, 'api');

  return {
    mode: 'live',
    onUser: (cb) => fbAuth.onAuthStateChanged(auth, (u) => cb(u?.uid ?? null)),
    signUp: async (email, password) => void (await attempt(fbAuth.createUserWithEmailAndPassword(auth, email.trim(), password))),
    signIn: async (email, password) => void (await attempt(fbAuth.signInWithEmailAndPassword(auth, email.trim(), password))),
    resetPassword: (email) => attempt(fbAuth.sendPasswordResetEmail(auth, email.trim())),
    signOut: () => fbAuth.signOut(auth),
    async call<T>(action: string, input: object = {}) {
      const result = await attempt(api({ action, input }));
      if (action === 'deleteAccount') await fbAuth.signOut(auth);
      return result.data as T;
    },
    watchDoc: (path, cb, onError) =>
      onSnapshot(doc(db, path), (s) => cb((s.data() as any) ?? null), (e) => onError(friendly(e))),
    watchQuery: (name, filters, cb, onError) =>
      onSnapshot(
        query(collection(db, name), ...filters.map(([f, op, v]) => where(f, op, v))),
        (s) => cb(s.docs.map((d) => ({ id: d.id, data: d.data() })) as Row<any>[]),
        (e) => onError(friendly(e)),
      ),
  };
}
