import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';

import { ERROR_CODES } from '@shared/constants/errors';
import { AppError } from '@/lib/errors/app-error';

let cachedApp: FirebaseApp | null = null;

function readRequiredEnv(): {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
} {
  const values = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '',
  };

  const missing = Object.entries(values)
    .filter(([, value]) => value === '')
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new AppError(
      ERROR_CODES.CONFIGURATION_ERROR,
      `Firebase is not configured. Missing: ${missing.join(', ')}. Copy .env.example to .env.local and add your Firebase web app values.`,
    );
  }

  return values;
}

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) {
    return cachedApp;
  }

  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  cachedApp = initializeApp(readRequiredEnv());
  return cachedApp;
}
